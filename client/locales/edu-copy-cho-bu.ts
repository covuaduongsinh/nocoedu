/**
 * NocoEdu wording for "a postponed session must choose its make-up" (E-03 PR2): the choice in the postpone/cancel
 * dialog, the home page list of postponed sessions still waiting for a make-up, and the refusals of
 * `/buoiHoc/hoanHuy`. Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_CHO_BU_ROWS: readonly Row[] = [
  [
    'diemDanh.off.kindLegend',
    'Buổi này có dạy bù không?',
    'Will this session be made up?',
    '这节课是否补课？',
  ],
  [
    'diemDanh.off.modeLegend',
    'Dạy bù khi nào?',
    'When is it made up?',
    '何时补课？',
  ],
  [
    'diemDanh.off.mode.now',
    'Đặt buổi bù ngay',
    'Set the make-up session now',
    '现在安排补课',
  ],
  [
    'diemDanh.off.mode.later',
    'Bù sau, ghi hạn',
    'Make up later, by a deadline',
    '稍后补课，填写期限',
  ],
  ['diemDanh.off.makeupDeadline', 'Hạn bù', 'Make-up deadline', '补课期限'],
  [
    'diemDanh.off.makeupLaterHint',
    'Buổi sẽ nằm trong danh sách "Buổi hoãn chưa bù" ở trang chủ cho tới khi có buổi bù hoặc đổi sang không bù.',
    'The session stays on the home page list "Postponed, not made up" until it gets a make-up or is changed to no make-up.',
    '该课次将显示在首页"已延期未补课"列表中，直到安排补课或改为不补课。',
  ],
  ['diemDanh.off.confirm.none', 'Xác nhận', 'Confirm', '确认'],
  [
    'home.choBu.title',
    'Buổi hoãn chưa bù',
    'Postponed, not made up',
    '已延期未补课',
  ],
  [
    'home.choBu.hint',
    'Buổi đã hoãn mà chưa có buổi bù. Mở buổi để đặt buổi bù hoặc đổi sang không bù.',
    'Postponed sessions with no make-up yet. Open one to set its make-up or change it to no make-up.',
    '已延期但尚未安排补课的课次。打开课次以安排补课或改为不补课。',
  ],
  ['home.choBu.count', '{{count}} buổi', '{{count}} sessions', '{{count}} 节'],
  ['home.choBu.deadline', 'Hạn bù {{date}}', 'Due {{date}}', '期限 {{date}}'],
  ['home.choBu.noDeadline', 'Chưa có hạn', 'No deadline', '无期限'],
  [
    'home.choBu.overdue',
    'Quá hạn {{date}}',
    'Overdue {{date}}',
    '已逾期 {{date}}',
  ],
  ['home.choBu.open', 'Xử lý', 'Handle', '处理'],
  [
    'home.choBu.more',
    'Còn {{count}} buổi nữa',
    '{{count}} more sessions',
    '另有 {{count}} 节',
  ],
  [
    'errors.EDU_MAKEUP_REQUIRED',
    'Buổi hoãn phải chọn: đặt buổi bù ngay, hoặc bù sau và ghi hạn bù. Nếu không dạy bù, hãy chọn hủy (không bù).',
    'A postponed session needs a make-up now or a deadline for a later one. If it will not be made up, cancel it (no make-up).',
    '延期的课次须现在安排补课，或选择稍后补课并填写期限。如不补课，请选择取消（不补课）。',
  ],
  [
    'errors.EDU_MAKEUP_ONE_CHOICE',
    'Chỉ chọn một: đặt buổi bù ngay hoặc bù sau có hạn.',
    'Choose one: a make-up session now or a deadline for a later one.',
    '只能选一种：现在安排补课，或稍后补课并填写期限。',
  ],
];
