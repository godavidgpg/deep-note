import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const code = ts.transpileModule(
  readFileSync(new URL('../lib/web-dictation.ts', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
).outputText;
const { createWebDictation, voiceEnvironment } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
);
function setup(base = '') {
  let recognition;
  class Fake {
    starts = 0;
    stops = 0;
    aborts = 0;
    constructor() {
      recognition = this;
    }
    start() {
      this.starts++;
      this.onstart?.();
    }
    stop() {
      this.stops++;
    }
    abort() {
      this.aborts++;
    }
  }
  const texts = [],
    statuses = [],
    errors = [];
  const session = createWebDictation(Fake, base, {
    text: (x) => texts.push(x),
    status: (x) => statuses.push(x),
    error: (x) => errors.push(x),
    ended() {},
  });
  return { session, recognition, texts, statuses, errors };
}
const result = (text, final = true) => ({
  0: { transcript: text },
  isFinal: final,
});
test('packaged native app keeps its native speech path', () => {
  assert.equal(voiceEnvironment('Linux; Android 14; wv)', true, true).keyboardOnly, false);
});
test('revised interim hypotheses never become repeated permanent text', () => {
  const x = setup('기존 문장.');
  x.session.start();
  for (const text of ['어이', '어이 팀', '팀 노트라고'])
    x.recognition.onresult({ results: [result(text, false)] });
  assert.deepEqual(x.texts, []);
  x.recognition.onresult({ results: [result('딥 노트라는 앱을 만들었어.')] });
  x.recognition.onresult({ results: [result('딥 노트라는 앱을 만들었어.')] });
  assert.deepEqual(x.texts, ['기존 문장. 딥 노트라는 앱을 만들었어.']);
  x.session.cancel();
});
test('full result snapshots replace rather than reappend prior results', () => {
  const x = setup();
  x.session.start();
  x.recognition.onresult({ results: [result('첫 문장.')] });
  x.recognition.onresult({
    results: [result('첫 문장.'), result('다음 문장.')],
  });
  assert.equal(x.texts.at(-1), '첫 문장. 다음 문장.');
  x.session.cancel();
});
test('actual repetition in a final sentence is preserved', () => {
  const x = setup();
  x.session.start();
  x.recognition.onresult({ results: [result('정말 정말 어려웠어.')] });
  assert.equal(x.texts.at(-1), '정말 정말 어려웠어.');
  x.session.cancel();
});
test('natural end never retries or reopens the microphone', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const x = setup();
  x.session.start();
  x.recognition.onend();
  t.mock.timers.tick(30000);
  assert.equal(x.recognition.starts, 1);
  assert.equal(x.statuses.at(-1), 'idle');
});
test('permission denial closes once and never requests again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const x = setup();
  x.session.start();
  x.recognition.onerror({ error: 'not-allowed' });
  t.mock.timers.tick(30000);
  assert.equal(x.recognition.starts, 1);
  assert.equal(x.recognition.aborts, 1);
  assert.deepEqual(x.errors, ['not-allowed']);
});
test('repeated start gestures do not start concurrent sessions', () => {
  const x = setup();
  x.session.start();
  x.session.start();
  assert.equal(x.recognition.starts, 1);
  x.session.cancel();
});
test('finish accepts a delayed final result but cancellation rejects stale events', () => {
  const x = setup();
  x.session.start();
  x.session.finish();
  x.recognition.onresult({ results: [result('마지막 문장.')] });
  x.recognition.onend();
  assert.deepEqual(x.texts, ['마지막 문장.']);
  assert.equal(x.recognition.stops, 1);
  const y = setup();
  y.session.start();
  const late = y.recognition.onresult;
  y.session.cancel();
  late({ results: [result('늦게 온 문장.')] });
  assert.deepEqual(y.texts, []);
});
test('stuck start or stop becomes idle without retry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const x = setup();
  x.recognition.start = function () {
    this.starts++;
  };
  x.session.start();
  t.mock.timers.tick(20001);
  assert.deepEqual(x.errors, ['start-timeout']);
  assert.equal(x.recognition.starts, 1);
  const y = setup();
  y.session.start();
  y.session.finish();
  t.mock.timers.tick(1501);
  assert.equal(y.statuses.at(-1), 'idle');
});
test('Safari uses available recognition; Kakao WebViews prefer keyboard even when API exists', () => {
  assert.deepEqual(
    voiceEnvironment('Mozilla iPhone AppleWebKit Safari', true),
    { ios: true, embedded: false, keyboardOnly: false },
  );
  for (const ua of [
    'iPhone KAKAOTALK',
    'Android KAKAOTALK',
    'Linux; Android 14; wv)',
  ])
    assert.equal(voiceEnvironment(ua, true).keyboardOnly, true);
  assert.equal(voiceEnvironment('iPhone Safari', false).keyboardOnly, true);
});
