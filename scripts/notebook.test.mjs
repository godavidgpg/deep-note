import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const careerCode = ts.transpileModule(
  readFileSync(new URL('../lib/career.ts', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
).outputText;
const careerUrl = `data:text/javascript;base64,${Buffer.from(careerCode).toString('base64')}`;
const career = await import(careerUrl);
const source = readFileSync(
  new URL('../lib/notebook.ts', import.meta.url),
  'utf8',
).replace("'./career'", JSON.stringify(careerUrl));
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;
const lib = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
);
const { newNote, readNotes, verifiedSynthesis, toMarkdown } = lib;

test('per-question detail recommendations keep exact source links, reject invented references and export', () => {
  const answers = [
    '두 시안을 같이 보자고 제안했어.',
    '아직 문의 감소는 측정하지 않았어.',
  ];
  const detail = {
    label: '제안 이후 진행',
    reason: '어디까지 진행했는지 알면 내 행동의 범위가 분명해져요.',
    question: '두 시안을 같이 보자는 제안은 그 뒤 어떻게 됐어?',
    quote: answers[0],
    answerIndex: 0,
  };
  const base = {
    headline: '두 시안 비교 제안',
    insights: [{ label: '제안', quote: answers[0], answerIndex: 0 }],
    gaps: [],
    nextQuestion: detail.question,
  };
  const verified = verifiedSynthesis(
    {
      ...base,
      detailSuggestions: [
        detail,
        { ...detail, question: '다른 질문?' },
        { ...detail, answerIndex: 1 },
        { ...detail, quote: '설득해서 완성했다.', answerIndex: 7 },
      ],
    },
    answers,
  );
  assert.deepEqual(verified.detailSuggestions, [detail]);
  assert.equal(verifiedSynthesis(base, answers).detailSuggestions, undefined);
  assert.deepEqual(
    verifiedSynthesis({ ...base, detailSuggestions: [] }, answers)
      .detailSuggestions,
    [],
  );
  const note = {
    ...newNote('experience', ''),
    answers,
    questions: answers.map((_, i) => ({
      text: `원래 질문 ${i + 1}?`,
      lens: '기록',
    })),
    synthesis: verified,
    complete: true,
  };
  assert.match(toMarkdown(note), /문항 1\. 원래 질문 1/);
  assert.ok(toMarkdown(note).includes(detail.reason));
  assert.ok(toMarkdown(note).includes(answers[1]));
  const revised = lib.addFollowUp(
    note,
    detail.question,
    '아직 같이 보지는 못했어.',
  );
  assert.deepEqual(revised.answers.slice(0, 2), answers);
  assert.equal(revised.answers[2], '아직 같이 보지는 못했어.');
  assert.equal(revised.synthesis, undefined);
});

function applicationDraft(id, answers, question = '문제 해결') {
  const draft = career.verifyDraft(
    {
      star: {
        action: {
          text: answers[0],
          evidence: [{ quote: answers[0], answerIndex: 0 }],
        },
      },
      essay: `초안 ${id}`,
      interview: `면접 ${id}`,
      checks: [],
    },
    answers,
  );
  return {
    ...draft,
    id,
    sourceKey: JSON.stringify(answers),
    context: { ...career.EMPTY_CONTEXT, question, angle: '직접 한 행동' },
    created: '2026-09-16T03:00:00.000Z',
  };
}

test('covered details remain separate per question without forced follow-up questions', () => {
  const answers = ['내가 시안을 만들었다.', '아직 결과는 측정하지 않았다.'];
  const details = answers.map((quote, answerIndex) => ({
    quote,
    answerIndex,
    label: '확인된 범위',
    reason: '답변에 확인한 범위가 남아 있어요.',
    question: '',
    status: 'covered',
  }));
  const result = verifiedSynthesis(
    {
      headline: '시안',
      insights: [{ quote: answers[0], answerIndex: 0, label: '행동' }],
      gaps: [],
      nextQuestion: '',
      detailSuggestions: details,
    },
    answers,
  );
  assert.deepEqual(result.detailSuggestions, details);
});

test('different application drafts persist and editing one cannot overwrite another', () => {
  const note = {
    ...newNote('experience', ''),
    complete: true,
    answers: ['안내 카드를 만들었어.'],
  };
  const a = applicationDraft('a', note.answers);
  const b = applicationDraft('b', note.answers, '주도성');
  const first = lib.saveCareerDraft(note, a);
  const second = lib.saveCareerDraft(first, b);
  assert.equal(second.drafts.length, 2);
  assert.equal(second.drafts[0].essay, a.essay);
  const edited = lib.saveCareerDraft(second, {
    ...a,
    essay: '내가 직접 수정한 첫 초안',
  });
  assert.equal(edited.drafts.length, 2);
  assert.equal(edited.drafts[1].essay, b.essay);
  assert.equal(edited.career.essay, '내가 직접 수정한 첫 초안');
  assert.deepEqual(readNotes(JSON.stringify([edited]))[0], edited);
});

test('editing experience archives legacy draft with its old source and prevents stale restore', () => {
  const answers = ['안내 카드를 만들었어.'];
  const legacy = applicationDraft(undefined, answers);
  const note = {
    ...newNote('experience', ''),
    complete: true,
    answers,
    career: legacy,
  };
  const edited = lib.editAnswer(note, 0, '안내 카드 문구만 작성했어.');
  assert.equal(edited.career, undefined);
  assert.equal(edited.drafts.length, 1);
  assert.deepEqual(JSON.parse(edited.drafts[0].sourceKey), answers);
  assert.equal(lib.saveCareerDraft(edited, legacy), undefined);
  assert.ok(career.readSavedDraft(edited.drafts[0]));
});

test('history capacity rejects a new draft without deleting any, but permits editing existing', () => {
  const answers = ['안내 카드를 만들었어.'];
  const drafts = Array.from({ length: career.DRAFT_HISTORY_LIMIT }, (_, i) =>
    applicationDraft(String(i), answers),
  );
  const note = { ...newNote('experience', ''), answers, drafts };
  assert.equal(
    lib.saveCareerDraft(note, applicationDraft('overflow', answers)),
    undefined,
  );
  const edited = lib.saveCareerDraft(note, { ...drafts[0], essay: '수정' });
  assert.equal(edited.drafts.length, career.DRAFT_HISTORY_LIMIT);
  assert.equal(edited.drafts[0].essay, '수정');
  assert.equal(note.drafts[0].essay, '초안 0');
});

test('historical draft validates against its own snapshot and rejects malformed source', () => {
  const draft = applicationDraft('one', ['안내 카드를 만들었어.']);
  assert.equal(
    career.readSavedDraft({ ...draft, sourceKey: '[invalid' }),
    undefined,
  );
  assert.equal(
    career.readSavedDraft({
      ...draft,
      sourceKey: JSON.stringify(['전혀 다른 원문']),
    }),
    undefined,
  );
  assert.equal(
    career.readSavedDraft({ ...draft, id: 'x'.repeat(101) }),
    undefined,
  );
});

test('backup roundtrip keeps multiple questions and historical source snapshots', async () => {
  const backupSource = readFileSync(
    new URL('../lib/backup.ts', import.meta.url),
    'utf8',
  )
    .replace(
      "'./notebook'",
      JSON.stringify(
        `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
      ),
    )
    .replace("'./career'", JSON.stringify(careerUrl));
  const backupCode = ts.transpileModule(backupSource, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  const backup = await import(
    `data:text/javascript;base64,${Buffer.from(backupCode).toString('base64')}`
  );
  const answers = ['안내 카드를 만들었어.'];
  let note = { ...newNote('experience', ''), complete: true, answers };
  note = lib.saveCareerDraft(note, applicationDraft('a', answers));
  note = lib.saveCareerDraft(note, applicationDraft('b', answers, '주도성'));
  note = lib.editAnswer(note, 0, '카드 문구를 작성했어.');
  const restored = backup.parseBackup(
    backup.createBackup([note], career.EMPTY_CONTEXT),
  );
  assert.equal(restored.notes[0].drafts.length, 2);
  assert.deepEqual(JSON.parse(restored.notes[0].drafts[0].sourceKey), answers);
  assert.equal(restored.notes[0].drafts[1].context.question, '주도성');
  assert.equal(restored.notes[0].career, undefined);
});

test('selected angle survives storage and reaches draft input without becoming evidence', () => {
  const context = {
    ...career.EMPTY_CONTEXT,
    question: '고객의 불편을 해결한 경험',
    angle: '고객이 선택할 때 필요한 정보를 안내한 과정',
  };
  assert.deepEqual(career.readContext(JSON.stringify(context)), context);
  const prepared = career.prepareCareer({
    action: 'draft',
    ...context,
    notes: [
      {
        id: 'cafe',
        title: '안내 카드',
        answers: ['단맛 안내 카드를 만들었어.'],
      },
    ],
  });
  assert.equal(prepared.input.context.angle, context.angle);
  assert.deepEqual(prepared.input.notes[0].answers, [
    '단맛 안내 카드를 만들었어.',
  ]);
  assert.match(prepared.system, /사실 근거가 아니다/);
  assert.equal(
    career.prepareCareer({
      action: 'draft',
      ...context,
      angle: '가'.repeat(301),
      notes: prepared.notes,
    }),
    undefined,
  );
  assert.equal(
    career.readContext(JSON.stringify({ ...context, angle: 123 })),
    undefined,
  );
});

test('changing question or source clears the previous angle, changing length does not', () => {
  const context = {
    ...career.EMPTY_CONTEXT,
    question: '고객 경험',
    angle: '안내 방식을 개선한 행동',
  };
  assert.equal(
    career.retainAngle(context, { ...context, question: '협업 경험' }).angle,
    undefined,
  );
  assert.equal(
    career.retainAngle(context, { ...context, job: '다른 직무' }).angle,
    undefined,
  );
  assert.equal(
    career.retainAngle(context, { ...context, limit: 500 }).angle,
    context.angle,
  );
  const note = {
    ...newNote('experience', ''),
    complete: true,
    answers: ['카드를 만들었어.'],
    application: context,
  };
  assert.equal(
    lib.editAnswer(note, 0, '카드를 만드는 일을 도왔어.').application.angle,
    undefined,
  );
  assert.equal(
    lib.addFollowUp(note, '무엇을 했어?', '문구를 수정했어.').application.angle,
    undefined,
  );
});

test('review becomes stale when the source or interpretation changes', () => {
  const n = {
    ...newNote('project', ''),
    answers: ['알림을 뺐어.'],
    complete: true,
  };
  n.reviewedKey = lib.reviewKey(n);
  assert.equal(lib.isReviewed(n), true);
  assert.equal(lib.isReviewed({ ...n, answers: ['일정을 줄였어.'] }), false);
  assert.equal(
    lib.isReviewed({
      ...n,
      synthesis: {
        headline: '범위 조정',
        insights: [{ label: '선택', quote: '알림을 뺐어.', answerIndex: 0 }],
        gaps: [],
        nextQuestion: '왜?',
      },
    }),
    false,
  );
});

test('follow-up preserves original answers and invalidates derived work', () => {
  const n = {
    ...newNote('project', ''),
    answers: ['알림을 뺐어.'],
    complete: true,
    career: { essay: 'old' },
  };
  n.reviewedKey = lib.reviewKey(n);
  const revised = lib.addFollowUp(n, '왜 제외했어?', '  일정이 이틀 남았어.  ');
  assert.deepEqual(revised.answers, ['알림을 뺐어.', '일정이 이틀 남았어.']);
  assert.equal(revised.questions[1].text, '왜 제외했어?');
  assert.equal(revised.career, undefined);
  assert.equal(revised.reviewedKey, undefined);
  assert.equal(revised.complete, true);
  assert.deepEqual(n.answers, ['알림을 뺐어.']);
  assert.equal(lib.addFollowUp(n, '왜?', ''), n);
  const full = { ...n, answers: Array(8).fill('답변') };
  assert.equal(lib.addFollowUp(full, '왜?', '추가'), full);
  const pending = { ...n, text: '아직 작성 중' };
  assert.equal(lib.addFollowUp(pending, '왜?', '추가'), pending);
});
test('unfinished answer and its question survive Markdown export', () => {
  const n = newNote('idea', '');
  n.text = '아직 정리하지 않은 이야기\n두 번째 줄';
  const md = toMarkdown(n);
  assert.ok(md.includes(n.text));
  assert.ok(md.includes(n.questions[0].text));
  assert.match(md, /작성 중인 답변/);
  assert.equal(n.answers.length, 0);
});
test('editing earlier answers preserves later answers, questions and unsent text', () => {
  const n = newNote('project', '');
  n.answers = ['첫 답변', '두 번째 답변'];
  n.questions = lib.flows.project.slice(0, 3);
  n.text = '작성 중인 세 번째 이야기';
  n.synthesis = { headline: '기존 해석' };
  n.career = { essay: '기존 초안' };
  const edited = lib.editAnswer(n, 0, '바로잡은 첫 답변');
  assert.deepEqual(edited.answers, ['바로잡은 첫 답변', '두 번째 답변']);
  assert.deepEqual(edited.questions, n.questions);
  assert.equal(edited.text, n.text);
  assert.equal(edited.complete, false);
  assert.equal(edited.synthesis, undefined);
  assert.equal(edited.career, undefined);
  assert.equal(n.answers[0], '첫 답변');
  assert.equal(lib.editAnswer(n, 99, '수정'), n);
});
test('library searches original text, role and tags, including unfinished notes', () => {
  const a = newNote('project', '서비스 기획');
  a.text = '알림을 빼기로 결정';
  a.tags = ['우선순위'];
  a.updated = '2026-09-10T10:00:00.000Z';
  const b = newNote('experience', '개발');
  b.complete = true;
  b.answers = ['사용자 인터뷰'];
  b.updated = '2026-09-11T10:00:00.000Z';
  assert.deepEqual(
    lib.findNotes([a, b]).map((n) => n.id),
    [b.id, a.id],
  );
  assert.deepEqual(lib.findNotes([a, b], '알림 우선순위', 'draft'), [a]);
  assert.deepEqual(lib.findNotes([a, b], '서비스'), [a]);
  assert.deepEqual(lib.findNotes([a, b], '알림', 'complete'), []);
  assert.deepEqual(lib.findNotes([a, b], '인터뷰', 'complete'), [b]);
  assert.equal(lib.noteTitle(a), a.text);
});
const sampleNotes = [
  {
    id: 'one',
    title: '우선순위 선택',
    answers: ['시간이 부족해서 알림 기능을 제외했어. 아직 배포 전이야.'],
  },
];
const sampleContext = {
  job: '제한된 자원에서 우선순위를 정합니다.',
  question: '문제를 해결한 경험',
  limit: 700,
  url: '',
};
test('posting classification accepts only verbatim lines and keeps absent fields empty', () => {
  const source = '회사: 예시 회사\n앱 기획\n사용자 인터뷰\n문서 작성 경험';
  const value = {
    ...career.EMPTY_POSTING,
    company: '예시 회사',
    role: '앱 기획',
    duties: '사용자 인터뷰',
    required: '문서 작성 경험',
  };
  assert.deepEqual(career.verifyPosting(value, source), value);
  assert.equal(
    career.verifyPosting({ ...value, preferred: '영어 능통' }, source),
    undefined,
  );
  assert.equal(
    career.verifyPosting({ ...value, company: 7 }, source),
    undefined,
  );
});
test('posting parser bounds input and excludes experience notes from payload', () => {
  const task = career.prepareCareer({
    action: 'parse',
    source: '앱 기획 공고',
    notes: sampleNotes,
  });
  assert.deepEqual(task.notes, []);
  assert.deepEqual(task.input, { source: '앱 기획 공고' });
  assert.equal(
    career.prepareCareer({ action: 'parse', source: '' }),
    undefined,
  );
  assert.equal(
    career.prepareCareer({ action: 'parse', source: 'a'.repeat(12001) }),
    undefined,
  );
});
test('structured posting distinguishes required and preferred conditions', () => {
  const text = career.postingText({
    ...career.EMPTY_POSTING,
    required: '문서 작성 경험',
    preferred: '게임 개발 경험',
  });
  assert.match(text, /필수 자격요건\n문서 작성 경험/);
  assert.match(text, /우대사항\n게임 개발 경험/);
  assert.ok(!text.includes('회사명'));
});
test('career rejects empty scope, excessive selections and duplicate IDs', () => {
  const base = { action: 'match', notes: sampleNotes, ...sampleContext };
  assert.ok(career.prepareCareer(base));
  assert.equal(career.prepareCareer({ ...base, notes: [] }), undefined);
  assert.equal(
    career.prepareCareer({ ...base, notes: [...sampleNotes, ...sampleNotes] }),
    undefined,
  );
  assert.equal(
    career.prepareCareer({ ...base, job: '', question: '' }),
    undefined,
  );
  assert.equal(career.prepareCareer({ ...base, limit: 100000 }), undefined);
});
test('STAR unknown results are not filled with unsupported success', () => {
  const star = career.verifyStar(
    {
      action: {
        text: '알림을 제외했다.',
        evidence: [{ quote: '알림 기능을 제외했어.', answerIndex: 0 }],
      },
      result: {
        text: '매출 상승',
        evidence: [{ quote: '매출 상승', answerIndex: 0 }],
      },
    },
    sampleNotes[0].answers,
  );
  assert.match(star.result.text, /확인 필요/);
  assert.equal(star.result.evidence.length, 0);
  assert.equal(star.action.evidence.length, 1);
});
test('recommendations require both source requirement and selected note evidence', () => {
  const match = {
    noteId: 'one',
    requirement: '우선순위를 정합니다.',
    reason: '기능을 제외한 판단',
    evidence: [{ quote: '알림 기능을 제외했어.', answerIndex: 0 }],
    gaps: ['판단 기준'],
    angle: '기준 중심으로 설명',
    fit: 'partial',
  };
  assert.equal(
    career.verifyMatches(
      { matches: [match], message: '범위' },
      sampleNotes,
      sampleContext,
    ).matches.length,
    1,
  );
  for (const bad of [
    { noteId: 'not-selected' },
    { requirement: '고객 100명 인터뷰' },
    { evidence: [{ quote: '매출 100배', answerIndex: 0 }] },
  ])
    assert.equal(
      career.verifyMatches(
        { matches: [{ ...match, ...bad }], message: '' },
        sampleNotes,
        sampleContext,
      ).matches.length,
      0,
    );
});
test('empty recommendation is valid and does not invent a match', () =>
  assert.deepEqual(
    career.verifyMatches(
      { matches: [], message: '없음' },
      sampleNotes,
      sampleContext,
    ).matches,
    [],
  ));
test('career payload keeps only explicit fields and never fetches links', () => {
  const task = career.prepareCareer({
    action: 'match',
    notes: sampleNotes,
    ...sampleContext,
    url: 'http://127.0.0.1/private',
    secret: 'not-forwarded',
  });
  const payload = JSON.stringify(task.input);
  assert.ok(!payload.includes('127.0.0.1'));
  assert.ok(!payload.includes('not-forwarded'));
});
test('STAR included in Markdown without a generated application draft', () => {
  const n = newNote('project', '');
  n.answers = sampleNotes[0].answers;
  n.synthesis = {
    headline: '알림 제외',
    insights: [
      { label: '선택', quote: '알림 기능을 제외했어.', answerIndex: 0 },
    ],
    gaps: [],
    nextQuestion: '기준은?',
    star: {
      action: {
        text: '알림 제외',
        evidence: [{ quote: '알림 기능을 제외했어.', answerIndex: 0 }],
      },
    },
  };
  assert.match(toMarkdown(n), /STAR \+ 배움/);
});
test('draft including unfinished long answer survives storage roundtrip', () => {
  const n = newNote('project', '게임 기획');
  n.text = '선택의 이유 '.repeat(1200);
  assert.deepEqual(readNotes(JSON.stringify([n])), [n]);
});
test('invalid or corrupt storage fails without silently deleting records', () => {
  assert.throws(() => readNotes('{'));
  assert.throws(() => readNotes('[{"id":"bad"}]'));
  assert.deepEqual(readNotes(null), []);
});
test('fabricated or wrong-index evidence is rejected', () => {
  const s = {
    headline: '선택',
    insights: [{ label: '기준', quote: '매출이 늘었다', answerIndex: 0 }],
    gaps: [],
    nextQuestion: '왜?',
  };
  assert.equal(verifiedSynthesis(s, ['알림을 뺐어.']), undefined);
  s.insights = [{ label: '선택', quote: '알림을 뺐어.', answerIndex: 2 }];
  assert.equal(verifiedSynthesis(s, ['알림을 뺐어.']), undefined);
});
test('exact quotes retained, invented extra card removed', () => {
  const s = {
    headline: '알림을 제외한 선택',
    insights: [
      { label: '선택', quote: '알림을 뺐어.', answerIndex: 0 },
      { label: '평가', quote: '대성공', answerIndex: 0 },
    ],
    gaps: ['당시 기준은?'],
    nextQuestion: '어떤 기준이었어?',
  };
  assert.equal(
    verifiedSynthesis(s, ['시간이 없어서 알림을 뺐어.']).insights.length,
    1,
  );
});
test('editing original invalidates evidence; Markdown preserves new original', () => {
  const n = newNote('project', '');
  n.answers = ['아직 배포 전이야.'];
  n.synthesis = {
    headline: '알림 선택',
    insights: [{ label: '선택', quote: '알림을 뺐어.', answerIndex: 0 }],
    gaps: [],
    nextQuestion: '기준은?',
  };
  const md = toMarkdown(n);
  assert.ok(md.includes(n.answers[0]));
  assert.ok(!md.includes('## AI 정리 초안'));
});
test('export includes valid synthesis, exact original, tags and role', () => {
  const n = newNote('idea', '기획');
  n.answers = ['불편을 처음 봤어.'];
  n.tags = ['우선순위'];
  n.synthesis = {
    headline: '불편을 발견한 경험',
    insights: [{ label: '관찰', quote: '불편을 처음 봤어.', answerIndex: 0 }],
    gaps: ['누구의 불편인지 확인하기'],
    nextQuestion: '언제였어?',
  };
  const md = toMarkdown(n);
  for (const s of [
    '우선순위',
    '관심 직무: 기획',
    'AI 정리 초안',
    '근거: 답변 1',
    '내가 말한 원문',
  ])
    assert.ok(md.includes(s));
});
test('different notebook entries have stable distinct IDs', () =>
  assert.notEqual(newNote('career', '').id, newNote('career', '').id));
test('server retains same global cap, uses no automatic retry and validates summary quotes', () => {
  const s = readFileSync(
    new URL('../app/api/interview/route.ts', import.meta.url),
    'utf8',
  );
  assert.match(s, /DAILY_REQUEST_LIMIT = 180/);
  assert.match(s, /WHERE requests < \?/);
  assert.match(s, /verifiedSynthesis\(result,\s*answers\)/);
  assert.equal((s.match(/await fetch\(/g) || []).length, 1);
});

test('API validates input, daily cap, structured questions and summary with mocked services', async () => {
  let calls = 0,
    allowance = true,
    reply = {
      focus: 'reason',
      question: '알림을 빼기로 정할 때 가장 중요하게 본 건 뭐였어?',
      quote: '알림을 뺐어.',
      answerIndex: 0,
    };
  globalThis.__notebookEnv = {
    GEMINI_API_KEY: 'synthetic-only',
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => (allowance ? { requests: 1 } : null),
        }),
      }),
    },
  };
  const savedFetch = globalThis.fetch;
  let sent;
  globalThis.fetch = async (_url, options) => {
    sent = JSON.parse(options.body);
    calls++;
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
    });
  };
  try {
    let route = readFileSync(
      new URL('../app/api/interview/route.ts', import.meta.url),
      'utf8',
    )
      .replace(
        "import { env } from 'cloudflare:workers';",
        'const env = globalThis.__notebookEnv;',
      )
      .replace(
        "'@/lib/notebook'",
        JSON.stringify(
          `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
        ),
      );
    route = route.replace("'@/lib/career'", JSON.stringify(careerUrl));
    route = ts.transpileModule(route, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      },
    }).outputText;
    const { POST } = await import(
      `data:text/javascript;base64,${Buffer.from(route).toString('base64')}`
    );
    const request = (body) =>
      new Request('https://test.invalid/api/interview', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    assert.equal(
      (await POST(request({ answers: [], questions: [], kind: 'project' })))
        .status,
      400,
    );
    assert.equal(calls, 0);
    assert.equal(
      (
        await POST(
          request({
            answers: ['x'.repeat(260000)],
            questions: ['q'],
            kind: 'project',
          }),
        )
      ).status,
      413,
    );
    assert.equal(calls, 0);
    allowance = false;
    const input = {
      answers: ['알림을 뺐어.'],
      questions: ['어떤 선택이었어?'],
      kind: 'project',
    };
    assert.equal((await POST(request(input))).status, 429);
    assert.equal(calls, 0);
    allowance = true;
    const careerInput = {
      mode: 'career',
      action: 'match',
      notes: [{ id: 'one', title: '알림 제외', answers: input.answers }],
      job: '우선순위 판단',
      question: '',
      limit: 700,
    };
    allowance = false;
    assert.equal((await POST(request(careerInput))).status, 429);
    assert.equal(calls, 0);
    allowance = true;
    const q = await POST(request(input));
    assert.equal(q.status, 200);
    assert.equal((await q.json()).lens, '결정의 기준');
    assert.equal(calls, 1);
    assert.equal(sent.generationConfig.thinkingConfig.thinkingLevel, 'medium');
    assert.deepEqual(JSON.parse(sent.contents[0].parts[0].text).history, [
      {
        answerIndex: 0,
        question: input.questions[0],
        answer: input.answers[0],
      },
    ]);
    const longAnswer =
      '앞'.repeat(1100) + '중간에서 직접 확인한 사실' + '뒤'.repeat(700);
    await POST(
      request({
        ...input,
        answers: [input.answers[0], longAnswer],
        questions: [input.questions[0], '추가 질문?'],
        role: '기획',
        targetQuestion: '문제 해결 경험?',
      }),
    );
    const fullContext = JSON.parse(sent.contents[0].parts[0].text);
    assert.equal(fullContext.history[1].answer, longAnswer);
    assert.equal(fullContext.targetQuestion, '문제 해결 경험?');
    assert.equal(fullContext.targetRole, '기획');
    assert.deepEqual(fullContext.interviewPlan, {
      totalQuestions: 5,
      answeredCount: 2,
      nextQuestionNumber: 3,
      remainingQuestionsIncludingNext: 3,
    });
    reply = {
      headline: '알림 제외',
      insights: [{ label: '선택', quote: '알림을 뺐어.', answerIndex: 0 }],
      gaps: ['기준은?'],
      nextQuestion: '왜 제외했어?',
    };
    const s = await POST(request({ ...input, mode: 'summary' }));
    assert.equal(s.status, 200);
    assert.equal(
      (await s.json()).synthesis.insights[0].quote,
      input.answers[0],
    );
    reply.insights[0].quote = '매출이 10배 늘었다';
    assert.equal(
      (await POST(request({ ...input, mode: 'summary' }))).status,
      502,
    );
    reply = {
      matches: [
        {
          noteId: 'one',
          requirement: '우선순위 판단',
          reason: '알림을 제외한 결정',
          evidence: [{ quote: '알림을 뺐어.', answerIndex: 0 }],
          gaps: ['판단 기준'],
          angle: '범위 조정',
          fit: 'partial',
        },
      ],
      message: '',
    };
    const matched = await POST(request(careerInput));
    assert.equal(matched.status, 200);
    assert.equal((await matched.json()).result.matches[0].noteId, 'one');
    const refineInput = {
      ...careerInput,
      action: 'refine',
      question: '협업에서 맡은 역할을 설명해주세요.',
    };
    reply = {
      fit: 'partial',
      angle: '기록해 전달한 내용',
      reason: '원문에서 맡은 일을 확인해요.',
      evidence: [{ quote: careerInput.notes[0].answers[0], answerIndex: 0 }],
      questions: ['기록에 남길 내용은 어떻게 골랐어?'],
    };
    const refined = await POST(request(refineInput));
    assert.equal(refined.status, 200);
    assert.equal(sent.generationConfig.thinkingConfig.thinkingLevel, 'medium');
    assert.deepEqual(
      JSON.parse(sent.contents[0].parts[0].text).notes[0].answers,
      refineInput.notes[0].answers,
    );
    assert.equal((await refined.json()).result.questions.length, 1);
    reply = applicationDraft('structured-draft', refineInput.notes[0].answers);
    const structuredDraft = await POST(
      request({ ...refineInput, action: 'draft' }),
    );
    assert.equal(structuredDraft.status, 200);
    assert.equal(
      (await structuredDraft.json()).result.star.action.evidence.length,
      1,
    );
    assert.deepEqual(
      sent.generationConfig.responseSchema.properties.star.properties.action
        .required,
      ['text', 'evidence'],
    );
    assert.ok(sent.generationConfig.responseSchema.required.includes('star'));
    const beforeInvalid = calls;
    assert.equal(
      (await POST(request({ ...refineInput, question: '' }))).status,
      400,
    );
    assert.equal(calls, beforeInvalid);
    const beforeParse = calls;
    allowance = false;
    assert.equal(
      (
        await POST(
          request({
            mode: 'career',
            action: 'parse',
            source: '문서 작성 경험',
          }),
        )
      ).status,
      429,
    );
    assert.equal(calls, beforeParse);
    allowance = true;
    reply = { ...career.EMPTY_POSTING, required: '문서 작성 경험' };
    const parsed = await POST(
      request({ mode: 'career', action: 'parse', source: '문서 작성 경험' }),
    );
    assert.equal(parsed.status, 200);
    assert.equal(sent.generationConfig.thinkingConfig.thinkingLevel, 'minimal');
    assert.equal((await parsed.json()).result.required, '문서 작성 경험');
    globalThis.__notebookEnv.GEMINI_API_KEY = '';
    const beforeUnavailable = calls;
    assert.equal((await POST(request(input))).status, 503);
    assert.equal(calls, beforeUnavailable);
    globalThis.__notebookEnv.GEMINI_API_KEY = 'synthetic-only';
    globalThis.fetch = async () => {
      throw new DOMException('synthetic timeout', 'TimeoutError');
    };
    const timedOut = await POST(request(input));
    assert.equal(timedOut.status, 504);
    assert.equal((await timedOut.json()).code, 'AI_TIMEOUT');
    globalThis.__notebookEnv.DB.prepare = () => {
      throw new Error('synthetic database error');
    };
    assert.equal((await POST(request(input))).status, 503);
  } finally {
    globalThis.fetch = savedFetch;
    delete globalThis.__notebookEnv;
  }
});

