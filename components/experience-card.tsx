'use client';
import { useState } from 'react';
import { type Star } from '@/lib/career';
import { verifiedSynthesis, type Note, type Synthesis } from '@/lib/notebook';

const labels = {
  situation: '경험의 배경',
  task: '내가 맡은 일',
  action: '내 행동과 선택 이유',
  result: '직접 확인한 결과',
  learning: '다음에 가져갈 판단',
};

export function ExperienceCard({
  note,
  onChange,
}: {
  note: Note;
  onChange: (value: Synthesis) => void;
}) {
  const synthesis = verifiedSynthesis(note.synthesis, note.answers);
  const [editing, setEditing] = useState<keyof Star>();
  if (!synthesis) return null;
  return (
    <section className="experience-card">
      <div className="section-heading">
        <span className="eyebrow">MY EXPERIENCE</span>
        <span className="ai-label">정리 초안 · 원문과 확인</span>
      </div>
      <h2>{synthesis.headline}</h2>
      <p className="small">
        인용은 내 답변에서 가져왔어요. 해석이 다르면 직접 고쳐주세요.
      </p>
      {synthesis.star ? (
        <div className="claim-list">
          {(
            [
              'action',
              'result',
              'situation',
              'task',
              'learning',
            ] as (keyof Star)[]
          ).map((key) => {
            const block = synthesis.star![key];
            return (
              <article
                className={`claim ${key === 'action' ? 'claim-main' : ''}`}
                key={key}
              >
                <div className="section-heading">
                  <h3>{labels[key]}</h3>
                  <span className="claim-status">
                    {block.evidence.length ? '원문 연결됨' : '미확인'}
                  </span>
                </div>
                {block.evidence.length ? (
                  <>
                    {editing === key ? (
                      <label>
                        내 말에 맞게 수정
                        <textarea
                          value={block.text}
                          maxLength={1200}
                          rows={4}
                          onChange={(event) =>
                            onChange({
                              ...synthesis,
                              star: {
                                ...synthesis.star!,
                                [key]: { ...block, text: event.target.value },
                              },
                            })
                          }
                        />
                      </label>
                    ) : (
                      <p>{block.text}</p>
                    )}
                    <div className="claim-source">
                      <details>
                        <summary>근거 {block.evidence.length}개 확인</summary>
                        {block.evidence.map((ref, i) => (
                          <blockquote key={i}>
                            {ref.quote}
                            <small>내 답변 {ref.answerIndex + 1}</small>
                          </blockquote>
                        ))}
                      </details>
                      <button
                        className="text-button"
                        onClick={() =>
                          setEditing(editing === key ? undefined : key)
                        }
                      >
                        {editing === key ? '수정 마치기' : '해석 수정'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="small">
                    이번 정리에서 연결된 근거가 없어요. 이미 말했다면 원문을
                    확인하고 다시 정리해보세요. 아직 모르는 결과는 그대로 두어도
                    괜찮아요.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="claim-list">
          {synthesis.insights.map((item, i) => (
            <article className="claim" key={i}>
              <h3>{item.label}</h3>
              <blockquote>{item.quote}</blockquote>
              <small>내 답변 {item.answerIndex + 1}</small>
            </article>
          ))}
        </div>
      )}
      <details className="card-next">
        <summary>아직 확인할 점 · {synthesis.gaps.length}개</summary>
        {synthesis.gaps.map((gap, i) => (
          <p key={i}>{gap}</p>
        ))}
        <p>확인하지 못한 성과를 채우기 위해 숫자를 만들 필요는 없어요.</p>
      </details>
      <details className="card-next">
        <summary>내 말로 설명해보기</summary>
        <p>카드를 잠시 보지 않고, 내가 한 행동과 그 이유를 말해보세요.</p>
        <strong>{synthesis.nextQuestion}</strong>
        <p className="small">
          답하기 어려운 부분은 아래에서 추가로 남길 수 있어요.
        </p>
      </details>
    </section>
  );
}
