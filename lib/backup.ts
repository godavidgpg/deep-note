import { readNotes, verifiedSynthesis, type Note } from './notebook';
import { readContext, verifyDraft, type CareerContext } from './career';

export const BACKUP_LIMIT = 4 * 1024 * 1024;
export function createBackup(notes: Note[], context: CareerContext) {
  return JSON.stringify(
    { format: 'deep-note', version: 1, notes, context },
    null,
    2,
  );
}
export function parseBackup(raw: string) {
  if (new TextEncoder().encode(raw).length > BACKUP_LIMIT)
    throw Error('4MB 이하의 백업 파일을 선택해주세요.');
  const data = JSON.parse(raw);
  if (!data || data.format !== 'deep-note' || data.version !== 1)
    throw Error('Deep Note 백업 파일이 아니에요.');
  const notes = readNotes(JSON.stringify(data.notes));
  if (
    notes.length > 500 ||
    new Set(notes.map((n) => n.id)).size !== notes.length ||
    notes.some(
      (n) =>
        n.id.length > 100 ||
        n.title.length > 120 ||
        n.role.length > 100 ||
        !Number.isFinite(Date.parse(n.created)) ||
        !Number.isFinite(Date.parse(n.updated)) ||
        n.text.length > 12000 ||
        n.answers.some((a) => a.length > 12000) ||
        n.answers.join('').length > 60000 ||
        n.questions.length < n.answers.length ||
        n.tags.length > 12 ||
        n.tags.some((t) => t.length > 30) ||
        n.questions.some((q) => q.text.length > 500 || q.lens.length > 100),
    )
  )
    throw Error('백업 기록의 형식이나 크기를 확인해주세요.');
  return {
    notes: notes.map((n) => {
      const draft = verifyDraft(n.career, n.answers);
      const context = n.career?.context
        ? readContext(JSON.stringify(n.career.context))
        : undefined;
      return {
        ...n,
        synthesis: verifiedSynthesis(n.synthesis, n.answers),
        career:
          draft &&
          context &&
          n.career?.sourceKey === JSON.stringify(n.answers) &&
          Number.isFinite(Date.parse(n.career.created))
            ? {
                ...draft,
                context,
                sourceKey: n.career.sourceKey,
                created: n.career.created,
              }
            : undefined,
        application: n.application
          ? readContext(JSON.stringify(n.application))
          : undefined,
      };
    }),
    context: readContext(JSON.stringify(data.context)),
  };
}
// Never overwrite a divergent local record, even when it has the same ID.
export function mergeBackup(current: Note[], incoming: Note[]) {
  const next = [...current];
  for (const note of incoming) {
    const existing = next.find((n) => n.id === note.id);
    if (existing && JSON.stringify(existing) === JSON.stringify(note)) continue;
    next.push(
      existing
        ? { ...note, id: crypto.randomUUID(), reviewedKey: undefined }
        : note,
    );
  }
  return next;
}
