import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = readFileSync(
  new URL('../lib/notebook.ts', import.meta.url),
  'utf8',
);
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

test('API validates input, daily cap, structured questions and summary with mocked services', async()=>{
  let calls=0, allowance=true, reply={question:'무엇을 보고 결정했어?',lens:'결정의 기준',hint:'당시 확인한 조건 하나를 떠올려봐.'};
  globalThis.__notebookEnv={GEMINI_API_KEY:'synthetic-only',DB:{prepare:()=>({bind:()=>({first:async()=>allowance?{requests:1}:null})})}};
  const savedFetch=globalThis.fetch;
  globalThis.fetch=async()=>{calls++;return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(reply)}]}}]})};
  try{
    let route=readFileSync(new URL('../app/api/interview/route.ts',import.meta.url),'utf8').replace("import { env } from 'cloudflare:workers';",'const env = globalThis.__notebookEnv;').replace("'@/lib/notebook'",JSON.stringify(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
    route=ts.transpileModule(route,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
    const {POST}=await import(`data:text/javascript;base64,${Buffer.from(route).toString('base64')}`);
    const request=(body)=>new Request('https://test.invalid/api/interview',{method:'POST',body:JSON.stringify(body)});
    assert.equal((await POST(request({answers:[],questions:[],kind:'project'}))).status,400);assert.equal(calls,0);
    assert.equal((await POST(request({answers:['x'.repeat(260000)],questions:['q'],kind:'project'}))).status,413);assert.equal(calls,0);
    allowance=false;const input={answers:['알림을 뺐어.'],questions:['어떤 선택이었어?'],kind:'project'};
    assert.equal((await POST(request(input))).status,429);assert.equal(calls,0);
    allowance=true;const q=await POST(request(input));assert.equal(q.status,200);assert.equal((await q.json()).lens,'결정의 기준');assert.equal(calls,1);
    reply={headline:'알림 제외',insights:[{label:'선택',quote:'알림을 뺐어.',answerIndex:0}],gaps:['기준은?'],nextQuestion:'왜 제외했어?'};
    const s=await POST(request({...input,mode:'summary'}));assert.equal(s.status,200);assert.equal((await s.json()).synthesis.insights[0].quote,input.answers[0]);
    reply.insights[0].quote='매출이 10배 늘었다';assert.equal((await POST(request({...input,mode:'summary'}))).status,502);
  }finally{globalThis.fetch=savedFetch;delete globalThis.__notebookEnv}
});
