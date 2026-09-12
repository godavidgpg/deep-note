'use client';
import { ArrowRight, BookOpen } from 'lucide-react';

export function PromptStart({
  question,
  onChange,
  onStart,
  onDemo,
}: {
  question: string;
  onChange: (value: string) => void;
  onStart: () => void;
  onDemo: () => void;
}) {
  return (
    <section className="prompt-start">
      <span className="eyebrow">나의 경험 → 지원 근거</span>
      <h1>
        이 질문에 쓸<br />내 경험을 찾아볼까요?
      </h1>
      <p>작은 경험도 괜찮아요. 직접 한 일과 확인한 사실부터 꺼내요.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (question.trim()) onStart();
        }}
      >
        <label htmlFor="start-question">
          준비할 자소서 문항 또는 면접 질문
        </label>
        <textarea
          id="start-question"
          value={question}
          maxLength={2000}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          placeholder="예: 제한된 시간 안에 문제를 해결한 경험을 들려주세요."
        />
        <button className="primary" disabled={!question.trim()}>
          이 문항으로 경험 준비하기 <ArrowRight size={18} />
        </button>
      </form>
      <div className="prompt-start-footer">
        <span>로그인 없이 시작 · 이 브라우저에 저장</span>
        <button className="text-button" onClick={onDemo}>
          <BookOpen size={16} /> 예시 체험
        </button>
      </div>
    </section>
  );
}
