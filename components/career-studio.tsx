'use client';
import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  LoaderCircle,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { noteTitle, type Note } from '@/lib/notebook';
import {
  EMPTY_CONTEXT,
  STAR_KEYS,
  STAR_LABELS,
  verifyDraft,
  verifyMatches,
  type CareerContext,
  type SavedDraft,
  type Star,
  type Matches,
} from '@/lib/career';

async function generate(
  action: 'draft' | 'match',
  notes: Note[],
  context: CareerContext,
  signal: AbortSignal,
) {
  const response = await fetch(
    `${Capacitor.isNativePlatform() ? 'https://deep-note-second-brain.vudrkd116.chatgpt.site' : ''}/api/interview`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        mode: 'career',
        action,
        job: context.job,
        question: context.question,
        limit: context.limit,
        notes: notes.map((n) => ({
          id: n.id,
          title: noteTitle(n),
          answers: n.answers,
        })),
      }),
    },
  );
  if (!response.ok)
    throw Error(
      response.status === 429
        ? '오늘의 공용 AI 한도를 모두 사용했어요. 원문·기존 초안은 그대로 사용할 수 있어요.'
        : '생성하지 못했어요. 원문은 그대로 남아 있어요. 잠시 후 직접 다시 시도해주세요.',
    );
  const data = (await response.json()) as { result?: unknown };
  return data.result;
}
function ContextFields({
  value,
  onChange,
  disabled = false,
}: {
  value: CareerContext;
  onChange: (v: CareerContext) => void;
  disabled?: boolean;
}) {
  return (
    <div className="career-fields">
      <label>
        공고 링크 <span>선택 · 참고용으로만 보관</span>
        <input
          type="url"
          value={value.url}
          maxLength={2000}
          disabled={disabled}
          placeholder="https://…"
          onChange={(e) => onChange({ ...value, url: e.target.value })}
        />
      </label>
      <p className="small">
        링크의 내용은 자동으로 읽지 않아요. 아래에 업무·자격요건 또는 자소서
        문항을 붙여넣어주세요.
      </p>
      <label>
        공고의 주요 업무·자격요건
        <textarea
          value={value.job}
          maxLength={10000}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, job: e.target.value })}
          placeholder="예: 사용자 문제를 파악하고 우선순위를 정해 서비스를 개선합니다."
        />
      </label>
      <label>
        자소서 항목 또는 면접 질문
        <textarea
          value={value.question}
          maxLength={2000}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, question: e.target.value })}
          placeholder="예: 제한된 자원 속에서 문제를 해결한 경험을 소개해주세요."
        />
      </label>
      <label>
        자소서 목표 글자 수 <span>공백 포함 · 200~2,000자</span>
        <input
          type="number"
          min={200}
          max={2000}
          step={100}
          value={value.limit}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...value, limit: Number(e.target.value) })
          }
        />
      </label>
    </div>
  );
}
export function StarView({ star }: { star: Star }) {
  return (
    <div className="star-grid">
      {STAR_KEYS.map((key) => (
        <article key={key}>
          <h3>{STAR_LABELS[key]}</h3>
          <p>{star[key].text}</p>
          {star[key].evidence.length > 0 && (
            <details>
              <summary>원문 근거 확인</summary>
              {star[key].evidence.map((e, i) => (
                <blockquote key={i}>
                  {e.quote}
                  <small>답변 {e.answerIndex + 1}</small>
                </blockquote>
              ))}
            </details>
          )}
        </article>
      ))}
    </div>
  );
}
export function DraftPanel({
  note,
  onSave,
  initialContext,
}: {
  note: Note;
  onSave: (draft: SavedDraft) => boolean;
  initialContext?: CareerContext;
}) {
  const [context, setContext] = useState<CareerContext>(
      initialContext ?? note.career?.context ?? EMPTY_CONTEXT,
    ),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [consent, setConsent] = useState(false);
  const controller = useRef<AbortController | null>(null),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      controller.current?.abort();
    };
  }, []);
  const draft =
    note.career?.sourceKey === JSON.stringify(note.answers)
      ? verifyDraft(note.career, note.answers)
      : undefined;
  const changedContext =
    !!draft && JSON.stringify(context) !== JSON.stringify(note.career?.context);
  async function run() {
    if (busy) return;
    setBusy(true);
    setNotice('');
    const ctl = new AbortController();
    controller.current = ctl;
    const timeout = setTimeout(() => ctl.abort(), 30000);
    try {
      const result = verifyDraft(
        await generate('draft', [note], context, ctl.signal),
        note.answers,
      );
      if (!result)
        throw Error(
          '원문 근거를 확인하지 못했어요. 기존 기록은 그대로 남겨뒀어요.',
        );
      if (live.current) {
        const saved = onSave({
          ...result,
          sourceKey: JSON.stringify(note.answers),
          context: { ...context },
          created: new Date().toISOString(),
        });
        setNotice(
          saved
            ? '초안을 이 경험 노트에 저장했어요. 사실과 문항 적합성을 확인한 뒤 사용해주세요.'
            : '분석 중 원문이 바뀌어 초안을 저장하지 않았어요. 수정한 원문으로 다시 생성해주세요.',
        );
      }
    } catch (e) {
      if (live.current)
        setNotice(
          e instanceof Error && e.name !== 'AbortError'
            ? e.message
            : '시간이 오래 걸려 중단했어요. 자동 재시도하지 않으며 원문은 그대로예요.',
        );
    } finally {
      clearTimeout(timeout);
      if (live.current) setBusy(false);
    }
  }
  function edit(field: 'interview' | 'essay', value: string) {
    if (draft && note.career)
      onSave({ ...note.career, ...draft, [field]: value });
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(
        '초안만 복사했어요. 제출 전에 [확인 필요] 표시를 확인해주세요.',
      );
    } catch {
      setNotice(
        '복사 권한이 없어요. 초안 내용을 선택하거나 파일로 받아주세요.',
      );
    }
  }
  function download(text: string, kind: string) {
    const url = URL.createObjectURL(
      new Blob([text], { type: 'text/plain;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `Deep-Note-${kind}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const validLimit =
    Number.isInteger(context.limit) &&
    context.limit >= 200 &&
    context.limit <= 2000;
  return (
    <section className="career-panel">
      <span className="eyebrow">EXPERIENCE → APPLICATION</span>
      <h2>면접·자소서로 옮겨 쓰기</h2>
      <p>말한 사실은 그대로, 전달 순서와 문장을 다듬어요.</p>
      <details className="career-context" open={!!initialContext}>
        <summary>
          맞출 공고·문항 입력 <span>선택</span>
        </summary>
        <ContextFields
          value={context}
          onChange={(v) => {
            setContext(v);
            setConsent(false);
          }}
          disabled={busy}
        />
      </details>
      <label className="send-consent" htmlFor="draft-consent">
        <Checkbox
          id="draft-consent"
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
          disabled={busy}
        />
        <span>
          이 노트의 답변과 입력한 공고·문항을 Gemini에 보내는 데 동의해요. 무료
          API 입력은 제품 개선에 사용될 수 있어요.
        </span>
      </label>
      <p className="small">
        생성 1회가 공용 한도에 포함돼요. 재생성하면 이 노트의 기존 초안을
        교체해요. 긴 답변은 앞뒤 핵심 구간을 분석하며, 전체 원문은 노트에
        보존돼요.
      </p>
      <button
        className="primary"
        disabled={
          busy ||
          !consent ||
          !validLimit ||
          !note.answers.length ||
          note.answers.some((a) => !a.trim() || a.length > 12000)
        }
        onClick={() => void run()}
      >
        {busy ? (
          <LoaderCircle className="spin" size={18} />
        ) : (
          <ArrowRight size={18} />
        )}{' '}
        {busy
          ? '근거를 확인하며 초안을 만드는 중…'
          : draft
            ? '이 조건으로 다시 만들기'
            : 'STAR·면접·자소서 초안 만들기'}
      </button>
      {notice && (
        <p className="notice" aria-live="polite">
          {notice}
        </p>
      )}
      {draft && (
        <>
          <p className="small">
            AI 초안 ·{' '}
            {new Date(note.career!.created).toLocaleDateString('ko-KR')} 생성 ·
            합격이나 사실의 완전성을 보장하지 않아요.
          </p>
          {changedContext && (
            <p className="notice">
              아래는 이전 조건으로 만든 초안이에요. 입력한 새 공고·문항은 아직
              반영되지 않았어요.
            </p>
          )}
          <Tabs defaultValue="star" className="career-tabs">
            <TabsList>
              <TabsTrigger value="star">STAR</TabsTrigger>
              <TabsTrigger value="interview">면접 말하기</TabsTrigger>
              <TabsTrigger value="essay">자소서</TabsTrigger>
            </TabsList>
            <TabsContent value="star">
              <StarView star={draft.star} />
            </TabsContent>
            {(['interview', 'essay'] as const).map((field) => (
              <TabsContent key={field} value={field}>
                <label className="draft-label">
                  {field === 'interview'
                    ? '소리 내어 읽으며 내 말투로 다듬어보세요.'
                    : '문항에 답하는지 확인하고 수정하세요.'}
                  <textarea
                    value={draft[field]}
                    maxLength={field === 'interview' ? 2500 : 5000}
                    disabled={busy}
                    onChange={(e) => edit(field, e.target.value)}
                  />
                </label>
                <p className="small">
                  {Array.from(draft[field]).length.toLocaleString()}자 (공백
                  포함)
                  {field === 'essay'
                    ? ` / 목표 ${note.career!.context.limit}자`
                    : ''}
                </p>
                {field === 'essay' &&
                  Array.from(draft.essay).length >
                    note.career!.context.limit && (
                    <p className="notice">
                      목표 분량을 넘었어요. 문장이 잘리지 않도록 자동으로 자르지
                      않았습니다. 제출 전 줄여주세요.
                    </p>
                  )}
                <div className="draft-actions">
                  <button
                    className="secondary"
                    onClick={() => void copy(draft[field])}
                  >
                    <Copy size={17} /> 초안 복사
                  </button>
                  <button
                    className="secondary"
                    onClick={() => download(draft[field], field)}
                  >
                    <Download size={17} /> .txt 받기
                  </button>
                </div>
              </TabsContent>
            ))}
          </Tabs>
          <div className="gaps">
            <h3>제출 전에 확인할 것</h3>
            {draft.checks.map((c, i) => (
              <p key={i}>• {c}</p>
            ))}
            <p>
              팀 성과와 내 기여, 숫자, [확인 필요] 표시를 원문과 대조해주세요.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
export function CareerStudio({
  notes,
  onBack,
  onChoose,
}: {
  notes: Note[];
  onBack: () => void;
  onChoose: (note: Note, context: CareerContext) => void;
}) {
  const [context, setContext] = useState<CareerContext>(EMPTY_CONTEXT),
    [selected, setSelected] = useState<string[]>([]),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [result, setResult] = useState<Matches>();
  const ctl = useRef<AbortController | null>(null),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      ctl.current?.abort();
    };
  }, []);
  const candidates = notes.filter(
      (n) =>
        n.complete &&
        n.answers.length &&
        n.answers.every((a) => a.trim() && a.length <= 12000),
    ),
    chosen = candidates.filter((n) => selected.includes(n.id));
  const total = chosen.reduce((s, n) => s + n.answers.join('').length, 0);
  const changeContext = (v: CareerContext) => {
    setContext(v);
    setResult(undefined);
    setConsent(false);
  };
  async function run() {
    setBusy(true);
    setNotice('');
    setResult(undefined);
    const controller = new AbortController();
    ctl.current = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const value = verifyMatches(
        await generate('match', chosen, context, controller.signal),
        chosen,
        context,
      );
      if (!value)
        throw Error(
          '추천 근거를 확인하지 못했어요. 다른 경험이나 문항으로 시도해주세요.',
        );
      if (live.current) setResult(value);
    } catch (e) {
      if (live.current)
        setNotice(
          e instanceof Error && e.name !== 'AbortError'
            ? e.message
            : '요청 시간이 초과됐어요. 자동 재시도하지 않아요.',
        );
    } finally {
      clearTimeout(timer);
      if (live.current) setBusy(false);
    }
  }
  return (
    <section className="career-studio screen-enter">
      <button className="text-button" onClick={onBack}>
        <ArrowLeft size={17} /> 내 노트로
      </button>
      <span className="eyebrow">FIND YOUR EVIDENCE</span>
      <h1>
        이 문항에,
        <br />
        어떤 경험을 꺼낼까요?
      </h1>
      <p>공고의 요구와 내 행동 사이에 실제 연결점이 있는지 찾아요.</p>
      <ContextFields value={context} onChange={changeContext} disabled={busy} />
      <h2>분석할 경험 선택</h2>
      <p className="small">최대 5개 · 선택한 원문만 전송 · 합계 60,000자까지</p>
      {!candidates.length ? (
        <p className="notice">
          먼저 경험 하나를 완성해주세요. 아직 작성 중인 노트는 분석에 보내지
          않아요.
        </p>
      ) : (
        <div className="candidate-list">
          {candidates.map((n) => (
            <label key={n.id} htmlFor={`candidate-${n.id}`}>
              <Checkbox
                id={`candidate-${n.id}`}
                checked={selected.includes(n.id)}
                disabled={
                  busy || (!selected.includes(n.id) && selected.length >= 5)
                }
                onCheckedChange={(v) => {
                  setSelected((prev) =>
                    v === true
                      ? [...prev, n.id]
                      : prev.filter((id) => id !== n.id),
                  );
                  setResult(undefined);
                  setConsent(false);
                }}
              />
              <span>
                <strong>{noteTitle(n)}</strong>
                <small>
                  {n.answers.length}개 답변 ·{' '}
                  {n.answers.join('').length.toLocaleString()}자
                </small>
              </span>
            </label>
          ))}
        </div>
      )}
      <p className="small">
        {chosen.length}개 선택 · {total.toLocaleString()}자
        {total > 60000 ? ' — 경험 수를 줄여주세요.' : ''}
      </p>
      <p className="small">
        긴 답변은 앞뒤 핵심 구간만 분석해요. 전체 원문은 그대로 보존돼요.
      </p>
      <label className="send-consent" htmlFor="match-consent">
        <Checkbox
          id="match-consent"
          checked={consent}
          disabled={busy}
          onCheckedChange={(v) => setConsent(v === true)}
        />
        <span>
          선택한 경험과 공고·문항을 Gemini로 전송하는 데 동의해요. 개인정보와
          회사 기밀은 제외했어요. 무료 API 입력은 제품 개선에 사용될 수 있어요.
        </span>
      </label>
      <button
        className="primary"
        onClick={() => void run()}
        disabled={
          busy ||
          !consent ||
          !chosen.length ||
          total > 60000 ||
          (!context.job.trim() && !context.question.trim()) ||
          !Number.isInteger(context.limit) ||
          context.limit < 200 ||
          context.limit > 2000
        }
      >
        {busy ? (
          <LoaderCircle size={18} className="spin" />
        ) : (
          <ArrowRight size={18} />
        )}{' '}
        {busy ? '요구사항과 원문을 비교하는 중…' : '선택한 경험 추천받기'}
      </button>
      <p className="small">
        추천 1회가 공용 한도에 포함돼요. 이 화면을 나가면 입력한 공고와 추천
        결과는 사라져요. 선택 후 만든 초안은 해당 노트에 저장돼요.
      </p>
      {notice && (
        <p className="notice" aria-live="polite">
          {notice}
        </p>
      )}
      {result && (
        <section className="recommendations">
          <h2>추천 결과</h2>
          <p>{result.message}</p>
          {result.matches.map((m, i) => {
            const n = chosen.find((n) => n.id === m.noteId);
            if (!n) return null;
            return (
              <article key={m.noteId}>
                <span className="eyebrow">
                  {i + 1} ·{' '}
                  {m.fit === 'strong'
                    ? '연결 근거 있음'
                    : '일부 연결 · 보완 필요'}
                </span>
                <h3>{noteTitle(n)}</h3>
                <p>
                  <strong>공고·문항의 요구</strong>
                  <br />“{m.requirement}”
                </p>
                <p>{m.reason}</p>
                {m.evidence.map((e, j) => (
                  <blockquote key={j}>
                    {e.quote}
                    <small>답변 {e.answerIndex + 1} 원문</small>
                  </blockquote>
                ))}
                <p>
                  <strong>이렇게 풀어보기</strong>
                  <br />
                  {m.angle}
                </p>
                {m.gaps.length > 0 && (
                  <div className="gaps">
                    <h3>아직 부족한 근거</h3>
                    {m.gaps.map((g, j) => (
                      <p key={j}>• {g}</p>
                    ))}
                  </div>
                )}
                <button
                  className="secondary"
                  onClick={() => onChoose(n, { ...context })}
                >
                  이 경험으로 초안 준비 <ArrowRight size={17} />
                </button>
              </article>
            );
          })}
        </section>
      )}
    </section>
  );
}
