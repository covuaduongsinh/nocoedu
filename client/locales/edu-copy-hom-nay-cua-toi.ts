/**
 * NocoEdu wording for "Hôm nay của tôi", the phone screen of a coach (L7). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_HOM_NAY_CUA_TOI_ROWS: readonly Row[] = [
  ['nav.homNayCuaToi', 'Hôm nay của tôi', 'My day', '我的今天'],
  ['homNayCuaToi.title', 'Hôm nay của tôi', 'My day', '我的今天'],
  [
    'homNayCuaToi.none',
    'Hôm nay bạn không có buổi dạy nào.',
    'You have no session to teach today.',
    '今天没有您要上的课。',
  ],
  ['homNayCuaToi.sessions', 'Buổi dạy hôm nay', 'Sessions today', '今日课次'],
  [
    'homNayCuaToi.students',
    '{{count}} học viên',
    '{{count}} students',
    '{{count}} 名学员',
  ],
  ['homNayCuaToi.assistant', 'Trợ giảng', 'Assistant', '助教'],
  [
    'homNayCuaToi.register',
    'Điểm danh lớp {{name}}',
    'Register of {{name}}',
    '{{name}} 点名',
  ],
  ['homNayCuaToi.quickDraft', 'Soạn nhanh', 'Quick draft', '快速起草'],
  [
    'homNayCuaToi.noSuggestion',
    'Chưa có ghi chép của buổi trước để gợi ý.',
    'No earlier notes to suggest from.',
    '没有可参考的上次记录。',
  ],
  [
    'homNayCuaToi.previousComment',
    'Nhận xét {{date}}: {{comment}}',
    'Remark of {{date}}: {{comment}}',
    '{{date}} 评语：{{comment}}',
  ],
  ['homNayCuaToi.addComment', 'Thêm nhận xét', 'Add a remark', '添加评语'],
  [
    'homNayCuaToi.draftRestored',
    'Đã khôi phục điểm danh chưa lưu trên máy này. Bấm "Lưu buổi" để ghi.',
    'Unsaved attendance was restored on this device. Press "Save session" to record it.',
    '已恢复本机未保存的点名。点击“保存本课”以记录。',
  ],
  ['homNayCuaToi.draftDiscard', 'Bỏ bản nháp', 'Discard draft', '放弃草稿'],
  ['homNayCuaToi.save', 'Lưu buổi', 'Save session', '保存本课'],
  ['homNayCuaToi.saved', 'Đã lưu buổi', 'Session saved', '本课已保存'],
  [
    'homNayCuaToi.presentCount',
    'Có mặt {{present}}/{{total}}',
    'Present {{present}}/{{total}}',
    '出勤 {{present}}/{{total}}',
  ],
  [
    'homNayCuaToi.work.title',
    'Công tháng này',
    'My work this month',
    '本月工时',
  ],
  ['homNayCuaToi.work.main', 'Buổi dạy chính', 'Main sessions', '主教课次'],
  [
    'homNayCuaToi.work.assistant',
    'Buổi trợ giảng',
    'Assistant sessions',
    '助教课次',
  ],
  [
    'homNayCuaToi.work.reference',
    'Tháng này nằm trước kỳ lương: chỉ để tham khảo.',
    'This month is before the pay periods: for reference only.',
    '该月早于薪酬周期，仅供参考。',
  ],
  [
    'homNayCuaToi.fullPage',
    'Mở trang điểm danh đầy đủ',
    'Open the full attendance page',
    '打开完整点名页面',
  ],
];
