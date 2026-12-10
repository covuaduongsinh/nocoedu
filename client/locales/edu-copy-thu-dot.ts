/**
 * NocoEdu wording for tuition paid in instalments (L3-3a). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_THU_DOT_ROWS: readonly Row[] = [
  [
    'thuDot.sell.label',
    'Thu nhiều đợt (buổi được cộng theo từng đợt)',
    'Pay in instalments (sessions are added instalment by instalment)',
    '分期缴费（课时按每期添加）',
  ],
  [
    'thuDot.sell.hint',
    'Học phí và tiền sách thu dần. Đợt đầu trừ tiền sách trước, phần còn lại chia cho đơn giá để ra số buổi; đợt cuối nhận số buổi còn lại.',
    'Tuition and book money are collected in parts. The first part pays the books, the rest is divided by the unit price; the last part gets the remaining sessions.',
    '学费和教材费分次收取。第一期先付教材费，其余按单价折算课时；最后一期获得剩余课时。',
  ],
  [
    'thuDot.owed',
    'Phải thu (học phí + sách)',
    'Due (tuition + books)',
    '应收（学费+教材）',
  ],
  ['thuDot.paid', 'Đã thu', 'Collected', '已收'],
  ['thuDot.debt', 'Còn nợ', 'Still owed', '欠款'],
  ['thuDot.preview', 'Xem trước cách chia', 'Preview the split', '预览拆分'],
  [
    'thuDot.previewLine',
    'Đợt {{n}}: sách {{book}} · học phí {{tuition}} · {{sessions}} buổi · còn nợ {{debt}}',
    'Instalment {{n}}: books {{book}} · tuition {{tuition}} · {{sessions}} sessions · still owed {{debt}}',
    '第 {{n}} 期：教材 {{book}} · 学费 {{tuition}} · {{sessions}} 节 · 欠款 {{debt}}',
  ],
  [
    'thuDot.creditNow',
    'Buổi được cộng ngay.',
    'The sessions are added now.',
    '课时立即添加。',
  ],
  [
    'thuDot.creditLater',
    'Buổi chờ cộng: tự cộng khi học viên dùng hết số buổi hiện có.',
    'The sessions wait: they are added when the student has used up the current balance.',
    '课时待添加：学员用完现有课时后自动添加。',
  ],
  [
    'thuDot.waiting',
    'Đang học {{current}} buổi · chờ cộng {{waiting}} buổi',
    'In balance {{current}} sessions · {{waiting}} waiting',
    '现有 {{current}} 节 · 待添加 {{waiting}} 节',
  ],
  [
    'hocPhi.reason.cong_dot',
    'Cộng buổi theo đợt thu',
    'Instalment sessions added',
    '按期添加课时',
  ],
  [
    'hocPhi.reason.huy_dot',
    'Hủy đợt thu: trừ lại buổi',
    'Instalment voided: sessions taken back',
    '作废分期：扣回课时',
  ],
  [
    'hocPhi.reason.huy_goi',
    'Hủy gói bán nhầm: trừ lại buổi',
    'Package voided: sessions taken back',
    '作废套餐：扣回课时',
  ],
  [
    'hocPhi.reason.het_han_bao_luu',
    'Bảo lưu hết hạn: mất buổi',
    'Freeze expired: sessions lost',
    '保留过期：课时失效',
  ],
  [
    'hocPhi.reason.tru_bu_bao_luu',
    'Trừ bù buổi đã học khi bảo lưu',
    'Attended during a freeze, deducted on closing',
    '补扣休学期间已上课时',
  ],
];
