'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import {
  createWebDictation,
  joinSpeech,
  voiceEnvironment,
  type Recognition,
  type VoiceStatus,
} from './web-dictation';
function recognitionConstructor() {
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
export function useDictation(
  value: string,
  onChange: (v: string) => void,
  onError: (v: string) => void,
) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [seconds, setSeconds] = useState(0);
  const [environment, setEnvironment] = useState({
    ios: false,
    embedded: false,
    keyboardOnly: true,
  });
  const active = useRef(false),
    generation = useRef(0),
    latest = useRef(value),
    change = useRef(onChange),
    error = useRef(onError);
  const session = useRef<ReturnType<typeof createWebDictation> | null>(null);
  const listeners = useRef<Array<{ remove(): Promise<void> }>>([]);
  useLayoutEffect(() => {
    latest.current = value;
    change.current = onChange;
    error.current = onError;
  }, [value, onChange, onError]);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setEnvironment(
          voiceEnvironment(
            navigator.userAgent,
            Capacitor.isNativePlatform() || !!recognitionConstructor(),
            Capacitor.isNativePlatform(),
          ),
        ),
      0,
    );
    return () => clearTimeout(timer);
  }, []);
  function removeListeners() {
    for (const listener of listeners.current.splice(0))
      void listener.remove().catch(() => undefined);
  }
  function stop() {
    const wasActive = active.current;
    active.current = false;
    generation.current++;
    session.current?.cancel();
    session.current = null;
    removeListeners();
    if (wasActive && Capacitor.isNativePlatform())
      void SpeechRecognition.stop().catch(() => undefined);
    setStatus('idle');
  }
  function finish() {
    if (session.current) session.current.finish();
    else stop();
  }
  async function start() {
    if (active.current) return;
    const native = Capacitor.isNativePlatform();
    const C = recognitionConstructor();
    const detected = voiceEnvironment(
      navigator.userAgent,
      native || !!C,
      native,
    );
    if (!native && detected.keyboardOnly) {
      setEnvironment(detected);
      return;
    }
    active.current = true;
    const id = ++generation.current;
    const valid = () => active.current && generation.current === id;
    const base = latest.current;
    setSeconds(0);
    setStatus('starting');
    error.current('');
    const update = (text: string) => {
      if (valid()) {
        latest.current = text;
        change.current(text);
      }
    };
    try {
      if (native) {
        if (!(await SpeechRecognition.available()).available || !valid())
          throw Error();
        let permission = await SpeechRecognition.checkPermissions();
        if (!valid()) return;
        if (permission.speechRecognition !== 'granted')
          permission = await SpeechRecognition.requestPermissions();
        if (!valid()) return;
        if (permission.speechRecognition !== 'granted') throw Error();
        const partial = await SpeechRecognition.addListener(
          'partialResults',
          ({ matches }) => update(joinSpeech(base, matches[0] ?? '')),
        );
        if (!valid()) {
          await partial.remove();
          return;
        }
        listeners.current.push(partial);
        const state = await SpeechRecognition.addListener(
          'listeningState',
          ({ status: next }) => {
            if (!valid()) return;
            if (next === 'started') setStatus('listening');
            else stop();
          },
        );
        if (!valid()) {
          await state.remove();
          return;
        }
        listeners.current.push(state);
        await SpeechRecognition.start({
          language: 'ko-KR',
          maxResults: 1,
          partialResults: true,
          popup: false,
        });
        if (!valid()) void SpeechRecognition.stop().catch(() => undefined);
        return;
      }
      if (!C) throw Error();
      session.current = createWebDictation(C, base, {
        text: update,
        status: (next) => {
          if (generation.current === id) setStatus(next);
        },
        ended: () => {
          if (generation.current === id) {
            active.current = false;
            session.current = null;
          }
        },
        error: (code) => {
          if (generation.current !== id) return;
          if (code === 'no-speech') {
            error.current(
              '말소리가 들리지 않았어요. 다시 누르거나 키보드로 이어주세요.',
            );
            return;
          }
          setEnvironment({ ...detected, keyboardOnly: true });
          error.current(
            '이 브라우저에서 음성을 연결하지 못했어요. 권한을 반복 요청하지 않고 키보드 입력으로 전환했어요. 키보드의 마이크로 말할 수도 있어요.',
          );
        },
      });
      session.current.start();
    } catch {
      if (valid()) {
        stop();
        setEnvironment({ ...detected, keyboardOnly: true });
        error.current(
          '음성을 시작하지 못했어요. 키보드의 마이크나 직접 입력으로 이어주세요.',
        );
      }
    }
  }
  useEffect(() => {
    if (status !== 'listening') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);
  useEffect(() => {
    const cancel = () => {
      active.current = false;
      generation.current++;
      session.current?.cancel();
      session.current = null;
      for (const listener of listeners.current.splice(0))
        void listener.remove().catch(() => undefined);
      if (Capacitor.isNativePlatform())
        void SpeechRecognition.stop().catch(() => undefined);
    };
    const hide = () => {
      if (document.visibilityState === 'hidden') {
        cancel();
        setStatus('idle');
      }
    };
    const leave = () => {
      cancel();
      setStatus('idle');
    };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancel();
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  return { status, seconds, start, stop, finish, ...environment };
}
