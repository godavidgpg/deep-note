'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Quote } from 'lucide-react';

const cafe =
  '카페에서 손님이 음료가 얼마나 단지 자주 물어봤어. 내가 메뉴별 단맛 안내 카드를 만들어 사장님께 보여드렸고, 허락을 받아 계산대에 뒀어. 매출이나 질문 횟수 변화는 재보지 않았어.';
const club =
  '동아리 행사 준비에서 두 팀의 리허설 시간이 겹쳤어. 각 팀이 가능한 시간을 따로 받아 빈 시간을 표로 정리하고, 두 팀이 동의한 순서로 바꿨어. 그 순서로 리허설을 진행했어.';
const scenarios = [
  {
    label: '고객 문제 해결',
    question: '고객의 불편을 발견하고 개선을 시도한 경험을 설명해주세요.',
    best: '카페 · 단맛 안내 카드',
    reason:
      '고객이 반복해서 묻는 내용을 관찰하고, 정보를 제공하는 방법을 직접 바꾼 행동이 있어요.',
    quote:
      '내가 메뉴별 단맛 안내 카드를 만들어 사장님께 보여드렸고, 허락을 받아 계산대에 뒀어.',
    angle: '고객이 선택할 때 필요한 정보를 발견하고, 안내 방식으로 바꾼 과정',
    gap: '카드가 실제로 불편을 줄였는지는 미측정이에요. 매출 증가나 문의 감소를 성과로 쓰지 않아요.',
    other: '동아리 · 리허설 조율',
    otherReason:
      '일정 조율의 근거는 있지만, 고객의 불편을 관찰한 내용은 없어요.',
    essay:
      '카페에서 고객이 음료의 단맛을 반복해서 묻는 것을 보고, 선택에 필요한 정보를 미리 안내하고자 했습니다. 메뉴별 단맛 안내 카드를 직접 만들어 사장님께 보여드리고, 허락을 받아 계산대에 배치했습니다. 도입 이후 문의 횟수나 매출 변화는 측정하지 못했습니다.',
  },
  {
    label: '주도적인 행동',
    question: '문제를 발견하고 직접 행동으로 옮긴 경험을 설명해주세요.',
    best: '카페 · 단맛 안내 카드',
    reason:
      '직접 카드를 만들고 승인받아 배치한 과정이 남아 있어요. 같은 경험에서 행동을 실행한 과정에 초점을 맞출 수 있어요.',
    quote:
      '내가 메뉴별 단맛 안내 카드를 만들어 사장님께 보여드렸고, 허락을 받아 계산대에 뒀어.',
    angle: '반복되는 질문을 그냥 넘기지 않고, 작은 개선안을 만들어 실행한 행동',
    gap: '누가 먼저 제안했는지, 시킨 일인지까지는 기록에 없어요. “아무도 시키지 않았지만”은 확인 후 써요.',
    other: '동아리 · 리허설 조율',
    otherReason:
      '가능한 시간을 모아 대안을 만든 행동도 있어요. 먼저 맡게 된 경위를 추가하면 비교하기 좋아요.',
    essay:
      '고객이 반복해서 묻는 내용을 안내 카드로 바꿔 실행한 경험이 있습니다. 카페에서 음료의 단맛에 대한 질문이 자주 나와, 메뉴별 단맛 안내 카드를 직접 만들었습니다. 사장님께 보여드린 뒤 허락을 받아 계산대에 두었습니다. [확인 필요: 개선안을 처음 제안한 경위와 도입 후 변화]',
  },
  {
    label: '협업과 조율',
    question:
      '의견이나 일정이 다른 사람들과 조율해 함께 일한 경험을 설명해주세요.',
    best: '동아리 · 리허설 조율',
    reason:
      '두 팀의 조건을 따로 확인하고 동의한 순서를 만든 과정이 문항에 직접 연결돼요.',
    quote:
      '각 팀이 가능한 시간을 따로 받아 빈 시간을 표로 정리하고, 두 팀이 동의한 순서로 바꿨어.',
    angle: '각 팀의 조건을 확인하고, 함께 수용할 수 있는 일정으로 조율한 과정',
    gap: '대안이 여러 개였는지, 어떤 기준으로 최종 순서를 정했는지 보충하면 판단이 더 잘 드러나요.',
    other: '카페 · 단맛 안내 카드',
    otherReason:
      '사장님의 허락을 받은 사실은 있지만, 서로 다른 조건을 조율한 과정은 기록에 없어요.',
    essay:
      '동아리 행사를 준비하며 겹친 리허설 일정을 두 팀과 조율했습니다. 각 팀이 가능한 시간을 따로 받아 빈 시간을 표로 정리한 뒤, 두 팀이 동의한 순서로 변경했습니다. 실제 리허설도 합의한 순서로 진행했습니다. [확인 필요: 최종 순서를 선택한 기준]',
  },
];

