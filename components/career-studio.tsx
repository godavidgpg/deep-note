'use client';
import { ExperienceRefinement } from '@/components/experience-refinement';
import { ContextFields } from '@/components/application-context';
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
import { isReviewed, noteTitle, type Note } from '@/lib/notebook';
import {
  EMPTY_CONTEXT,
  STAR_KEYS,
  STAR_LABELS,
  verifyDraft,
  verifyMatches,
  retainAngle,
  draftHistory,
  draftIdentity,
  DRAFT_HISTORY_LIMIT,
  type CareerContext,
  type SavedDraft,
  type Star,
  type Matches,
  type RefinementWork,
} from '@/lib/career';

async function generate(
  action: 'draft' | 'match' | 'refine',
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
        ...(action !== 'match' && context.angle
          ? { angle: context.angle }
          : {}),
        limit: action === 'match' ? 700 : context.limit,
        notes: notes.map((n) => ({
          id: n.id,
          title: noteTitle(n),
          answers: n.answers,
        })),
      }),
    },
  );
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw Error(
      failure?.error ||
        '생성하지 못했어요. 원문은 그대로 남아 있어요. 잠시 후 다시 시도해주세요.',
    );
  }
  const data = (await response.json()) as { result?: unknown };
  return data.result;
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
  onContextChange,
  onDeleteDraft,
}: {
  note: Note;
  onSave: (draft: SavedDraft) => boolean;
  initialContext?: CareerContext;
  onContextChange: (context: CareerContext) => void;
  onDeleteDraft: (id: string) => void;
}) {
  const [context, setContext] = useState<CareerContext>(
      initialContext ?? note.career?.context ?? EMPTY_CONTEXT,
    ),
    [busy, setBusy] = useState(false),
    [parsing, setParsing] = useState(false),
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
  const history = draftHistory(note.drafts, note.career);
  const historyFull = history.length >= DRAFT_HISTORY_LIMIT;
  function changeContext(next: CareerContext) {
    const value = retainAngle(context, next);
    setContext(value);
    onContextChange(value);
    setConsent(false);
  }
  async function run() {
    if (busy || historyFull) return;
    setBusy(true);
    setNotice('');
    const ctl = new AbortController();
    controller.current = ctl;
    const timeout = setTimeout(() => ctl.abort(), 45000);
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
          id: crypto.randomUUID(),
          ...result,
          sourceKey: JSON.stringify(note.answers),
          context: { ...context },
          created: new Date().toISOString(),
        });
        setNotice(
          saved
            ? '새 초안을 보관했어요. 이전 문항의 초안도 그대로 남아 있어요.'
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
      <h2>경험 하나, 문항에 맞는 여러 초안</h2>
      <p>원문은 지키고, 지원할 문항마다 관점과 문장을 따로 보관해요.</p>
      {history.length > 0 && (
        <details className="draft-history">
          <summary>
            보관한 문항별 초안 <strong>{history.length}</strong>
          </summary>
          <p className="small">
            각 초안에는 그때의 문항·관점·경험 원문이 함께 남아요. 원문이 바뀐
            초안은 참고용으로 볼 수 있어요.
          </p>
          {[...history].reverse().map((d) => {
            const currentSource = d.sourceKey === JSON.stringify(note.answers);
            return (
              <details key={draftIdentity(d)} className="history-item">
                <summary>
                  <span>
                    {d.context.posting?.company || '지원 문항'} ·{' '}
                    {d.context.question || '문항 없이 정리'}
                    <small>
                      {new Date(d.created).toLocaleString('ko-KR')} ·{' '}
                      {currentSource
                        ? '현재 원문과 일치'
                        : '원문 변경 · 다시 검토 필요'}
                    </small>
                  </span>
                </summary>
                {d.context.angle && (
                  <p className="match-angle">
                    <strong>그때 선택한 관점</strong>
                    <br />
                    {d.context.angle}
                  </p>
                )}
                <p className="history-essay">{d.essay}</p>
                <details>
                  <summary>이 초안을 만든 원문</summary>
                  {(JSON.parse(d.sourceKey) as string[]).map((answer, i) => (
                    <blockquote key={i}>
                      {answer}
                      <small>답변 {i + 1}</small>
                    </blockquote>
                  ))}
                </details>
                <div className="draft-actions">
                  <button
                    className="secondary"
                    disabled={busy || !currentSource}
                    onClick={() => {
                      if (onSave(d)) {
                        setContext(d.context);
                        onContextChange(d.context);
                        setConsent(false);
                        setNotice(
                          '보관한 초안을 편집 영역에 불러왔어요. 다른 초안은 유지돼요.',
                        );
                      }
                    }}
                  >
                    이 초안 이어서 수정
                  </button>
                  <button
                    className="secondary"
                    onClick={() =>
                      download(
                        `문항: ${d.context.question}\n관점: ${d.context.angle || ''}\n\n${d.essay}\n\n작성 당시 원문\n${(JSON.parse(d.sourceKey) as string[]).join('\n\n')}`,
                        'saved-draft',
                      )
                    }
                  >
                    초안·원문 받기
                  </button>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          '이 보관 초안을 삭제할까요? 경험 원문과 다른 초안은 유지돼요.',
                        )
                      )
                        onDeleteDraft(draftIdentity(d));
                    }}
                  >
                    이 초안 삭제
                  </button>
                </div>
              </details>
            );
          })}
        </details>
      )}
      <details className="career-context" open={!!initialContext}>
        <summary>
          맞출 공고·문항 입력 <span>선택</span>
        </summary>
        <ContextFields
          value={context}
          onChange={changeContext}
          disabled={busy}
          onWorking={setParsing}
        />
      </details>
      <label className="angle-editor">
        <strong>이 경험에서 강조할 관점</strong>
        <span>
          추천받은 방향을 내 의도에 맞게 고쳐보세요. 초안의 전달 순서에
          반영돼요.
        </span>
        <textarea
          value={context.angle ?? ''}
          maxLength={300}
          rows={3}
          disabled={busy}
          placeholder="예: 큰 성과보다, 고객의 불편을 발견하고 직접 바꾼 행동을 강조"
          onChange={(e) => changeContext({ ...context, angle: e.target.value })}
        />
        <small>
          관점은 서술 방향이에요. 결과·수치 등 사실은 경험 원문에서 확인해요.
        </small>
      </label>
      <label className="send-consent" htmlFor="draft-consent">
        <Checkbox
          id="draft-consent"
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
          disabled={busy}
        />
        <span>
          이 노트의 답변과 입력한 공고·문항·관점을 Gemini에 보내는 데 동의해요.
          무료 API 입력은 제품 개선에 사용될 수 있어요.
        </span>
      </label>
      <p className="small">
        생성 1회가 공용 한도에 포함돼요. 새로 생성해도 기존 초안은 보관돼요. 긴
        답변은 앞뒤 핵심 구간을 분석하며, 전체 원문은 노트에 보존돼요.
      </p>
      <button
        className="primary"
        disabled={
          busy ||
          historyFull ||
          parsing ||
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
      {historyFull && (
        <p className="notice">
          초안 {DRAFT_HISTORY_LIMIT}개를 보관 중이에요. 필요한 초안을 파일로
          받은 뒤 보관 목록에서 불필요한 초안을 삭제하면 새로 만들 수 있어요.
          기존 초안을 이어서 수정할 수도 있어요.
        </p>
      )}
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
              아래는 이전 조건으로 만든 초안이에요. 입력한 새 공고·문항·관점은
              아직 반영되지 않았어요.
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
          <SubmissionCheck
            key={`${note.career!.created}-${draft.essay}`}
            essay={draft.essay}
            limit={note.career!.context.limit}
          />
        </>
      )}
    </section>
  );
}
function SubmissionCheck({ essay, limit }: { essay: string; limit: number }) {
  const [checked, setChecked] = useState<number[]>([]);
  const length = Array.from(essay).length;
  const placeholders = (essay.match(/\[확인\s*필요[^\]]*\]/g) ?? []).length;
  return (
    <section className="submission-check">
      <span className="eyebrow">마지막은 내 판단으로</span>
      <h3>제출 전에 직접 확인해요</h3>
      <div className="submission-facts">
        <span>
          {length.toLocaleString()} / {limit.toLocaleString()}자
          {length > limit ? ' · 분량 초과' : ' · 분량 이내'}
        </span>
        <span>
          {placeholders
            ? `확인 필요 표시 ${placeholders}곳`
            : '확인 필요 표시 없음'}
        </span>
      </div>
      {[
        '팀이 한 일과 내가 한 일을 구분했고, 없는 수치·성과를 넣지 않았어요.',
        '첫 문장이 이 문항에 답하고, 선택한 관점이 드러나요.',
        '꼬리 질문을 받아도 내 행동과 선택 이유를 직접 설명할 수 있어요.',
      ].map((label, i) => (
        <label key={label}>
          <input
            type="checkbox"
            checked={checked.includes(i)}
            onChange={(e) =>
              setChecked((v) =>
                e.target.checked ? [...v, i] : v.filter((x) => x !== i),
              )
            }
          />
          <span>{label}</span>
        </label>
      ))}
      <p className="small" aria-live="polite">
        내가 확인한 항목 {checked.length}/3 · 자동 합격 평가가 아니에요. 내용을
        수정하면 다시 확인해요.
      </p>
    </section>
  );
}

