/**
 * NocoEdu wording for the double-booking check (E-02). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`. The refusal names no class or branch, only that the
 * person already has a lesson at that time. The suggestions (E-02 PR2) only count the busy
 * people, never name them.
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
  [
    'diemDanh.teacher.busyHidden',
    '{{n}} HLV không hiện vì đang có buổi khác lúc đó.',
    '{{n}} coaches are not shown because they have another lesson at that time.',
    '{{n}} 位教练未显示，因为他们在此时间有其他课程。',
  ],
  [
    'diemDanh.makeUp.busyHidden',
    '{{n}} em không hiện vì đang có buổi khác lúc đó.',
    '{{n}} students are not shown because they have another lesson at that time.',
    '{{n}} 名学员未显示，因为他们在此时间有其他课程。',
  ],
  ['goiYBu.title', 'Gợi ý buổi học bù', 'Make-up suggestions', '补课建议'],
  [
    'goiYBu.hint',
    'Buổi của lớp khác cùng cơ sở trong 14 ngày tới, không trùng giờ học của em.',
    'Lessons of other classes at the same branch in the next 14 days that do not clash with the student’s lessons.',
    '未来 14 天内同一校区其他班级、且与该学员课程不冲突的课节。',
  ],
  [
    'goiYBu.none',
    'Không có buổi phù hợp trong 14 ngày tới.',
    'No suitable lesson in the next 14 days.',
    '未来 14 天内没有合适的课节。',
  ],
  ['goiYBu.add', 'Xếp học bù', 'Book make-up', '安排补课'],
];