export function ExperienceDemo({ onStart }: { onStart: () => void }) {
  const [step, setStep] = useState(0);
  const [scenario, setScenario] = useState(0);
  const scene = useRef<HTMLElement | null>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) {
      scene.current?.focus({ preventScroll: true });
      scene.current?.scrollIntoView({ block: 'start' });
      previousStep.current = step;
    }
  }, [step]);
  const s = scenarios[scenario];
  return (
    <div className="experience-demo">
      <p className="demo-note">
        가상의 경험으로 만든 설명용 예시예요. 실시간 AI 분석·내 노트 저장·AI
        한도 사용 없이 체험해요.
      </p>
      <ol className="experience-steps" aria-label="체험 단계">
        {['경험 살펴보기', '문항과 연결', '초안으로 이어쓰기'].map(
          (label, i) => (
            <li key={label} aria-current={step === i ? 'step' : undefined}>
              <span>{i + 1}</span>
              {label}
            </li>
          ),
        )}
      </ol>
      {step === 0 ? (
        <section
          className="demo-scene"
          ref={scene}
          tabIndex={-1}
          aria-label="체험용 경험 원문"
        >
          <h3>대단한 경력 대신, 직접 한 일이 남아 있어요.</h3>
          <div className="demo-records">
            <article>
              <strong>경험 1 · 카페 알바</strong>
              <blockquote>{cafe}</blockquote>
            </article>
            <article>
              <strong>경험 2 · 동아리 행사</strong>
              <blockquote>{club}</blockquote>
            </article>
          </div>
          <p>어떤 문항을 준비하느냐에 따라 추천할 경험과 강조점이 달라져요.</p>
        </section>
      ) : (
        <section
          className="demo-scene"
          ref={scene}
          tabIndex={-1}
          aria-label={step === 1 ? '문항별 경험 추천' : '관점별 초안 예시'}
        >
          <fieldset className="demo-question-picker">
            <legend>준비할 문항을 골라보세요</legend>
            <div>
              {scenarios.map((item, i) => (
                <button
                  key={item.label}
                  type="button"
                  aria-pressed={scenario === i}
                  onClick={() => setScenario(i)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="demo-question">{s.question}</p>
          <div aria-live="polite" aria-atomic="true">
            <span className="eyebrow">이 문항에 먼저 꺼낼 경험 · 예시</span>
            <h3>{s.best}</h3>
            {step === 1 ? (
              <>
                <p>{s.reason}</p>
                <blockquote className="demo-evidence">
                  <Quote size={18} aria-hidden="true" /> {s.quote}
                  <small>위 경험 기록의 원문 근거</small>
                </blockquote>
                <div className="match-angle">
                  <strong>강조할 관점</strong>
                  <p>{s.angle}</p>
                </div>
                <details className="demo-alternative">
                  <summary>다른 경험도 쓸 수 있을까요?</summary>
                  <strong>{s.other}</strong>
                  <p>{s.otherReason}</p>
                </details>
              </>
            ) : (
              <>
                <p className="match-angle">
                  <strong>선택한 관점</strong>
                  <br />
                  {s.angle}
                </p>
                <div className="demo-application">
                  <span>이 관점으로 쓴 자소서 · 준비된 예시</span>
                  <p>{s.essay}</p>
                </div>
                <div className="gaps">
                  <h4>쓰고 싶은 말과 확인된 사실 구분하기</h4>
                  <p>{s.gap}</p>
                </div>
                <p className="small">
                  문항을 바꿔 첫 문장과 강조점이 어떻게 달라지는지 비교해보세요.
                  실제 기능에서는 추천 관점을 직접 수정하고 초안에 반영할 수
                  있어요.
                </p>
              </>
            )}
          </div>
        </section>
      )}
      <div className="demo-actions">
        {step > 0 && (
          <button className="secondary" onClick={() => setStep(step - 1)}>
            <ArrowLeft size={17} /> 이전
          </button>
        )}
        {step < 2 ? (
          <button className="primary" onClick={() => setStep(step + 1)}>
            {step === 0
              ? '문항에 맞는 경험 찾아보기'
              : '이 관점으로 쓴 초안 보기'}
            <ArrowRight size={18} />
          </button>
        ) : (
          <button className="primary" onClick={onStart}>
            내 경험 기록하기
            <ArrowRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
