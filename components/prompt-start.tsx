'use client';
import { ArrowRight, BookOpen } from 'lucide-react';

export function PromptStart({
  question,
  onChange,
  onStart,
  onDemo,
  experienceCount,
}: {
  question: string;
  onChange: (value: string) => void;
  onStart: () => void;
  onDemo: () => void;
  experienceCount: number;
}) {
  return (
    <section className="prompt-start">
      <div className="workspace-intro">
        <span className="eyebrow">첫 인턴·신입 지원을 준비하는 나에게</span>
        <span className="experience-count">
          {experienceCount
            ? `꺼내 쓸 경험 ${experienceCount}개`
            : '작은 경험 하나부터'}
        </span>
      </div>
      <h1>
        이 문항에 쓸 경험,
        <br />
        나만의 관점으로.
      </h1>
      <p>
        알바·동아리·프로젝트에서 직접 한 일을 꺼내요. 문항에 맞는 경험과
        강조점을 고르고, 다음 지원에도 다시 쓰세요.
      </p>
      <ol className="workspace-steps" aria-label="지원 준비 흐름">
        <li>
          <b>01</b> 문항 고르기
        </li>
        <li>
          <b>02</b> 경험·관점 찾기
        </li>
        <li>
          <b>03</b> 초안 보관하기
        </li>
      </ol>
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
        {!question.trim() && (
          <div className="question-examples" aria-label="시작할 문항 예시">
            {[
              [
                '문제 해결',
                '문제를 발견하고 개선을 시도한 경험을 설명해주세요.',
              ],
              [
                '협업',
                '다른 사람들과 의견이나 일정을 조율해 함께 일한 경험을 설명해주세요.',
              ],
              [
                '주도적인 행동',
                '맡은 일에서 직접 판단하고 행동으로 옮긴 경험을 설명해주세요.',
              ],
            ].map(([label, value]) => (
              <button key={label} type="button" onClick={() => onChange(value)}>
                {label} 문항으로 시작
              </button>
            ))}
          </div>
        )}
        <button className="primary" disabled={!question.trim()}>
          이 문항으로 경험 준비하기 <ArrowRight size={18} />
        </button>
      </form>
      <div className="prompt-start-footer">
        <span>설치·로그인 없이 시작 · 이 브라우저에 저장</span>
      </div>
      <button className="demo-entry" onClick={onDemo}>
        <BookOpen size={22} aria-hidden="true" />
        <span>
          <strong>카페 알바 경험도 자소서 소재가 될까요?</strong>
          <small>입력 없이 체험 · 문항별 경험 추천과 관점 비교</small>
        </span>
        <ArrowRight size={20} aria-hidden="true" />
      </button>
    </section>
  );
}
