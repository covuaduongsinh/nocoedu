/**
 * NocoEdu wording for the freeze of the sessions (L4-1). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_BAO_LUU_ROWS: readonly Row[] = [
  ['hocPhi.tab.baoLuu', 'Bảo lưu', 'Freezes', '保留课时'],
  ['baoLuu.title', 'Bảo lưu số buổi', 'Session freezes', '课时保留'],
  [
    'baoLuu.hint',
    'Đóng băng số buổi còn lại khi phụ huynh xin nghỉ tạm, tối đa 6 tháng tính từ lần nộp tiền gần nhất. Trạng thái "tạm nghỉ" không tự thành bảo lưu.',
    'Freezes the sessions left when a parent asks for a pause, at most 6 months from the latest payment. The status "paused" does not become a freeze by itself.',
    '家长申请暂停时冻结剩余课时，自最近一次缴费起最长 6 个月。“暂停”状态不会自动变成保留。',
  ],
  ['baoLuu.create', 'Bảo lưu học viên', 'Freeze a student', '保留学员课时'],
  [
    'baoLuu.createTitle',
    'Bảo lưu cho học viên đang mở',
    'Freeze the open student',
    '为当前学员保留课时',
  ],
  [
    'baoLuu.createHint',
    'Xem trước số buổi đóng băng và hạn, rồi xác nhận.',
    'Check the frozen sessions and the deadline, then confirm.',
    '先查看冻结课时和截止日，再确认。',
  ],
  ['baoLuu.start', 'Ngày bắt đầu', 'Start day', '开始日期'],
  ['baoLuu.deadline', 'Hạn cuối', 'Deadline', '截止日期'],
  [
    'baoLuu.preview.frozen',
    'Số buổi đóng băng: {{count}} (còn lại {{left}}, chờ cộng {{waiting}})',
    'Sessions frozen: {{count}} ({{left}} left, {{waiting}} waiting)',
    '冻结课时：{{count}}（剩余 {{left}}，待加 {{waiting}}）',
  ],
  [
    'baoLuu.preview.allowance',
    'Tối đa {{max}} ngày kể từ lần nộp gần nhất {{since}}; đã dùng {{used}}, còn {{left}} ngày; lần này {{days}} ngày.',
    'At most {{max}} days from the latest payment {{since}}; {{used}} used, {{left}} left; this one is {{days}} days.',
    '自最近缴费日 {{since}} 起最多 {{max}} 天；已用 {{used}}，剩余 {{left}} 天；本次 {{days}} 天。',
  ],
  [
    'baoLuu.preview.noPayment',
    'chưa có lần nộp (tính từ ngày bắt đầu)',
    'no payment yet (counted from the start day)',
    '尚无缴费（自开始日起算）',
  ],
  [
    'baoLuu.preview.debt',
    'Còn nợ {{amount}}: nợ giữ nguyên, nên đóng đủ trước khi bảo lưu.',
    'A debt of {{amount}} stays as it is; better to pay it up first.',
    '仍欠 {{amount}}：欠款保持不变，建议先缴清。',
  ],
  [
    'baoLuu.preview.tooLong',
    'Quá 6 tháng tính từ lần nộp gần nhất: rút ngắn hạn cuối.',
    'Over 6 months from the latest payment: shorten the deadline.',
    '超过最近缴费起 6 个月：请缩短截止日期。',
  ],
  [
    'baoLuu.preview.endsBeforeStart',
    'Hạn cuối phải sau ngày bắt đầu.',
    'The deadline must be after the start day.',
    '截止日期必须晚于开始日期。',
  ],
  ['baoLuu.student', 'Học viên', 'Student', '学员'],
  ['baoLuu.range', 'Thời gian', 'Period', '期间'],
  ['baoLuu.frozen', 'Số buổi đóng băng', 'Sessions frozen', '冻结课时'],
  ['baoLuu.lost', 'Số buổi mất', 'Sessions lost', '已失效课时'],
  ['baoLuu.statusHeader', 'Trạng thái', 'Status', '状态'],
  ['baoLuu.status.dang_bao_luu', 'Đang bảo lưu', 'Frozen', '保留中'],
  ['baoLuu.status.quaHan', 'Quá hạn', 'Past deadline', '已逾期'],
  ['baoLuu.status.da_hoc_lai', 'Đã học lại', 'Back in class', '已复课'],
  [
    'baoLuu.status.het_han',
    'Hết hạn, mất buổi',
    'Expired, lost',
    '已过期，课时失效',
  ],
  ['baoLuu.resume', 'Cho học lại', 'Bring back', '复课'],
  [
    'baoLuu.resumeTitle',
    'Cho học viên {{id}} học lại',
    'Bring student {{id}} back',
    '学员 {{id}} 复课',
  ],
  [
    'baoLuu.resumeHint',
    'Về lớp cũ, hoặc nhập mã một lớp khác cùng cơ sở.',
    'Back to the old class, or enter another class of the same branch.',
    '回原班，或填写同一校区的另一个班级编号。',
  ],
  [
    'baoLuu.newClass',
    'Mã lớp mới (tùy chọn)',
    'New class id (optional)',
    '新班级编号（可选）',
  ],
  ['baoLuu.expire', 'Xử lý hết hạn', 'Process expired', '处理过期'],
  [
    'baoLuu.expireHint',
    'Các bảo lưu quá hạn mà chưa học lại sẽ mất số buổi, một lần, không hoàn tiền.',
    'Freezes past their deadline without resuming lose their sessions, once, with no refund.',
    '逾期仍未复课的保留将失去课时，仅一次，不退款。',
  ],
  [
    'baoLuu.expired',
    'Đã xử lý {{count}} bảo lưu, mất {{sessions}} buổi.',
    'Processed {{count}} freezes, {{sessions}} sessions lost.',
    '已处理 {{count}} 条保留，失效 {{sessions}} 课时。',
  ],
  ['baoLuu.empty', 'Chưa có bảo lưu nào.', 'No freezes yet.', '暂无保留记录。'],
  ['homNay.freezes', 'Bảo lưu đang chạy', 'Running freezes', '保留中'],
  [
    'homNay.freezesSoon',
    'sắp hết hạn (14 ngày): {{soon}}, quá hạn: {{late}}',
    'ending within 14 days: {{soon}}, past deadline: {{late}}',
    '14 天内到期：{{soon}}，已逾期：{{late}}',
  ],
];
