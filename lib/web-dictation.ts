export type VoiceStatus = 'idle' | 'starting' | 'listening' | 'stopping';
type Result = { 0: { transcript: string }; isFinal?: boolean };
export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort?(): void;
  onstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
};
export const joinSpeech = (a: string, b: string) =>
  [a.trim(), b.trim()].filter(Boolean).join(' ');
export function voiceEnvironment(
  ua: string,
  available: boolean,
  native = false,
) {
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const embedded = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER|; wv\)/i.test(ua);
  return {
    ios,
    embedded: embedded && !native,
    keyboardOnly: !native && (embedded || !available),
  };
}
// One explicit gesture owns one session. Never restart on end/error.
export function createWebDictation(
  C: new () => Recognition,
  base: string,
  callbacks: {
    text(value: string): void;
    status(value: VoiceStatus): void;
    ended(): void;
    error(code: string): void;
  },
) {
  const r = new C();
  let closed = false,
    stopping = false,
    started = false,
    last = base;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const close = () => {
    if (closed) return;
    closed = true;
    if (watchdog) clearTimeout(watchdog);
    r.onstart = r.onresult = r.onend = r.onerror = null;
    callbacks.status('idle');
    callbacks.ended();
  };
  const cancel = () => {
    if (closed) return;
    close();
    try {
      if (r.abort) r.abort();
      else r.stop();
    } catch {}
  };
  const fail = (code: string) => {
    if (closed) return;
    cancel();
    callbacks.error(code);
  };
  r.lang = 'ko-KR';
  // Avoid Android/WebView partial replay and continuous-mode duplication.
  r.continuous = false;
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onstart = () => {
    if (closed || stopping) return;
    if (watchdog) clearTimeout(watchdog);
    callbacks.status('listening');
  };
  r.onresult = (event) => {
    if (closed) return;
    const text = Array.from(event.results)
      .filter((result) => result.isFinal === true)
      .map((result) => result[0]?.transcript ?? '')
      .filter(Boolean)
      .join(' ');
    if (!text.trim()) return;
    // results is a session snapshot, not a delta to append to the input field.
    const next = joinSpeech(base, text);
    if (next !== last) {
      last = next;
      callbacks.text(next);
    }
  };
  r.onerror = (e) => fail(e.error ?? 'unknown');
  r.onend = close;
  return {
    start() {
      if (closed || started) return;
      started = true;
      callbacks.status('starting');
      watchdog = setTimeout(() => fail('start-timeout'), 20000);
      try {
        r.start();
      } catch {
        fail('start-failed');
      }
    },
    finish() {
      if (closed || stopping) return;
      stopping = true;
      if (watchdog) clearTimeout(watchdog);
      callbacks.status('stopping');
      // stop() may deliver a final result later; cancellation must not.
      watchdog = setTimeout(cancel, 1500);
      try {
        r.stop();
      } catch {
        cancel();
      }
    },
    cancel,
  };
}