test('generated questions preserve natural wording and reject duplicate questions or invented anchors', () => {
  const answers = [
    '친구들이 신청 버튼 위치를 물어서 흐름을 수정했어. 아직 배포 전이야.',
  ];
  const result = lib.groundedQuestion(
    {
      focus: 'reason',
      quote: '흐름을 수정했어.',
      answerIndex: 0,
      question: '신청 흐름을 고칠 때 가장 먼저 바꾼 건 뭐였어?',
    },
    answers,
    [],
  );
  assert.ok(result);
  assert.equal(
    result.question,
    '신청 흐름을 고칠 때 가장 먼저 바꾼 건 뭐였어?',
  );
  assert.doesNotMatch(result.question, /망설|버튼.*바꾸/);
  assert.equal(
    lib.groundedQuestion(
      {
        focus: 'reason',
        quote: '망설였어',
        answerIndex: 0,
        question: '신청 흐름을 어떻게 바꿨어?',
      },
      answers,
      [],
    ),
    undefined,
  );
  assert.equal(
    lib.groundedQuestion(
      {
        focus: 'reason',
        quote: '흐름을 수정했어.',
        answerIndex: 0,
        question: result.question,
      },
      answers,
      [result.question],
    ),
    undefined,
  );
  assert.equal(
    lib.groundedQuestion(
      { focus: '__proto__', quote: '흐름', answerIndex: 0 },
      answers,
      [],
    ),
    undefined,
  );
});

