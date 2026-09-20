'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, LoaderCircle } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { noteTitle, type Note } from '@/lib/notebook';
import {
  verifyRefinement,
  type CareerContext,
  type RefinementWork,
} from '@/lib/career';

type Props = {
  note: Note;
  context: CareerContext;
  onBack: () => void;
  onWork: (
    id: string,
    work: RefinementWork | undefined,
    sourceKey: string,
  ) => boolean;
  onApply: (id: string, work: RefinementWork) => boolean;
  generate: (
    note: Note,
    context: CareerContext,
    signal: AbortSignal,
  ) => Promise<unknown>;
};
export function ExperienceRefinement({
  note,
  context,
  onBack,
  onWork,
  onApply,
  generate,
}: Props) {
  const [work, setWork] = useState(note.refinement);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => ctl.current?.abort();
  }, []);
  const sourceKey = JSON.stringify(note.answers);
  const stale = !!work && work.sourceKey !== sourceKey;
  const target = work?.context ?? context;
  const total =
    note.answers.join('').length +
    (work?.answers.reduce((s, a) => s + a.trim().length, 0) ?? 0);
  async function analyze() {
    setBusy(true);
    setNotice('');
    const controller = new AbortController();
    ctl.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const plan = verifyRefinement(
        await generate(note, context, controller.signal),
        note.answers,
      );
      if (controller.signal.aborted) return;
      if (!plan)
        throw Error(
          '원문과 연결되는 분석을 확인하지 못했어요. 다시 시도해주세요.',
        );
      const next = {
        sourceKey,
        context,
        plan,
        answers: plan.questions.map(() => ''),
      };
      if (!onWork(note.id, next, sourceKey))
        throw Error(
          '분석 중 원문이 바뀌었어요. 새 원문으로 다시 분석해주세요.',
        );
      setWork(next);
    } catch (e) {
      setNotice(
        e instanceof Error && e.name !== 'AbortError'
          ? e.message
          : '요청이 늦어 멈췄어요. 입력은 그대로 남아 있어요.',
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  function change(index: number, value: string) {
    if (!work) return;
    const next = {
      ...work,
      answers: work.answers.map((a, i) => (i === index ? value : a)),
    };
    setWork(next);
    if (!onWork(note.id, next, sourceKey))
      setNotice(
        '입력을 노트에 반영하지 못했어요. 이 화면의 답변을 복사해 보관해주세요.',
      );
    else setNotice('');
  }
  function restart() {
    if (
      work?.answers.some((a) => a.trim()) &&
      !window.confirm(
        '아직 원문에 추가하지 않은 보강 답변이 있어요. 이 답변을 비우고 새로 분석할까요?',
      )
    )
      return;
    if (onWork(note.id, undefined, sourceKey)) {
      setWork(undefined);
      setConsent(false);
      setNotice('');
    }
  }
  return (
    <section className="refinement screen-enter" aria-busy={busy}>
      <button className="text-button" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden="true" /> 지원 준비로
      </button>
      <span className="eyebrow">EXPERIENCE TO APPLICATION</span>
      <h1 ref={heading} tabIndex={-1}>
        기록한 경험을
        <br />이 문항에 맞게 다듬어요
      </h1>
      <p>이미 한 이야기는 살리고, 이번 문항에 필요한 내용만 더 꺼내요.</p>
      <div className="refinement-target">
        <span className="small">다듬을 경험</span>
        <h2>{noteTitle(note)}</h2>
        <span className="small">답할 문항</span>
        <p>{target.question}</p>
      </div>
      {work &&
        (target.question !== context.question ||
          target.job !== context.job) && (
          <p className="notice">
            이전에 보강하던 문항을 이어서 보고 있어요. 다른 문항은 아래에서 새로
            분석할 수 있어요.
          </p>
        )}
      <details className="refinement-source">
        <summary>기록한 원문 {note.answers.length}개 답변 보기</summary>
        {note.answers.map((a, i) => (
          <div key={i}>
            <strong>
              {i + 1}. {note.questions[i]?.text || '기록한 답변'}
            </strong>
            <p>{a}</p>
          </div>
        ))}
      </details>
      {!work ? (
        <>
          <p>
            문항에 맞는 관점과 그 근거를 찾고, 꼭 필요한 질문만 최대{' '}
            {Math.min(3, 8 - note.answers.length)}개 드려요.
          </p>
          {note.answers.length >= 8 && (
            <p className="notice">
              추가 답변 공간을 모두 사용했어요. 지금 기록에서 강조할 관점을 찾아
              초안으로 이어가요.
            </p>
          )}
          <label className="send-consent" htmlFor="refine-consent">
            <Checkbox
              id="refine-consent"
              checked={consent}
              disabled={busy}
              onCheckedChange={(v) => setConsent(v === true)}
            />
            <span>
              이 경험의 전체 원문과 공고·문항을 Gemini로 전송하는 데 동의해요.
              개인정보와 회사 기밀은 제외했어요. 무료 API 입력은 제품 개선에
              사용될 수 있어요.
            </span>
          </label>
          <button
            className="primary"
            disabled={
              busy ||
              !consent ||
              !context.question.trim() ||
              note.answers.join('').length > 60000 ||
              !!note.text.trim()
            }
            onClick={() => void analyze()}
          >
            {busy ? (
              <LoaderCircle size={18} className="spin" aria-hidden="true" />
            ) : (
              <ArrowRight size={18} aria-hidden="true" />
            )}
            {busy ? '문항과 경험을 함께 읽는 중…' : '문항에 맞게 분석하기'}
          </button>
          <p className="small">
            분석 1회가 공용 AI 한도에 포함돼요. 원문과 기존 초안은 유지돼요.
          </p>
        </>
      ) : (
        <>
          {stale && (
            <p className="notice" role="alert">
              분석한 뒤 원문이 바뀌었어요. 작성한 답변은 아래에 남아 있지만, 이
              분석을 적용할 수는 없어요. 필요한 내용을 복사해 두고 새로
              분석해주세요.
            </p>
          )}
          <div className="match-angle">
            <span className="eyebrow">
              {work.plan.fit === 'mismatch'
                ? '다른 경험을 권해요'
                : '이번 문항에서 강조할 관점'}
            </span>
            <h2>{work.plan.angle || '이 문항과의 연결을 다시 살펴봐요'}</h2>
            <p>{work.plan.reason}</p>
          </div>
          {work.plan.evidence.map((e, i) => (
            <blockquote key={i}>
              {e.quote}
              <small>답변 {e.answerIndex + 1} 원문</small>
            </blockquote>
          ))}
          {work.plan.questions.length > 0 && (
            <>
              <h2>이 부분만 더 들려주세요</h2>
              <p className="small">
                모르는 내용은 비워도 괜찮아요. AI가 빈칸을 성과로 채우지는
                않아요.
              </p>
            </>
          )}
          {work.plan.questions.map((q, i) => (
            <div className="refinement-answer" key={i}>
              <label htmlFor={'refinement-answer-' + i}>
                {i + 1}. {q}
              </label>
              <textarea
                id={'refinement-answer-' + i}
                rows={4}
                value={work.answers[i]}
                maxLength={12000}
                onChange={(e) => change(i, e.target.value)}
                placeholder="직접 겪은 사실과 그때의 생각을 적어주세요."
              />
              <span className="small">
                {work.answers[i].length.toLocaleString()} / 12,000자
              </span>
            </div>
          ))}
          {work.plan.questions.length > 0 && (
            <p className="small">
              작성 내용은 이 브라우저에 임시 보관돼요. 아래 버튼을 누르면 채운
              답변만 기존 원문 뒤에 추가해요.
            </p>
          )}
          {total > 60000 && (
            <p className="notice" role="alert">
              전체 기록은 60,000자까지 보관할 수 있어요. 추가 답변을{' '}
              {(total - 60000).toLocaleString()}자 줄여주세요.
            </p>
          )}
          {work.plan.fit !== 'mismatch' && (
            <button
              className="primary"
              disabled={stale || total > 60000}
              onClick={() => {
                if (!onApply(note.id, work))
                  setNotice(
                    '보강을 적용하지 못했어요. 원문 변경 여부와 남은 답변 공간을 확인해주세요. 입력은 그대로 보관돼요.',
                  );
              }}
            >
              {work.answers.some((a) => a.trim())
                ? '보강 저장하고 초안 준비'
                : '이 관점으로 초안 준비'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          <button className="text-button" onClick={restart}>
            현재 문항으로 새로 분석하기
          </button>
        </>
      )}
      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}
    </section>
  );
}
