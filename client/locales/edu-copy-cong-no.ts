/**
 * NocoEdu wording for the debt list and the entry of "còn nợ" (L3-3b). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_CONG_NO_ROWS: readonly Row[] = [
  ['hocPhi.tab.congNo', 'Công nợ', 'Debts', '欠款'],
  [
    'congNo.onlyLark',
    'Chỉ gói nhập từ Lark',
    'Only packages from Lark',
    '仅来自 Lark 的课程包',
  ],
  [
    'congNo.summary',
    '{{count}} gói còn nợ, tổng {{amount}}',
    '{{count}} packages owe money, {{amount}} in total',
    '{{count}} 个课程包欠款，共 {{amount}}',
  ],
  [
    'congNo.empty',
    'Không có gói nào còn nợ',
    'No package owes money',
    '没有欠款的课程包',
  ],
  ['congNo.col.student', 'Học viên', 'Student', '学员'],
  ['congNo.enter', 'Nhập còn nợ', 'Enter debt', '录入欠款'],
  [
    'congNo.enterTitle',
    'Nhập số còn nợ của {{name}}',
    'Enter what {{name}} still owes',
    '录入 {{name}} 的欠款',
  ],
  [
    'congNo.enterHint',
    'Giữ nguyên số buổi đã cộng. Phần đã thu trước đây được ghi là đã nộp, không tạo phiếu thu và không vào sổ quỹ. Chỉ nhập được một lần.',
    'The sessions already added stay as they are. What was collected before counts as paid, with no receipt and no cash-book entry. It can be entered once.',
    '已添加的课时保持不变。此前已收的金额记为已缴，不生成收据也不入现金账。只能录入一次。',
  ],
  ['congNo.owedField', 'Số còn nợ', 'Amount still owed', '欠款金额'],
  [
    'congNo.previewLine',
    'Ghi đã thu trước đây {{before}}; còn nợ {{owed}}.',
    'Collected before: {{before}}; still owed: {{owed}}.',
    '此前已收 {{before}}；欠款 {{owed}}。',
  ],
];