export function CareerStudio({
  notes,
  onBack,
  onChoose,
  initialContext,
  onContextChange,
  onCreate,
  onDemo,
  onRefinementWork,
  onRefinementApply,
}: {
  notes: Note[];
  onBack: () => void;
  onChoose: (note: Note, context: CareerContext) => void;
  initialContext: CareerContext;
  onContextChange: (context: CareerContext) => void;
  onCreate: () => void;
  onDemo: () => void;
  onRefinementWork: (
    id: string,
    work: RefinementWork | undefined,
    sourceKey: string,
  ) => boolean;
  onRefinementApply: (id: string, work: RefinementWork) => boolean;
}) {
  const [context, setContext] = useState<CareerContext>(initialContext),
    [selected, setSelected] = useState<string[]>([]),
    [refining, setRefining] = useState<{
      id: string;
      context: CareerContext;
    }>(),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [result, setResult] = useState<Matches>(),
    [parsing, setParsing] = useState(false);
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
    onContextChange(v);
    setResult(undefined);
    setConsent(false);
  };
  async function run() {
    setBusy(true);
    setNotice('');
    setResult(undefined);
    const controller = new AbortController();
    ctl.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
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
  const refiningNote = notes.find((n) => n.id === refining?.id);
  if (refiningNote && refining)
    return (
      <ExperienceRefinement
        key={refiningNote.id}
        note={refiningNote}
        context={refining.context}
        onBack={() => setRefining(undefined)}
        onWork={onRefinementWork}
        onApply={onRefinementApply}
        generate={(n, c, signal) => generate('refine', [n], c, signal)}
      />
    );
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
      <p>문항에 답할 경험을 고르고, 그 안에서 강조할 행동과 판단을 찾아요.</p>
      <button className="text-button" onClick={onDemo}>
        문항에 따라 달라지는 추천 체험하기
      </button>
      <ContextFields
        value={context}
        onChange={changeContext}
        disabled={busy}
        showLimit={false}
        onWorking={setParsing}
      />
      {!candidates.length ? (
        <section className="empty-experience">
          <h2>이제 경험 하나를 꺼내볼까요?</h2>
          <p>
            알바·동아리·프로젝트도 좋아요. 수치로 된 성과가 없어도 시작할 수
            있어요.
          </p>
          <button className="primary" onClick={onCreate}>
            이 문항에 쓸 경험 기록하기 <ArrowRight size={18} />
          </button>
        </section>
      ) : (
        <>
          {candidates.some((n) => n.refinement) && (
            <section className="refinement-resume">
              <h2>다듬던 경험 이어하기</h2>
              {candidates
                .filter((n) => n.refinement)
                .map((n) => (
                  <button
                    key={n.id}
                    className="secondary"
                    onClick={() => setRefining({ id: n.id, context })}
                  >
                    {noteTitle(n)} · 이어하기{' '}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                ))}
            </section>
          )}
          <h2>분석할 경험 선택</h2>
          <p className="small">
            최대 5개 · 선택한 원문만 전송 · 합계 60,000자까지
          </p>
          {!candidates.length ? (
            <p className="notice">
              아직 완성한 경험 카드가 없어요. 떠오르는 활동 하나에서 시작해요.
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
                      {isReviewed(n) ? '내가 검토한 기록' : '원문 검토 전'} ·{' '}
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
            추천 시 긴 답변은 앞뒤 핵심 구간을, 경험 다듬기에서는 전체를 읽어요.
            전체 원문은 그대로 보존돼요.
          </p>
          <section className="refinement-entry">
            <h3>쓸 경험을 이미 골랐나요?</h3>
            <p className="small">
              경험 하나와 자소서 문항을 고르면, 원문에서 강조할 관점과 보강할
              내용을 찾아요.
            </p>
            <button
              className="secondary"
              disabled={
                busy ||
                parsing ||
                chosen.length !== 1 ||
                !context.question.trim() ||
                total > 60000
              }
              onClick={() => setRefining({ id: chosen[0].id, context })}
            >
              선택한 경험을 문항에 맞게 다듬기{' '}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            {(chosen.length !== 1 || !context.question.trim()) && (
              <p className="small">
                자소서 문항을 입력하고 경험을 하나만 선택해주세요.
              </p>
            )}
          </section>
          <label className="send-consent" htmlFor="match-consent">
            <Checkbox
              id="match-consent"
              checked={consent}
              disabled={busy}
              onCheckedChange={(v) => setConsent(v === true)}
            />
            <span>
              선택한 경험과 공고·문항을 Gemini로 전송하는 데 동의해요.
              개인정보와 회사 기밀은 제외했어요. 무료 API 입력은 제품 개선에
              사용될 수 있어요.
            </span>
          </label>
          <button
            className="primary"
            onClick={() => void run()}
            disabled={
              busy ||
              parsing ||
              !consent ||
              !chosen.length ||
              total > 60000 ||
              (!context.job.trim() && !context.question.trim())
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
            추천 1회가 공용 한도에 포함돼요. 공고·문항은 탭 이동 시 유지되지만
            이 브라우저에 저장돼요. 추천 결과는 이 화면에서만 확인할 수 있고,
            생성한 초안은 해당 경험 노트에 저장돼요.
          </p>
          {notice && (
            <p className="notice" aria-live="polite">
              {notice}
            </p>
          )}
          <button className="text-button" disabled={busy} onClick={onCreate}>
            새 경험 기록하기
          </button>
        </>
      )}
      {result && (
        <section className="recommendations">
          <h2>이 문항에 꺼낼 경험과 관점</h2>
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
                <p>
                  <strong>이 경험을 추천하는 이유</strong>
                  <br />
                  {m.reason}
                </p>
                {m.evidence.map((e, j) => (
                  <blockquote key={j}>
                    {e.quote}
                    <small>답변 {e.answerIndex + 1} 원문</small>
                  </blockquote>
                ))}
                <p className="match-angle">
                  <strong>초안에서 강조할 관점</strong>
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
                  className="primary"
                  disabled={!context.question.trim()}
                  onClick={() =>
                    setRefining({
                      id: n.id,
                      context: { ...context, angle: m.angle },
                    })
                  }
                >
                  이 경험을 문항에 맞게 다듬기{' '}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
                <button
                  className="secondary"
                  onClick={() => onChoose(n, { ...context, angle: m.angle })}
                >
                  이 경험·관점으로 초안 준비 <ArrowRight size={17} />
                </button>
              </article>
            );
          })}
        </section>
      )}
    </section>
  );
}
