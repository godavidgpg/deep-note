'use client';
import { useRef, useState } from 'react';
import { Check, CheckCheck, Plus } from 'lucide-react';
import { isReviewed, verifiedSynthesis, type Note } from '@/lib/notebook';

export function EvidenceReview({
  note,
  busy,
  onReview,
  onFollowUp,
  onRegenerate,
}: {
  note: Note;
  busy: boolean;
  onReview: () => void;
  onFollowUp: (question: string, answer: string) => boolean;
  onRegenerate?: () => void;
}) {
  const synthesis = verifiedSynthesis(note.synthesis, note.answers);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [adding, setAdding] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const startAnswer = (next: string) => {
    if (!answer.trim()) setQuestion(next);
    setAdding(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      formRef.current
        ?.querySelector<HTMLTextAreaElement>('[name="detail-answer"]')
        ?.focus({ preventScroll: true });
    });
  };
  const reviewed = isReviewed(note);
  const remaining = 60000 - note.answers.join('').length;
  return (
    <section className="evidence-review">
      {synthesis && (
        <section
          className="detail-recommendations"
          aria-labelledby="detail-heading"
        >
          <h2 id="detail-heading">문항별로 더 보태면 좋은 디테일</h2>
          <p className="small">
            짧아진 요약에 다 담기지 않은 장면을 더 남겨보세요. 전체 답변을
            바탕으로 AI가 추천해요. 기억나는 것만 답해도 좋아요.
          </p>
          {synthesis.detailSuggestions ? (
            note.answers.map((_, index) => {
              const detail = synthesis.detailSuggestions?.find(
                (d) => d.answerIndex === index,
              );
              return (
                <article className="detail-recommendation" key={index}>
                  <span className="eyebrow">
                    문항 {String(index + 1).padStart(2, '0')} ·{' '}
                    {note.questions[index]?.lens}
                  </span>
                  <h3>{note.questions[index]?.text}</h3>
                  {detail ? (
                    <>
                      <blockquote>{detail.quote}</blockquote>
                      <strong>
                        {detail.status === 'covered'
                          ? '이미 잘 남긴 디테일'
                          : '더 남길 디테일'}{' '}
                        · {detail.label}
                      </strong>
                      <p>{detail.reason}</p>
                      {detail.question && (
                        <p className="detail-question">{detail.question}</p>
                      )}
                      {detail.question &&
                        note.answers.length < 8 &&
                        remaining > 0 && (
                          <button
                            className="secondary"
                            disabled={
                              busy ||
                              (!!answer.trim() && question !== detail.question)
                            }
                            onClick={() => startAnswer(detail.question)}
                          >
                            <Plus size={17} /> 이 질문에 답하기
                          </button>
                        )}
                    </>
                  ) : (
                    <p className="small">
                      이 문항의 추천을 확인하지 못했어요. 빠뜨린 장면이 떠오르면
                      자유롭게 더 남겨도 좋아요.
                    </p>
                  )}
                </article>
              );
            })
          ) : (
            <div className="detail-recommendation">
              <p>
                이전 정리에는 문항별 추천이 없어요. 기존 답변을 바탕으로 새로
                만들어보세요.
              </p>
              {onRegenerate ? (
                <button
                  className="secondary"
                  disabled={busy || !!answer.trim()}
                  onClick={onRegenerate}
                >
                  문항별 보강 추천 만들기
                </button>
              ) : (
                <p className="small">
                  설정에서 AI 사용을 허용하면 추천을 만들 수 있어요.
                </p>
              )}
            </div>
          )}
          {answer.trim() && (
            <p className="small">
              작성 중인 답변을 먼저 저장하면 다른 추천 질문에도 답할 수 있어요.
            </p>
          )}
          {(note.answers.length >= 8 || remaining <= 0) && (
            <p className="small">
              추가 답변 한도에 도달했어요. 아래 ‘내가 말한 원문’에서 해당 문항의
              답변에 덧붙일 수 있어요.
            </p>
          )}
        </section>
      )}
      <div className="section-heading">
        <h2>내 말과 맞는지 확인하기</h2>
        <span className="ai-label">
          {reviewed ? '내가 검토한 기록' : '검토 전'}
        </span>
      </div>
      <p>
        원문 인용과 AI의 해석을 함께 살펴보세요. 인용이 일치해도 해석은 다를 수
        있어요.
      </p>
      <button
        className={reviewed ? 'secondary' : 'primary'}
        disabled={busy || !note.answers.some((a) => a.trim())}
        onClick={onReview}
        aria-pressed={reviewed}
      >
        {reviewed ? <CheckCheck size={18} /> : <Check size={18} />}
        {reviewed ? '검토 완료 · 다시 검토하기' : '원문과 내용을 확인했어요'}
      </button>
      {note.answers.length < 8 && (
        <div className="follow-up">
          {!adding ? (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                startAnswer(
                  synthesis?.nextQuestion ||
                    '이 경험에서 추가로 확인하거나 바로잡고 싶은 내용은 무엇인가요?',
                );
              }}
            >
              <Plus size={17} /> 떠오른 이야기 더 남기기
            </button>
          ) : (
            <form
              ref={formRef}
              onSubmit={(e) => {
                e.preventDefault();
                if (!onFollowUp(question, answer)) return;
                setAnswer('');
                setAdding(false);
              }}
            >
              <label>
                되짚어볼 질문
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  maxLength={500}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                추가로 떠오른 내용
                <textarea
                  name="detail-answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  maxLength={Math.min(12000, Math.max(0, remaining))}
                  rows={4}
                  placeholder="확인하지 못했다면 그대로 남겨도 좋아요."
                  disabled={busy}
                />
              </label>
              <p className="small">
                기존 답변은 유지돼요. 내용을 추가하면 이전 AI 정리와 검토 상태는
                해제돼요. 처음 답변과 합쳐 최대 8개까지 남길 수 있어요.
              </p>
              <div className="demo-actions">
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => setAdding(false)}
                >
                  잠시 접기
                </button>
                <button
                  className="primary"
                  type="submit"
                  disabled={
                    busy ||
                    !answer.trim() ||
                    !question.trim() ||
                    answer.length > remaining
                  }
                >
                  추가 답변 저장
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