test('backup preserves drafts and divergent copies without overwriting local records', async () => {
  const backupSource = readFileSync(
    new URL('../lib/backup.ts', import.meta.url),
    'utf8',
  )
    .replace(
      "'./notebook'",
      JSON.stringify(
        `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
      ),
    )
    .replace("'./career'", JSON.stringify(careerUrl));
  const compiled = ts.transpileModule(backupSource, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  const backup = await import(
    `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
  );
  const n = newNote('experience', '마케팅');
  n.text = '아직 작성 중인 경험';
  const context = {
    ...career.EMPTY_CONTEXT,
    question: '직접 한 일을 설명해주세요.',
  };
  const parsed = backup.parseBackup(backup.createBackup([n], context));
  assert.equal(parsed.notes[0].text, n.text);
  assert.equal(parsed.context.question, context.question);
  assert.equal(backup.mergeBackup([n], parsed.notes).length, 1);
  const legacy = {
    ...n,
    answers: ['카드를 만들었어.'],
    career: applicationDraft(undefined, ['카드를 만들었어.']),
  };
  const restored = backup.parseBackup(backup.createBackup([legacy], context));
  assert.equal(backup.mergeBackup([legacy], restored.notes).length, 1);
  const merged = backup.mergeBackup(
    [n],
    [{ ...n, text: '다른 기기에서 수정' }],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].text, n.text);
  assert.notEqual(merged[1].id, n.id);
  assert.throws(() =>
    backup.parseBackup(JSON.stringify({ format: 'other', notes: [] })),
  );
  assert.throws(() =>
    backup.parseBackup(
      backup.createBackup([{ ...n, answers: ['x'.repeat(12001)] }], context),
    ),
  );
  assert.throws(() => backup.parseBackup(backup.createBackup([n, n], context)));
});

