/**
 * The suggested text of a periodic comment (V-16, decision QĐ24: nothing is written by an AI). Every sentence comes
 * from one fact of the register; without the fact there is no sentence, and with no lesson at all the text is empty.
 * The awareness score is not written out and the notes of the lessons are not copied: the coach says those in their own
 * words. The comment itself is in Vietnamese, like every message to a family.
 */
export interface SuggestionInput {
  /** The short name of the student. */
  readonly name: string;
  /** The period key of the comment: `2026-11`, `2026-K3` or `2026-CN`. */
  readonly period: string;
  readonly lessons: number;
  readonly attended: number;
  /** Lessons where the register shows the homework was done. */
  readonly homeworkDone: number;
}

function periodPhrase(period: string): string {
  const [year = '', part = ''] = period.split('-');
  if (part === 'CN') return `Trong năm ${year}`;
  if (part.startsWith('K')) return `Trong đợt học vừa qua`;
  return `Trong tháng ${part}/${year}`;
}

export function suggestComment(input: SuggestionInput): string {
  if (input.lessons === 0) return '';
  const full = input.attended === input.lessons ? 'đủ ' : '';
  const sentences = [
    `${periodPhrase(input.period)}, con ${input.name} tham gia ${full}${input.attended}/${input.lessons} buổi học.`,
  ];
  // No tick does not mean the homework was not done: it may never have been set or never been marked.
  if (input.homeworkDone > 0)
    sentences.push(`Con đã làm bài tập về nhà ở ${input.homeworkDone} buổi.`);
  return sentences.join(' ');
}
