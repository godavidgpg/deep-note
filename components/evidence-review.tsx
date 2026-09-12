'use client';
import { useState } from 'react';
import { Check, CheckCheck, Plus, Quote } from 'lucide-react';
import { STAR_KEYS, STAR_LABELS } from '@/lib/career';
import { isReviewed, verifiedSynthesis, type Note } from '@/lib/notebook';

export function EvidenceReview({
  note,
  busy,
  onReview,
  onFollowUp,
  onShowOriginal,
}: {
  note: Note;
  busy: boolean;
  onReview: () => void;
  onFollowUp: (question: string, answer: string) => void;
  onShowOriginal: (index: number) => void;
}) {
  const synthesis = verifiedSynthesis(note.synthesis, note.answers);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [adding, setAdding] = useState(false);
  const reviewed = isReviewed(note);
  const remaining = 60000 - note.answers.join('').length;
  return (
    <section className="evidence-review">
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
      {synthesis?.star && (
        <div className="evidence-map">
          {STAR_KEYS.map((key) => {
            const block = synthesis.star![key];
            const hasEvidence = block.evidence.length > 0;
            return (
              <div key={key} className={hasEvidence ? 'has-evidence' : ''}>
                <strong>{STAR_LABELS[key]}</strong>
                {hasEvidence ? (
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      onShowOriginal(block.evidence[0].answerIndex)
                    }
                  >
                    <Quote size={15} /> 원문 {block.evidence[0].answerIndex + 1}{' '}
                    확인
                  </button>
                ) : (
                  <span>근거를 더 남겨보세요</span>
                )}
              </div>
            );
          })}
        </div>
      )}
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
                setQuestion(
                  synthesis?.nextQuestion ||
                    '이 경험에서 추가로 확인하거나 바로잡고 싶은 내용은 무엇인가요?',
                );
                setAdding(true);
              }}
            >
              <Plus size={17} /> 떠오른 이야기 더 남기기
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onFollowUp(question, answer);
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
                  취소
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