test('support context restores multiple prompts and rejects malformed payloads', () => {
  const value = {
    ...career.EMPTY_CONTEXT,
    prompts: [
      { id: 'a', text: '첫 문항', limit: 500 },
      { id: 'b', text: '둘째 문항', limit: 700 },
    ],
    activePrompt: 'b',
  };
  assert.equal(career.readContext(JSON.stringify(value)).question, '둘째 문항');
  assert.equal(
    career.readContext(JSON.stringify({ ...value, limit: -1 })),
    undefined,
  );
  assert.equal(
    career.readContext(JSON.stringify({ ...value, job: 42 })),
    undefined,
  );
});

function refinementFixture(count = 5) {
  const answers = Array.from({ length: count }, (_, i) =>
    i === 0 ? '회의록에 할 일과 담당자를 적어 공유했어.' : '원래 기록 ' + i,
  );
  const note = {
    ...newNote('experience', ''),
    complete: true,
    answers,
    questions: answers.map((_, i) => ({
      lens: '기록',
      text: '원래 질문 ' + i,
    })),
  };
  const plan = {
    fit: 'partial',
    angle: '팀의 할 일을 기록해 공유한 점',
    reason: '기록한 행동은 확인돼요. 내용을 고른 기준을 더 들려주세요.',
    evidence: [{ quote: answers[0], answerIndex: 0 }],
    questions: ['회의록에 남길 내용은 어떻게 골랐어?'],
  };
  const work = {
    sourceKey: JSON.stringify(answers),
    context: {
      ...career.EMPTY_CONTEXT,
      question: '협업에서 맡은 역할을 설명해주세요.',
    },
    plan,
    answers: ['결정된 일과 아직 정하지 못한 일을 나눠 적었어.'],
  };
  return { note, work };
}
test('refinement reads the entire original and requires one experience plus a target question', () => {
  const { note, work } = refinementFixture();
  note.answers[0] =
    '앞'.repeat(2800) + '중간에 남겨야 할 판단 근거' + '뒤'.repeat(2800);
  const input = { action: 'refine', notes: [note], ...work.context };
  const task = career.prepareCareer(input);
  assert.deepEqual(task.input.notes[0].answers, note.answers);
  assert.equal(task.input.context.question, work.context.question);
  assert.match(task.system, /최대 3개/);
  assert.equal(career.prepareCareer({ ...input, question: '' }), undefined);
  assert.equal(
    career.prepareCareer({ ...input, notes: [note, { ...note, id: 'other' }] }),
    undefined,
  );
});
test('refinement rejects invented evidence, repeated questions and over-capacity plans', () => {
  const { note, work } = refinementFixture();
  assert.ok(career.verifyRefinement(work.plan, note.answers));
  assert.equal(
    career.verifyRefinement(
      {
        ...work.plan,
        evidence: [{ quote: '매출을 두 배 늘렸어.', answerIndex: 0 }],
      },
      note.answers,
    ),
    undefined,
  );
  assert.equal(
    career.verifyRefinement(
      {
        ...work.plan,
        questions: [work.plan.questions[0], work.plan.questions[0]],
      },
      note.answers,
    ),
    undefined,
  );
  assert.equal(
    career.verifyRefinement(work.plan, Array(8).fill(note.answers[0])),
    undefined,
  );
  assert.equal(
    career.verifyRefinement({ ...work.plan, fit: 'mismatch' }, note.answers),
    undefined,
  );
  assert.ok(
    career.verifyRefinement(
      { ...work.plan, fit: 'mismatch', angle: '', questions: [] },
      note.answers,
    ),
  );
});
test('refinement appends only supplied facts, preserves old drafts and original questions', () => {
  const { note, work } = refinementFixture();
  const draft = applicationDraft('before-refine', note.answers);
  const source = { ...note, career: draft, refinement: work };
  const updated = lib.applyRefinement(source, work);
  assert.deepEqual(updated.answers, [...note.answers, work.answers[0]]);
  assert.deepEqual(updated.questions.slice(0, 5), note.questions);
  assert.deepEqual(updated.drafts[0], draft);
  assert.equal(updated.career, undefined);
  assert.equal(updated.refinement, undefined);
  assert.equal(updated.application.question, work.context.question);
  assert.equal(updated.application.angle, work.plan.angle);
  assert.deepEqual(source.answers, note.answers);
});
test('stale or oversized refinement is atomic and keeps pending input intact', () => {
  const { note, work } = refinementFixture();
  const stale = {
    ...note,
    answers: ['변경된 원문', ...note.answers.slice(1)],
    refinement: work,
  };
  assert.equal(lib.applyRefinement(stale, work), undefined);
  assert.equal(stale.refinement.answers[0], work.answers[0]);
  const answers = Array(5).fill('가'.repeat(11999));
  const large = { ...note, answers };
  const tooMuch = {
    ...work,
    sourceKey: JSON.stringify(answers),
    plan: { ...work.plan, evidence: [{ quote: '가', answerIndex: 0 }] },
  };
  assert.equal(lib.applyRefinement(large, tooMuch), undefined);
  assert.equal(large.answers.length, 5);
  const skipped = lib.applyRefinement(note, { ...work, answers: [''] });
  assert.deepEqual(skipped.answers, note.answers);
});
test('pending refinement survives notebook and backup roundtrips with its own source snapshot', async () => {
  const { note, work } = refinementFixture();
  const pending = { ...note, refinement: work };
  assert.deepEqual(readNotes(JSON.stringify([pending]))[0].refinement, work);
  const changed = lib.editAnswer(pending, 0, '변경한 원문');
  assert.deepEqual(readNotes(JSON.stringify([changed]))[0].refinement, work);
  assert.equal(lib.applyRefinement(changed, work), undefined);
  assert.equal(
    career.readRefinementWork({ ...work, sourceKey: 'invalid' }),
    undefined,
  );
  const source = readFileSync(
    new URL('../lib/backup.ts', import.meta.url),
    'utf8',
  )
    .replace(
      "'./notebook'",
      JSON.stringify(
        'data:text/javascript;base64,' + Buffer.from(code).toString('base64'),
      ),
    )
    .replace("'./career'", JSON.stringify(careerUrl));
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  const backup = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
  );
  assert.deepEqual(
    backup.parseBackup(backup.createBackup([pending], work.context)).notes[0]
      .refinement,
    work,
  );
});
