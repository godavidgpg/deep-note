import {
  verifyStar,
  verifyDraft,
  draftMarkdown,
  starMarkdown,
  draftHistory,
  draftIdentity,
  readSavedDraft,
  DRAFT_HISTORY_LIMIT,
  readRefinementWork,
  type RefinementWork,
  type Star,
  type SavedDraft,
  type CareerContext,
} from './career';
export type Kind = 'experience' | 'idea' | 'project' | 'career';
export type Question = { lens: string; text: string; hint?: string };
export type Insight = { label: string; quote: string; answerIndex: number };
export type DetailSuggestion = Insight & {
  reason: string;
  question: string;
  status?: 'expand' | 'covered';
};
export type Synthesis = {
  headline: string;
  insights: Insight[];
  gaps: string[];
  nextQuestion: string;
  detailSuggestions?: DetailSuggestion[];
  star?: Star;
};
export type Note = {
  id: string;
  kind: Kind;
  role: string;
  title: string;
  created: string;
  updated: string;
  questions: Question[];
  answers: string[];
  text: string;
  complete: boolean;
  synthesis?: Synthesis;
  career?: SavedDraft;
  drafts?: SavedDraft[];
  tags: string[];
  reviewedKey?: string;
  application?: CareerContext;
  refinement?: RefinementWork;
};
export const STORAGE_KEY = 'deep-note-notebook-v1';
export function saveCareerDraft(
  note: Note,
  draft: SavedDraft,
): Note | undefined {
  const valid = readSavedDraft(draft);
  if (!valid || valid.sourceKey !== JSON.stringify(note.answers)) return;
  const history = draftHistory(note.drafts, note.career);
  const existing = history.findIndex(
    (d) => draftIdentity(d) === draftIdentity(valid),
  );
  if (existing < 0 && history.length >= DRAFT_HISTORY_LIMIT) return;
  const drafts =
    existing < 0
      ? [...history, valid]
      : history.map((d, i) => (i === existing ? valid : d));
  return {
    ...note,
    career: valid,
    drafts,
    application: valid.context,
    updated: new Date().toISOString(),
  };
}
export const QUESTION_LENSES = {
  action: {
    lens: '직접 한 행동',
    text: '이 부분에서 직접 한 일을 한 장면으로 들려줄래?',
  },
  reason: {
    lens: '결정의 기준',
    text: '그때 어떤 점을 중요하게 생각했어? 기억나지 않으면 그대로 말해줘도 좋아.',
  },
  evidence: {
    lens: '직접 확인한 것',
    text: '여기서 직접 확인할 수 있는 작업물이나 반응이 있어? 모르는 성과는 빼도 괜찮아.',
  },
  ownership: {
    lens: '내가 맡은 부분',
    text: '이 내용에서 네가 직접 맡은 부분은 어디까지야?',
  },
  learning: {
    lens: '다음에 가져갈 판단',
    text: '지금 이 장면을 돌아보면 다음에 유지하거나 바꾸고 싶은 점이 있어?',
  },
};
export function groundedQuestion(
  value: unknown,
  answers: string[],
  questions: string[],
) {
  if (!value || typeof value !== 'object') return;
  const v = value as {
    focus?: string;
    quote?: string;
    answerIndex?: number;
    question?: string;
  };
  if (
    typeof v.focus !== 'string' ||
    !Object.hasOwn(QUESTION_LENSES, v.focus) ||
    typeof v.quote !== 'string' ||
    !v.quote.trim() ||
    v.quote.length > 100 ||
    !Number.isInteger(v.answerIndex) ||
    typeof answers[v.answerIndex!] !== 'string' ||
    !answers[v.answerIndex!].includes(v.quote) ||
    typeof v.question !== 'string' ||
    v.question.trim().length < 8 ||
    v.question.length > 180 ||
    /[\n<>]/.test(v.question) ||
    !v.question.trim().endsWith('?') ||
    (v.question.match(/\?/g)?.length ?? 0) !== 1
  )
    return;
  const selected = QUESTION_LENSES[v.focus as keyof typeof QUESTION_LENSES];
  const question = v.question.trim();
  const normalize = (text: string) => text.replace(/[\s\p{P}]/gu, '');
  if (questions.some((previous) => normalize(previous) === normalize(question)))
    return;
  return {
    question,
    lens: selected.lens,
    hint: `내 답변 ${v.answerIndex! + 1}: “${v.quote}” — 이 부분을 떠올려봐.`,
    anchor: { quote: v.quote, answerIndex: v.answerIndex! },
  };
}
export const topics = [
  {
    kind: 'project' as const,
    title: '프로젝트',
    description: '만든 것 뒤에 숨은 선택과 고민',
  },
  {
    kind: 'experience' as const,
    title: '활동과 경험',
    description: '작은 행동으로 바꿔본 것',
  },
  {
    kind: 'idea' as const,
    title: '기획과 아이디어',
    description: '불편을 발견하고 해결하려던 이유',
  },
  {
    kind: 'career' as const,
    title: '나의 일하는 방식',
    description: '반복되는 선택에서 찾는 내 기준',
  },
];
export const flows: Record<Kind, Question[]> = {
  project: [
    {
      lens: '시작한 장면',
      text: '어떤 프로젝트였어? 시작하게 된 계기부터 편하게 들려줘.',
    },
    {
      lens: '내가 한 일',
      text: '그 과정에서 네가 직접 한 일 하나를 들려줄래?',
    },
    {
      lens: '선택의 이유',
      text: '그 방법을 선택할 때 가장 중요하게 본 건 뭐였어?',
    },
    {
      lens: '확인한 것',
      text: '진행하면서 직접 확인한 반응이나 남은 작업물이 있어?',
    },
    { lens: '남은 생각', text: '이 경험 이후 달라진 생각이 있다면 뭐야?' },
  ],
  experience: [
    {
      lens: '경험의 장면',
      text: '최근 활동이나 일에서 기억에 남는 장면 하나를 들려줘.',
    },
    { lens: '내가 한 일', text: '그 장면에서 네가 직접 한 행동은 뭐였어?' },
    { lens: '선택의 이유', text: '그 행동을 하게 된 당시의 생각이 궁금해.' },
    {
      lens: '확인한 것',
      text: '그 뒤 직접 본 변화가 있어? 없었다면 그대로 말해줘도 좋아.',
    },
    { lens: '남은 생각', text: '지금 다시 돌아보면 어떤 생각이 들어?' },
  ],
  idea: [
    {
      lens: '불편의 장면',
      text: '그 아이디어가 떠오르게 한 불편을 실제 장면으로 들려줘.',
    },
    { lens: '직접 본 것', text: '그 불편에 대해 직접 확인한 건 어디까지야?' },
    {
      lens: '선택의 이유',
      text: '네가 생각한 방법에서 가장 중요하게 지키고 싶은 건 뭐야?',
    },
    {
      lens: '아직 모르는 것',
      text: '작게 확인해보고 싶은 가정이 하나 있다면 뭐야?',
    },
    { lens: '다음 행동', text: '지금 가능한 작은 첫 행동은 뭐라고 생각해?' },
  ],
  career: [
    {
      lens: '경험의 장면',
      text: '최근에 유독 신경 써서 했던 일 하나를 들려줘.',
    },
    { lens: '내가 한 일', text: '그 일에서 네가 직접 챙긴 부분은 뭐였어?' },
    { lens: '나의 기준', text: '그 부분을 중요하게 여긴 이유가 뭐였어?' },
    { lens: '확인한 것', text: '그 방식을 쓰면서 직접 확인한 점이 있어?' },
    { lens: '다음 선택', text: '다음에도 유지하고 싶은 방식이 있다면 뭐야?' },
  ],
};
export function newNote(kind: Kind, role: string): Note {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    kind,
    role,
    title: '',
    created: now,
    updated: now,
    questions: [flows[kind][0]],
    answers: [],
    text: '',
    complete: false,
    tags: [],
  };
}
export function isNote(value: unknown): value is Note {
  if (!value || typeof value !== 'object') return false;
  const n = value as Note;
  return (
    typeof n.id === 'string' &&
    Object.hasOwn(flows, n.kind) &&
    typeof n.role === 'string' &&
    typeof n.title === 'string' &&
    typeof n.created === 'string' &&
    typeof n.updated === 'string' &&
    typeof n.text === 'string' &&
    typeof n.complete === 'boolean' &&
    (n.refinement === undefined || !!readRefinementWork(n.refinement)) &&
    (n.drafts === undefined ||
      (Array.isArray(n.drafts) &&
        n.drafts.length <= DRAFT_HISTORY_LIMIT &&
        n.drafts.every((d) => !!readSavedDraft(d)))) &&
    Array.isArray(n.answers) &&
    n.answers.length <= 8 &&
    n.answers.every((a) => typeof a === 'string') &&
    Array.isArray(n.questions) &&
    n.questions.length <= 8 &&
    n.questions.every(
      (q) => q && typeof q.text === 'string' && typeof q.lens === 'string',
    ) &&
    Array.isArray(n.tags) &&
    n.tags.every((t) => typeof t === 'string')
  );
}
export function readNotes(raw: string | null): Note[] {
  if (!raw) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isNote))
    throw Error('invalid notebook');
  return data;
}
export function noteTitle(n: Note) {
  return (
    n.title.trim() ||
    n.answers[0]?.slice(0, 38) ||
    n.text.trim().slice(0, 38) ||
    '아직 이름 없는 경험'
  );
}
export type NoteFilter = 'all' | 'draft' | 'complete';
export function reviewKey(n: Note): string {
  return JSON.stringify({
    answers: n.answers,
    synthesis: verifiedSynthesis(n.synthesis, n.answers) ?? null,
  });
}
export function isReviewed(n: Note): boolean {
  return !!n.reviewedKey && n.reviewedKey === reviewKey(n);
}
export function addFollowUp(n: Note, question: string, answer: string): Note {
  if (
    !n.complete ||
    n.text.trim() ||
    !question.trim() ||
    !answer.trim() ||
    n.answers.length >= 8 ||
    question.length > 500 ||
    answer.length > 12000 ||
    n.answers.join('').length + answer.trim().length > 60000
  )
    return n;
  return {
    ...n,
    questions: [
      ...n.questions.slice(0, n.answers.length),
      { lens: '추가로 확인한 이야기', text: question.trim() },
    ],
    answers: [...n.answers, answer.trim()],
    drafts: draftHistory(n.drafts, n.career),
    application: n.application
      ? { ...n.application, angle: undefined }
      : undefined,
    synthesis: undefined,
    career: undefined,
    reviewedKey: undefined,
    updated: new Date().toISOString(),
  };
}
export function applyRefinement(
  note: Note,
  work: RefinementWork,
): Note | undefined {
  const valid = readRefinementWork(work);
  if (
    !valid ||
    !note.complete ||
    note.text.trim() ||
    valid.sourceKey !== JSON.stringify(note.answers) ||
    valid.plan.fit === 'mismatch'
  )
    return;
  const additions = valid.answers.flatMap((answer, i) =>
    answer.trim()
      ? [{ question: valid.plan.questions[i], answer: answer.trim() }]
      : [],
  );
  if (
    note.answers.length + additions.length > 8 ||
    note.answers.join('').length +
      additions.reduce((s, a) => s + a.answer.length, 0) >
      60000
  )
    return;
  let next = note;
  for (const item of additions) {
    const changed = addFollowUp(next, item.question, item.answer);
    if (changed === next) return;
    next = changed;
  }
  return {
    ...next,
    refinement: undefined,
    application: { ...valid.context, angle: valid.plan.angle },
    updated: new Date().toISOString(),
  };
}
export function findNotes(
  notes: Note[],
  query = '',
  filter: NoteFilter = 'all',
) {
  const terms = query
    .normalize('NFKC')
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return notes
    .filter((n) => {
      if (filter === 'draft' && n.complete) return false;
      if (filter === 'complete' && !n.complete) return false;
      const text = [
        noteTitle(n),
        n.role,
        topics.find((t) => t.kind === n.kind)?.title,
        ...n.tags,
        ...n.answers,
        n.text,
      ]
        .join(' ')
        .normalize('NFKC')
        .toLocaleLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => b.updated.localeCompare(a.updated));
}
export function editAnswer(n: Note, index: number, text: string): Note {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= n.answers.length ||
    !text.trim()
  )
    return n;
  return {
    ...n,
    answers: n.answers.map((a, i) => (i === index ? text : a)),
    drafts: draftHistory(n.drafts, n.career),
    application: n.application
      ? { ...n.application, angle: undefined }
      : undefined,
    synthesis: undefined,
    career: undefined,
    reviewedKey: undefined,
    updated: new Date().toISOString(),
  };
}
export function verifiedSynthesis(
  value: unknown,
  answers: string[],
): Synthesis | undefined {
  if (!value || typeof value !== 'object') return;
  const s = value as Synthesis;
  if (
    typeof s.headline !== 'string' ||
    !Array.isArray(s.insights) ||
    !Array.isArray(s.gaps) ||
    typeof s.nextQuestion !== 'string'
  )
    return;
  const insights = s.insights
    .filter(
      (i) =>
        i &&
        typeof i.label === 'string' &&
        typeof i.quote === 'string' &&
        i.quote.trim().length > 0 &&
        Number.isInteger(i.answerIndex) &&
        i.answerIndex >= 0 &&
        typeof answers[i.answerIndex] === 'string' &&
        answers[i.answerIndex].includes(i.quote),
    )
    .slice(0, 4)
    .map((i) => ({ ...i, label: i.label.slice(0, 60) }));
  if (!insights.length) return;
  return {
    headline: s.headline.slice(0, 140),
    insights,
    gaps: s.gaps
      .filter((g) => typeof g === 'string')
      .slice(0, 3)
      .map((g) => g.slice(0, 180)),
    nextQuestion: s.nextQuestion.slice(0, 200),
    detailSuggestions: Array.isArray(s.detailSuggestions)
      ? s.detailSuggestions
          .filter(
            (d) =>
              d &&
              typeof d.label === 'string' &&
              d.label.trim() &&
              d.label.length <= 60 &&
              typeof d.reason === 'string' &&
              d.reason.trim() &&
              d.reason.length <= 240 &&
              typeof d.question === 'string' &&
              (d.status === 'covered'
                ? d.question === ''
                : d.question.trim().endsWith('?')) &&
              d.question.length <= 180 &&
              typeof d.quote === 'string' &&
              d.quote.trim() &&
              d.quote.length <= 500 &&
              Number.isInteger(d.answerIndex) &&
              d.answerIndex >= 0 &&
              answers[d.answerIndex]?.includes(d.quote),
          )
          .filter(
            (d, i, all) =>
              all.findIndex(
                (other) =>
                  other.answerIndex === d.answerIndex ||
                  (d.question.trim() !== '' &&
                    other.question.trim() === d.question.trim()),
              ) === i,
          )
          .slice(0, 8)
          .map(({ label, reason, question, quote, answerIndex, status }) => ({
            label,
            reason,
            question,
            quote,
            answerIndex,
            ...(status === 'covered' || status === 'expand' ? { status } : {}),
          }))
      : undefined,
    star: verifyStar(s.star, answers),
  };
}
export function toMarkdown(n: Note): string {
  const details = verifiedSynthesis(n.synthesis, n.answers)?.detailSuggestions;
  const original =
    recordMarkdown(n) +
    (details?.length
      ? `\n## 문항별로 더 보태면 좋은 디테일\n\n${details.map((d) => `### 문항 ${d.answerIndex + 1}. ${n.questions[d.answerIndex]?.text || ''}\n\n더 남길 디테일: ${d.label}\n\n> ${d.quote.replace(/\n/g, '\n> ')}\n\n${d.reason}\n\n추가 질문: ${d.question}`).join('\n\n')}\n`
      : '') +
    `\n검토 상태: ${isReviewed(n) ? '본인이 원문과 내용을 확인함' : '검토 전'}\n`;
  if (!n.text.trim()) return original;
  const q = n.questions[n.answers.length];
  return `${original}\n## 작성 중인 답변 — 아직 제출하지 않음\n\n질문: ${q?.text || '자유 기록'}\n\n${n.text}\n`;
}
function recordMarkdown(n: Note): string {
  const s = verifiedSynthesis(n.synthesis, n.answers);
  const draft =
    n.career?.sourceKey === JSON.stringify(n.answers)
      ? verifyDraft(n.career, n.answers)
      : undefined;
  return `---\ntype: ${n.kind}\ncreated: ${n.created}\nstatus: ${n.complete ? 'review' : 'inbox'}\ntags: ${JSON.stringify(['경험정리', ...n.tags])}\n---\n\n# ${noteTitle(n)}\n\n관심 직무: ${n.role || '탐색 중'}\n\n${s ? `## AI 정리 초안 — 본인 확인 필요\n\n${s.headline}\n\n${s.insights.map((i) => `### ${i.label}\n\n> ${i.quote.replace(/\n/g, '\n> ')}\n\n근거: 답변 ${i.answerIndex + 1}`).join('\n\n')}\n\n## 더 확인할 부분\n\n${s.gaps.map((g) => `- [ ] ${g}`).join('\n')}\n\n다음에 되짚을 질문: ${s.nextQuestion}\n\n` : ''}${draft ? draftMarkdown(draft) + '\n\n' : s?.star ? starMarkdown(s.star) + '\n\n' : ''}## 내가 말한 원문\n\n${n.answers.map((a, i) => `### ${i + 1}. ${n.questions[i]?.lens || '경험'}\n\n질문: ${n.questions[i]?.text || ''}\n\n${a}`).join('\n\n')}\n\n> 원문은 본인 답변입니다. AI의 해석은 사실이나 역량 평가로 확정하지 않았습니다.\n`;
}
