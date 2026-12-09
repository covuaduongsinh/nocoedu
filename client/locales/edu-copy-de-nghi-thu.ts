/**
 * NocoEdu wording for the demands to pay (D1-09a). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_DE_NGHI_THU_ROWS: readonly Row[] = [
  ['hocPhi.tab.deNghi', 'Đề nghị thu', 'Demands to pay', '收费通知'],
  ['deNghiThu.title', 'Đề nghị thu', 'Demands to pay', '收费通知'],
  [
    'deNghiThu.hint',
    'Mỗi đề nghị có mã DN và nội dung chuyển khoản riêng. Xác nhận đã thu sẽ ghi phiếu thu và đợt thu như màn thu tiền.',
    'Each demand has its own DN code and transfer note. Confirming it was paid records the receipt and the instalment like the cashier does.',
    '每份通知都有独立的 DN 编号和转账备注。确认已收款会像收银台一样记录收据和分期。',
  ],
  ['deNghiThu.create', 'Tạo đề nghị thu', 'Make a demand', '创建收费通知'],
  [
    'deNghiThu.createTitle',
    'Tạo đề nghị thu cho học viên đang mở',
    'Make a demand for the open student',
    '为当前学员创建收费通知',
  ],
  [
    'deNghiThu.createHint',
    'Số tiền do hệ thống tính: một đợt của gói (gói 40: đợt đầu đúng 3.000.000).',
    'The amount is worked out by the system: one instalment of the package (40-session package: the first is exactly 3.000.000).',
    '金额由系统计算：套餐的一期（40 课时套餐：首期恰为 3,000,000）。',
  ],
  ['deNghiThu.packageId', 'Mã gói học', 'Package id', '套餐编号'],
  [
    'deNghiThu.packageIdHint',
    'Để trống nếu học viên chưa có gói: chọn số buổi bên dưới.',
    'Leave empty for a student with no package yet: pick the sessions below.',
    '学员尚无套餐时留空：在下方选择课时数。',
  ],
  [
    'deNghiThu.sessions',
    'Số buổi của gói',
    'Sessions of the package',
    '套餐课时数',
  ],
  [
    'deNghiThu.sessionsHint',
    'Theo bảng giá, ví dụ 10, 20 hoặc 40.',
    'From the price list, for example 10, 20 or 40.',
    '按价目表，例如 10、20 或 40。',
  ],
  ['deNghiThu.ma', 'Mã', 'Code', '编号'],
  ['deNghiThu.goi', 'Gói', 'Package', '套餐'],
  ['deNghiThu.dot', 'đợt {{count}}', 'instalment {{count}}', '第 {{count}} 期'],
  ['deNghiThu.soTien', 'Số tiền', 'Amount', '金额'],
  ['deNghiThu.hanNop', 'Hạn nộp', 'Deadline', '截止日期'],
  ['deNghiThu.noiDungCk', 'Nội dung chuyển khoản', 'Transfer note', '转账备注'],
  ['deNghiThu.trangThai', 'Trạng thái', 'Status', '状态'],
  ['deNghiThu.status.mo', 'Đang mở', 'Open', '待收'],
  ['deNghiThu.status.quaHan', 'Quá hạn', 'Overdue', '已逾期'],
  ['deNghiThu.status.da_thu', 'Đã thu', 'Paid', '已收款'],
  ['deNghiThu.status.da_huy', 'Đã hủy', 'Cancelled', '已取消'],
  ['deNghiThu.status.het_han', 'Hết hạn', 'Expired', '已过期'],
  ['deNghiThu.confirm', 'Xác nhận đã thu', 'Confirm paid', '确认已收款'],
  [
    'deNghiThu.confirmTitle',
    'Xác nhận đã thu {{ma}}: {{amount}}',
    'Confirm {{ma}} paid: {{amount}}',
    '确认 {{ma}} 已收款：{{amount}}',
  ],
  [
    'deNghiThu.confirmHint',
    'Ghi phiếu thu, đợt thu và sổ quỹ; buổi học vào "chờ cộng" hoặc cộng ngay như khi thu ở màn thu tiền. Không làm lại được.',
    'Records the receipt, the instalment and the cash book; the sessions wait or are credited at once as at the cashier. It cannot be repeated.',
    '记录收据、分期和现金账簿；课时按收银台规则等待或立即入账。不可重复。',
  ],
  ['deNghiThu.method', 'Hình thức', 'Method', '方式'],
  ['deNghiThu.methods.chuyen_khoan', 'Chuyển khoản', 'Bank transfer', '转账'],
  ['deNghiThu.methods.tien_mat', 'Tiền mặt', 'Cash', '现金'],
  ['deNghiThu.date', 'Ngày thu', 'Date', '收款日期'],
  ['deNghiThu.cancel', 'Hủy', 'Cancel', '取消'],
  [
    'deNghiThu.cancelTitle',
    'Hủy đề nghị {{ma}}',
    'Cancel demand {{ma}}',
    '取消通知 {{ma}}',
  ],
  [
    'deNghiThu.cancelHint',
    'Đề nghị vẫn được giữ lại, kèm lý do và người hủy.',
    'The demand stays on record, with the reason and who cancelled it.',
    '通知将保留记录，并附上原因和取消人。',
  ],
  [
    'deNghiThu.reason',
    'Lý do (ít nhất 5 ký tự)',
    'Reason (at least 5 characters)',
    '原因（至少 5 个字符）',
  ],
  [
    'deNghiThu.empty',
    'Chưa có đề nghị thu nào.',
    'No demands yet.',
    '暂无收费通知。',
  ],
  ['homNay.demands', 'Đề nghị thu đang mở', 'Open demands to pay', '待收通知'],
  [
    'homNay.demandsOverdue',
    'quá hạn: {{count}}',
    'overdue: {{count}}',
    '已逾期：{{count}}',
  ],
];
