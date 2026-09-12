'use client';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Quote,
  Search,
  Sparkles,
} from 'lucide-react';

const original =
  '일정이 2주밖에 없어서 알림 기능을 뺐어. 대신 신청을 끝까지 할 수 있게 만드는 데 집중했어. 아직 배포 전이야.';
const reply =
  '화면을 만들기 전에 친구 3명에게 신청 과정을 설명해봤어. 알림보다 신청 버튼이 어디 있는지 먼저 물어보더라고. 그래서 신청 흐름부터 고쳤어.';

export function ExperienceDemo({ onStart }: { onStart: () => void }) {
  const [step, setStep] = useState(0);
  const [evidence, setEvidence] = useState(false);
  return (
    <div className="experience-demo">
      <p className="demo-note">
        준비된 설명용 예시입니다. 실시간 AI 결과가 아니며 내 노트에 저장되지
        않아요.
      </p>
      <ol className="experience-steps" aria-label="체험 단계">
        {['장면 꺼내기', '판단 찾기', '근거로 설명하기'].map((label, i) => (
          <li key={label} aria-current={step === i ? 'step' : undefined}>
            <span>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 0 ? (
        <section className="demo-scene">
          <span className="eyebrow">
            <BookOpen size={16} /> 처음 떠오른 기억
          </span>
          <h3>“그냥 기능 몇 개 뺀 건데요.”</h3>
          <blockquote>{original}</blockquote>
          <p>
            큰 성과가 없어도, 무엇을 남기고 무엇을 포기했는지에 나의 판단이 담겨
            있어요.
          </p>
        </section>
      ) : step === 1 ? (
        <section className="demo-scene">
          <span className="eyebrow">
            <Sparkles size={16} /> 답변의 구체적인 선택에서 질문
          </span>
          <h3>“알림을 빼도 핵심 문제는 해결된다고 본 근거가 뭐였어?”</h3>
          <blockquote>{reply}</blockquote>
          <p>
            ‘문제 해결 능력이 뛰어나다’는 평가보다, 당시 직접 보고 결정한 것을
            찾습니다.
          </p>
        </section>
      ) : (
        <section className="demo-scene">
          <span className="eyebrow">
            <Check size={16} /> 원문이 연결된 경험 카드
          </span>
          <h3>제한된 일정에서 신청 흐름을 우선한 선택</h3>
          <div className="demo-facts">
            <p>
              <strong>내 행동</strong> 신청 과정을 설명해보고 질문이 나온 부분을
              수정
            </p>
            <p>
              <strong>선택의 기준</strong> 알림보다 신청을 끝낼 수 있는 흐름을
              우선
            </p>
            <p className="demo-gap">
              <strong>아직 모르는 것</strong> 실제 사용성 개선 효과 · 배포 후
              확인 필요
            </p>
          </div>
          <button
            className="secondary"
            aria-expanded={evidence}
            onClick={() => setEvidence((v) => !v)}
          >
            <Search size={17} />{' '}
            {evidence ? '원문 근거 접기' : '이 해석의 원문 근거 보기'}
          </button>
          {evidence && (
            <blockquote className="demo-evidence">
              <Quote size={18} />
              {reply}
              <small>예시 답변 2 · 직접 확인한 반응</small>
            </blockquote>
          )}
          <div className="demo-application">
            <span>면접에서 설명한다면 · 예시</span>
            <p>
              “2주 안에 구현하기 위해 알림은 미루고 신청 흐름에 집중했습니다.
              친구 3명에게 과정을 설명하며 나온 질문을 참고했습니다. 아직 배포
              전이라 개선 효과는 확인하지 못했습니다.”
            </p>
          </div>
        </section>
      )}
      <div className="demo-actions">
        {step > 0 && (
          <button className="secondary" onClick={() => setStep((v) => v - 1)}>
            <ArrowLeft size={17} /> 이전
          </button>
        )}
        {step < 2 ? (
          <button className="primary" onClick={() => setStep((v) => v + 1)}>
            {step === 0 ? '어떤 질문이 이어질까요?' : '어떤 기록이 될까요?'}
            <ArrowRight size={18} />
          </button>
        ) : (
          <button className="primary" onClick={onStart}>
            내 경험으로 시작하기
            <ArrowRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
