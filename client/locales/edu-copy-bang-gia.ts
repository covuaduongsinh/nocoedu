/**
 * NocoEdu wording for the price list of the tuition packages (L3-1). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_BANG_GIA_ROWS: readonly Row[] = [
  ['nav.bangGia', 'Bảng giá', 'Price list', '价目表'],
  ['bangGia.title', 'Bảng giá gói học', 'Package price list', '课程包价目表'],
  [
    'bangGia.description',
    'Giá học phí, tiền sách và quà của từng gói. Đổi giá bằng cách đặt giá mới từ một ngày; gói đã bán giữ giá lúc bán.',
    'Tuition, book money and gift of each package. A price changes by setting a new one from a day; packages already sold keep the price they were sold with.',
    '各课程包的学费、教材费和赠品。调价请设定自某日起的新价格；已售课程包保留售出时的价格。',
  ],
  ['bangGia.empty', 'Chưa có giá nào', 'No prices yet', '暂无价格'],
  [
    'bangGia.emptyHint',
    'Quản trị đặt giá đầu tiên cho một gói.',
    'The administrator sets the first price of a package.',
    '请管理员设定课程包的第一个价格。',
  ],
  ['bangGia.col.sessions', 'Số buổi', 'Sessions', '课时数'],
  ['bangGia.col.tuition', 'Học phí', 'Tuition', '学费'],
  ['bangGia.col.unit', 'Đơn giá', 'Per session', '单价'],
  ['bangGia.col.book', 'Tiền sách', 'Books', '教材费'],
  ['bangGia.col.gift', 'Quà', 'Gift', '赠品'],
  [
    'bangGia.col.deadline',
    'Hạn nộp đợt sau',
    'Next instalment due',
    '后续缴费期限',
  ],
  ['bangGia.col.from', 'Từ ngày', 'From', '起始日期'],
  ['bangGia.col.status', 'Trạng thái', 'Status', '状态'],
  ['bangGia.status.hien_hanh', 'Đang áp dụng', 'In force', '生效中'],
  ['bangGia.status.sap_toi', 'Sắp áp dụng', 'Upcoming', '即将生效'],
  [
    'bangGia.status.da_thay',
    'Đã được giá mới thay',
    'Replaced',
    '已被新价替代',
  ],
  ['bangGia.status.ngung', 'Đã ngừng', 'Stopped', '已停用'],
  [
    'bangGia.bookFree',
    'Miễn sách (trị giá {{amount}})',
    'Books waived (worth {{amount}})',
    '免教材费（价值 {{amount}}）',
  ],
  [
    'bangGia.giftValue',
    '{{name}} (trị giá {{amount}})',
    '{{name}} (worth {{amount}})',
    '{{name}}（价值 {{amount}}）',
  ],
  ['bangGia.days', '{{count}} ngày', '{{count}} days', '{{count}} 天'],
  ['bangGia.new', 'Đặt giá mới', 'Set a new price', '设定新价格'],
  ['bangGia.stop', 'Ngừng giá này', 'Stop this price', '停用此价格'],
  [
    'bangGia.rowActions',
    'Thao tác cho giá {{sessions}} buổi từ {{from}}',
    'Actions for the {{sessions}}-session price from {{from}}',
    '{{sessions}} 课时自 {{from}} 起价格的操作',
  ],
  [
    'bangGia.form.title',
    'Đặt giá mới cho một gói',
    'Set a new price for a package',
    '为课程包设定新价格',
  ],
  [
    'bangGia.form.hint',
    'Giá mới áp dụng cho gói bán từ ngày chọn. Học phí phải chia hết cho số buổi.',
    'The new price applies to packages sold from the chosen day. The tuition must be a whole multiple of the sessions.',
    '新价格适用于所选日期起售出的课程包。学费必须能被课时数整除。',
  ],
  [
    'bangGia.form.gift',
    'Tên quà (nếu có)',
    'Gift (if any)',
    '赠品名称（如有）',
  ],
  ['bangGia.form.giftValue', 'Giá trị quà', 'Gift value', '赠品价值'],
  [
    'bangGia.form.bookWaived',
    'Giá trị sách được miễn',
    'Value of waived books',
    '免除的教材费价值',
  ],
  [
    'bangGia.form.deadline',
    'Số ngày hạn nộp đợt sau (để trống nếu không có)',
    'Days to pay the next instalment (empty if none)',
    '后续缴费天数（无则留空）',
  ],
  ['bangGia.form.note', 'Ghi chú', 'Note', '备注'],
  [
    'bangGia.forbidden',
    'Bạn không có quyền xem bảng giá.',
    'You may not view the price list.',
    '您无权查看价目表。',
  ],
];
