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
      question: '무엇을 보고 결정했어?',
      lens: '결정의 기준',
      hint: '당시 확인한 조건 하나를 떠올려봐.',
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
  globalThis.fetch = async () => {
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
    const careerInput = { mode: 'career', action: 'match', notes: [{id: 'one', title: '알림 제외', answers: input.answers}], job: '우선순위 판단', question: '', limit: 700 };
    allowance = false;
    assert.equal((await POST(request(careerInput))).status, 429);
    assert.equal(calls, 0);
    allowance = true;
    const q = await POST(request(input));
    assert.equal(q.status, 200);
    assert.equal((await q.json()).lens, '결정의 기준');
    assert.equal(calls, 1);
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
    reply = { matches: [{ noteId: 'one', requirement: '우선순위 판단', reason: '알림을 제외한 결정', evidence: [{quote: '알림을 뺐어.', answerIndex: 0}], gaps: ['판단 기준'], angle: '범위 조정', fit: 'partial' }], message: '' };
    const matched = await POST(request(careerInput));
    assert.equal(matched.status, 200);
    assert.equal((await matched.json()).result.matches[0].noteId, 'one');
  } finally {
    globalThis.fetch = savedFetch;
    delete globalThis.__notebookEnv;
  }
});
