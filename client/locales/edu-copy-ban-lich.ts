/**
 * NocoEdu wording for the double-booking check (E-02). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`. The refusal names no class or branch, only that the
 * person already has a lesson at that time.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_BAN_LICH_ROWS: readonly Row[] = [
  [
    'errors.EDU_COACH_BUSY',
    'Huấn luyện viên đã có buổi khác trùng giờ này. Chọn giờ khác hoặc người khác.',
    'The coach already has another lesson at this time. Choose another time or another coach.',
    '该教练在此时间已有其他课程。请选择其他时间或其他教练。',
  ],
  [
    'errors.EDU_STUDENT_BUSY',
    'Học viên đã có buổi học khác trùng giờ này. Chọn giờ khác.',
    'The student already has another lesson at this time. Choose another time.',
    '该学员在此时间已有其他课程。请选择其他时间。',
  ],
];
