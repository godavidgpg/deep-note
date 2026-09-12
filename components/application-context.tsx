'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Plus, LoaderCircle, Check } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  EMPTY_POSTING,
  POSTING_LABELS,
  postingText,
  verifyPosting,
  type CareerContext,
  type Posting,
} from '@/lib/career';

export function ContextFields({
  value,
  onChange,
  disabled = false,
  showLimit = true,
  onWorking,
}: {
  value: CareerContext;
  onChange: (value: CareerContext) => void;
  disabled?: boolean;
  showLimit?: boolean;
  onWorking?: (working: boolean) => void;
}) {
  const uid = useId();
  const [raw, setRaw] = useState(''),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [preview, setPreview] = useState<Posting>();
  const controller = useRef<AbortController | null>(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  const posting = value.posting ?? { ...EMPTY_POSTING, duties: value.job };
  const prompts = value.prompts?.length
    ? value.prompts
    : [{ id: 'initial', text: value.question, limit: value.limit }];
  const active = prompts.find((q) => q.id === value.activePrompt) ?? prompts[0];
  const locked = disabled || busy;
  function updatePosting(key: keyof Posting, text: string) {
    const next = { ...posting, [key]: text };
    const job = postingText(next);
    if (job.length > 10000) {
      setNotice('공고 전체를 10,000자 이내로 줄여주세요.');
      return;
    }
    onChange({ ...value, posting: next, job });
  }
  function updatePrompt(id: string, text: string, limit: number) {
    const next = prompts.map((q) => (q.id === id ? { ...q, text, limit } : q));
    onChange({
      ...value,
      prompts: next,
      activePrompt: active.id,
      question: id === active.id ? text : active.text,
      limit: id === active.id ? limit : active.limit,
    });
  }
  async function classify() {
    if (locked || !consent || !raw.trim()) return;
    setBusy(true);
    onWorking?.(true);
    setNotice('');
    setPreview(undefined);
    const ctl = new AbortController();
    controller.current = ctl;
    const timeout = setTimeout(() => ctl.abort(), 45000);
    try {
      const response = await fetch(
        `${Capacitor.isNativePlatform() ? 'https://deep-note-second-brain.vudrkd116.chatgpt.site' : ''}/api/interview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctl.signal,
          body: JSON.stringify({
            mode: 'career',
            action: 'parse',
            source: raw,
          }),
        },
      );
      if (!response.ok)
        throw Error(
          response.status === 429
            ? '공용 무료 한도를 사용했어요. 항목별 직접 입력은 계속 할 수 있어요.'
            : '분류하지 못했어요. 원문은 그대로이며 직접 입력할 수도 있어요.',
        );
      const data = (await response.json()) as { result?: unknown };
      const result = verifyPosting(data.result, raw);
      if (!result)
        throw Error(
          '공고 원문과 분류 결과를 대조하지 못했어요. 원문은 그대로 남아 있어요.',
        );
      if (alive.current) {
        setPreview(result);
        setNotice(
          '분류 초안을 확인해주세요. 원문 전체를 옮긴 것이 아니므로 빠진 조건도 살펴봐주세요.',
        );
      }
    } catch (error) {
      if (alive.current)
        setNotice(
          error instanceof Error && error.name !== 'AbortError'
            ? error.message
            : '시간이 오래 걸려 중단했어요. 자동 재시도하지 않아요.',
        );
    } finally {
      clearTimeout(timeout);
      if (alive.current) {
        setBusy(false);
        onWorking?.(false);
      }
    }
  }
  return (
    <div className="application-form">
      <section className="form-section">
        <div className="form-section-title">
          <span>01</span>
          <div>
            <h2>답할 문항</h2>
            <p>여러 문항을 적어두고, 지금 준비할 하나를 고르세요.</p>
          </div>
        </div>
        {prompts.map((q, i) => (
          <div
            className={`prompt-card ${q.id === active.id ? 'selected' : ''}`}
            key={q.id}
          >
            <div className="prompt-heading">
              <button
                className="text-button"
                disabled={locked}
                aria-pressed={q.id === active.id}
                onClick={() =>
                  onChange({
                    ...value,
                    prompts,
                    activePrompt: q.id,
                    question: q.text,
                    limit: q.limit,
                  })
                }
              >
                {q.id === active.id && <Check size={16} aria-hidden="true" />}
                문항 {i + 1}
                {q.id === active.id ? ' · 현재 준비 중' : ' 선택'}
              </button>
              {prompts.length > 1 && (
                <button
                  className="text-button"
                  disabled={locked}
                  aria-label={`문항 ${i + 1} 삭제`}
                  onClick={() => {
                    if (
                      q.text.trim() &&
                      !window.confirm('이 문항을 삭제할까요?')
                    )
                      return;
                    const next = prompts.filter((p) => p.id !== q.id);
                    const selected = q.id === active.id ? next[0] : active;
                    onChange({
                      ...value,
                      prompts: next,
                      activePrompt: selected.id,
                      question: selected.text,
                      limit: selected.limit,
                    });
                  }}
                >
                  삭제
                </button>
              )}
            </div>
            <label>
              자소서 항목 또는 면접 질문
              <textarea
                value={q.text}
                rows={3}
                maxLength={2000}
                disabled={locked}
                placeholder="예: 제한된 자원 속에서 문제를 해결한 경험을 소개해주세요."
                onChange={(e) => updatePrompt(q.id, e.target.value, q.limit)}
              />
            </label>
            {showLimit && (
              <label className="word-limit">
                목표 글자 수{' '}
                <span className="field-hint">공백 포함 · 200~2,000자</span>
                <input
                  type="number"
                  min={200}
                  max={2000}
                  step={100}
                  disabled={locked}
                  value={q.limit}
                  onChange={(e) =>
                    updatePrompt(q.id, q.text, Number(e.target.value))
                  }
                />
                {(!Number.isInteger(q.limit) ||
                  q.limit < 200 ||
                  q.limit > 2000) && (
                  <span className="field-error">
                    200~2,000 사이의 정수를 입력하세요.
                  </span>
                )}
              </label>
            )}
          </div>
        ))}
        <button
          className="text-button"
          disabled={locked || prompts.length >= 5}
          onClick={() => {
            const q = { id: crypto.randomUUID(), text: '', limit: 700 };
            onChange({
              ...value,
              prompts: [...prompts, q],
              activePrompt: q.id,
              question: '',
              limit: 700,
            });
          }}
        >
          <Plus size={18} aria-hidden="true" /> 문항 추가{' '}
          <span className="small">{prompts.length}/5</span>
        </button>
        {!showLimit && (
          <p className="small">
            글자 수는 경험을 고른 뒤 초안 작성 단계에서 맞출 수 있어요.
          </p>
        )}
      </section>
      <details className="context-details">
        <summary>
          회사·직무·공고 추가하기 <span className="small">선택</span>
        </summary>
        <section className="form-section">
          <div className="form-section-title">
            <span>01</span>
            <div>
              <h2>지원할 곳</h2>
              <p>회사와 직무는 선택 입력이에요.</p>
            </div>
          </div>
          <div className="field-pair">
            {(['company', 'role'] as const).map((key) => (
              <label key={key}>
                {POSTING_LABELS[key]}
                <input
                  value={posting[key]}
                  disabled={locked}
                  maxLength={200}
                  placeholder={
                    key === 'company' ? '예: 지원할 회사명' : '예: 서비스 기획'
                  }
                  onChange={(e) => updatePosting(key, e.target.value)}
                />
              </label>
            ))}
          </div>
          <details className="optional-link">
            <summary>
              공고 링크 보관 <span className="small">선택</span>
            </summary>
            <label>
              공고 주소
              <input
                type="url"
                value={value.url}
                disabled={locked}
                maxLength={2000}
                placeholder="https://…"
                onChange={(e) => onChange({ ...value, url: e.target.value })}
              />
            </label>
            <p className="small">링크를 자동으로 읽지는 않아요.</p>
          </details>
        </section>
        <section className="form-section">
          <div className="form-section-title">
            <span>02</span>
            <div>
              <h2>공고에서 찾는 사람</h2>
              <p>있는 항목만 입력하세요. 문항만으로 추천받아도 괜찮아요.</p>
            </div>
          </div>
          <details className="paste-posting">
            <summary>긴 공고를 통째로 붙여넣고 분류하기</summary>
            <label>
              공고 원문
              <textarea
                value={raw}
                maxLength={12000}
                rows={7}
                disabled={locked}
                onChange={(e) => {
                  setRaw(e.target.value);
                  setPreview(undefined);
                  setConsent(false);
                }}
                placeholder="주요 업무·자격요건·우대사항이 포함된 공고를 붙여넣으세요."
              />
            </label>
            <p className="small">
              {raw.length.toLocaleString()} / 12,000자 · 분류 1회가 기존 공용 AI
              한도에 포함돼요.
            </p>
            <label className="send-consent" htmlFor={`${uid}-parse`}>
              <Checkbox
                id={`${uid}-parse`}
                checked={consent}
                disabled={locked}
                onCheckedChange={(v) => setConsent(v === true)}
              />
              <span>
                이 공고 원문을 Gemini로 전송하는 데 동의해요. 개인정보·기밀은
                제외해주세요. 무료 API 입력은 제품 개선에 사용될 수 있어요.
              </span>
            </label>
            <button
              className="secondary"
              disabled={locked || !consent || !raw.trim()}
              onClick={() => void classify()}
            >
              {busy && (
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
              )}
              {busy ? '항목을 구분하는 중…' : 'AI로 항목 분류'}
            </button>
            {notice && (
              <p className="notice" aria-live="polite">
                {notice}
              </p>
            )}
            {preview && (
              <div className="classification-preview">
                <h3>적용 전 확인</h3>
                <dl>
                  {(Object.keys(POSTING_LABELS) as (keyof Posting)[]).map(
                    (key) => (
                      <div key={key}>
                        <dt>{POSTING_LABELS[key]}</dt>
                        <dd>
                          {preview[key] || '원문에서 찾지 못함 · 빈칸 유지'}
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
                <p className="small">
                  적용하면 현재 공고 항목을 이 내용으로 교체해요. 자소서 문항은
                  바꾸지 않아요.
                </p>
                <button
                  className="secondary"
                  disabled={locked}
                  onClick={() => {
                    onChange({
                      ...value,
                      posting: preview,
                      job: postingText(preview),
                    });
                    setPreview(undefined);
                    setNotice(
                      '항목에 적용했어요. 아래에서 빠진 내용과 분류를 수정하세요.',
                    );
                  }}
                >
                  <Check size={18} aria-hidden="true" /> 확인한 내용 적용
                </button>
              </div>
            )}
          </details>
          <div className="posting-fields">
            {(['duties', 'required', 'preferred'] as const).map((key) => (
              <label key={key}>
                {POSTING_LABELS[key]}
                <span className="field-hint">
                  {key === 'duties'
                    ? '입사 후 맡게 될 일'
                    : key === 'required'
                      ? '반드시 필요한 경험·기술·조건'
                      : '있으면 도움이 되는 경험·기술'}
                </span>
                <textarea
                  value={posting[key]}
                  rows={3}
                  disabled={locked}
                  maxLength={key === 'duties' && !value.posting ? 10000 : 2200}
                  placeholder="해당 부분을 그대로 붙여넣으세요. 없으면 비워두세요."
                  onChange={(e) => updatePosting(key, e.target.value)}
                />
              </label>
            ))}
          </div>
          <details>
            <summary>
              팀 소개·추가 조건 <span className="small">선택</span>
            </summary>
            <label>
              기타 참고 내용
              <textarea
                value={posting.extra}
                disabled={locked}
                rows={3}
                maxLength={2200}
                onChange={(e) => updatePosting('extra', e.target.value)}
              />
            </label>
          </details>
        </section>
      </details>
    </div>
  );
}
