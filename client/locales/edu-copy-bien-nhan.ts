/**
 * NocoEdu wording for the printed receipt (L3-5). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_BIEN_NHAN_ROWS: readonly Row[] = [
  ['bienNhan.title', 'Biên nhận thu tiền', 'Payment receipt', '收款收据'],
  ['bienNhan.number', 'Số phiếu', 'Receipt no.', '收据号'],
  ['bienNhan.voided', 'Đã hủy', 'Voided', '已作废'],
  [
    'bienNhan.tuition',
    'Học phí gói {{n}} buổi',
    'Tuition, package of {{n}} sessions',
    '{{n}} 课时包学费',
  ],
  [
    'bienNhan.tuitionInstalment',
    'Học phí gói {{n}} buổi (đợt {{k}})',
    'Tuition, package of {{n}} sessions (instalment {{k}})',
    '{{n}} 课时包学费（第 {{k}} 期）',
  ],
  ['bienNhan.books', 'Tiền sách', 'Books', '教材费'],
  [
    'bienNhan.booksWaived',
    'Miễn tiền sách (trị giá {{value}})',
    'Books waived (worth {{value}})',
    '免教材费（价值 {{value}}）',
  ],
  [
    'bienNhan.gift',
    'Quà tặng: {{name}} (trị giá {{value}})',
    'Gift: {{name}} (worth {{value}})',
    '赠品：{{name}}（价值 {{value}}）',
  ],
  [
    'bienNhan.saving',
    'Tiết kiệm {{value}} so với hai gói 20',
    'You save {{value}} against two 20s',
    '比两个 20 课时包节省 {{value}}',
  ],
  ['bienNhan.total', 'Tổng tiền đợt này', 'Total of this payment', '本次合计'],
  ['bienNhan.collected', 'Đã thu', 'Collected so far', '已收'],
  ['bienNhan.owed', 'Còn nợ', 'Still owed', '欠款'],
  [
    'bienNhan.dueDate',
    'Hạn nộp đợt 2: {{date}}',
    'Second instalment due: {{date}}',
    '第二期截止日：{{date}}',
  ],
  ['bienNhan.method', 'Hình thức thu', 'Paid by', '付款方式'],
  ['bienNhan.collector', 'Người thu', 'Received by', '收款人'],
  [
    'bienNhan.print80',
    'In biên nhận 80 mm',
    'Print receipt, 80 mm',
    '打印收据（80 mm）',
  ],
  [
    'bienNhan.printA5',
    'In biên nhận A5',
    'Print receipt, A5',
    '打印收据（A5）',
  ],
];
