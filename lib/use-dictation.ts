'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
type Result = { 0: { transcript: string }; isFinal?: boolean };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
};
const join = (a: string, b: string) =>
  [a.trim(), b.trim()].filter(Boolean).join(' ');
export function useDictation(
  value: string,
  onChange: (v: string) => void,
  onError: (v: string) => void,
) {
  const [status, setStatus] = useState<'idle' | 'listening' | 'reconnecting'>(
      'idle',
    ),
    [seconds, setSeconds] = useState(0);
  const active = useRef(false),
    generation = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    rec = useRef<Recognition | null>(null),
    latest = useRef(value),
    change = useRef(onChange),
    error = useRef(onError),
    retry = useRef(0);
  useLayoutEffect(() => {
    latest.current = value;
    change.current = onChange;
    error.current = onError;
  }, [value, onChange, onError]);
  function stop() {
    active.current = false;
    generation.current++;
    if (timer.current) clearTimeout(timer.current);
    if (rec.current) {
      rec.current.onend = null;
      rec.current.onresult = null;
      rec.current.stop();
      rec.current = null;
    }
    if (Capacitor.isNativePlatform())
      void SpeechRecognition.stop().catch(() => undefined);
    setStatus('idle');
  }
  function fail(message: string) {
    stop();
    error.current(message);
  }
  async function start() {
    stop();
    active.current = true;
    retry.current = 0;
    setSeconds(0);
    const id = generation.current;
    const valid = () => active.current && generation.current === id;
    const update = (v: string) => {
      if (valid()) {
        latest.current = v;
        change.current(v);
      }
    };
    function schedule(fn: () => void) {
      if (!valid()) return;
      setStatus('reconnecting');
      if (++retry.current > 5) {
        fail(
          '음성 연결이 반복해서 끊겨요. 적어서 이어가거나 마이크를 다시 눌러주세요.',
        );
        return;
      }
      timer.current = setTimeout(fn, 600);
    }
    try {
      if (Capacitor.isNativePlatform()) {
        if (!(await SpeechRecognition.available()).available) throw Error();
        let p = await SpeechRecognition.checkPermissions();
        if (p.speechRecognition !== 'granted')
          p = await SpeechRecognition.requestPermissions();
        if (!valid()) return;
        if (p.speechRecognition !== 'granted') throw Error();
        await SpeechRecognition.removeAllListeners();
        let base = latest.current,
          partial = '';
        const begin = async () => {
          if (!valid()) return;
          base = latest.current;
          partial = '';
          try {
            await SpeechRecognition.start({
              language: 'ko-KR',
              maxResults: 1,
              partialResults: true,
              popup: false,
            });
          } catch {
            if (valid())
              fail('마이크 연결을 확인해주세요. 적어서 이어갈 수도 있어요.');
          }
        };
        await SpeechRecognition.addListener('partialResults', ({ matches }) => {
          if (!valid()) return;
          retry.current = 0;
          partial = matches[0] ?? '';
          update(join(base, partial));
        });
        await SpeechRecognition.addListener(
          'listeningState',
          ({ status: s }) => {
            if (!valid()) return;
            if (s === 'started') setStatus('listening');
            else {
              update(join(base, partial));
              schedule(() => void begin());
            }
          },
        );
        await begin();
        return;
      }
      const w = window as unknown as {
        SpeechRecognition?: new () => Recognition;
        webkitSpeechRecognition?: new () => Recognition;
      };
      const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
      if (!C) throw Error();
      const begin = () => {
        if (!valid()) return;
        const r = new C(),
          base = latest.current;
        rec.current = r;
        r.lang = 'ko-KR';
        r.continuous = true;
        r.interimResults = true;
        r.onresult = (e) => {
          if (!valid()) return;
          retry.current = 0;
          let all = '';
          for (let i = 0; i < e.results.length; i++)
            all = join(all, e.results[i][0]?.transcript ?? '');
          update(join(base, all));
        };
        r.onerror = (e) => {
          if (!valid()) return;
          if (
            e.error === 'not-allowed' ||
            e.error === 'service-not-allowed' ||
            e.error === 'audio-capture'
          )
            fail('마이크 권한을 확인해주세요. 적어서 계속할 수 있어요.');
        };
        r.onend = () => schedule(begin);
        try {
          r.start();
          setStatus('listening');
        } catch {
          schedule(begin);
        }
      };
      begin();
    } catch {
      if (valid())
        fail('이 환경에서 음성을 시작하지 못했어요. 적어서 이어가주세요.');
    }
  }
  useEffect(() => {
    if (status !== 'listening') return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);
  useEffect(
    () => () => {
      active.current = false;
      generation.current++;
      if (timer.current) clearTimeout(timer.current);
      if (rec.current) {
        rec.current.onend = null;
        rec.current.onresult = null;
        rec.current.stop();
      }
      if (Capacitor.isNativePlatform()) {
        void SpeechRecognition.stop().catch(() => undefined);
        void SpeechRecognition.removeAllListeners().catch(() => undefined);
      }
    },
    [],
  );
  return { status, seconds, start, stop };
}
