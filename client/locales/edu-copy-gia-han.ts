/**
 * NocoEdu wording for the renewal requests of parents (D4-05): the block on the page of a child in the portal and the
 * queue of the staff. No money anywhere in the parent's words. Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_GIA_HAN_ROWS: readonly Row[] = [
  [
    'errors.EDU_RENEWAL_ALREADY_OPEN',
    'Trung tâm đã nhận đề nghị gia hạn trước đó và sẽ liên hệ.',
    'The centre already has your request and will contact you.',
    '中心已收到您之前的续费申请，会与您联系。',
  ],
  [
    'errors.EDU_RENEWAL_NOT_DUE',
    'Con vẫn còn đủ buổi học, chưa cần gia hạn.',
    'Your child still has enough sessions; there is nothing to renew yet.',
    '孩子的课时还充足，暂时无需续费。',
  ],
  [
    'errors.EDU_RENEWAL_RECENTLY_ANSWERED',
    'Trung tâm vừa trả lời đề nghị gia hạn của con. Nếu cần trao đổi thêm, hãy liên hệ trung tâm.',
    'The centre answered your request recently. Please contact the centre if you need anything more.',
    '中心最近已答复您的续费申请。如需进一步沟通，请联系中心。',
  ],
  [
    'errors.EDU_RENEWAL_NOT_FOUND',
    'Không tìm thấy đề nghị gia hạn này.',
    'This renewal request was not found.',
    '未找到该续费申请。',
  ],
  [
    'errors.EDU_RENEWAL_ALREADY_PROCESSED',
    'Đề nghị này đã được xử lý. Hãy tải lại danh sách.',
    'This request was answered already. Reload the list.',
    '该申请已处理。请刷新列表。',
  ],
  [
    'errors.EDU_PARENT_HAS_RENEWAL',
    'Phụ huynh đã gửi đề nghị gia hạn nên hồ sơ được giữ lại, không xóa được.',
    'The parent sent a renewal request, so the record is kept and cannot be deleted.',
    '该家长提交过续费申请，档案需保留，无法删除。',
  ],
  ['ph.renewal.title', 'Gia hạn khóa học', 'Next term', '续费'],
  [
    'ph.renewal.due',
    'Con sắp hết số buổi đã đăng ký. Bấm nút dưới đây để trung tâm liên hệ về kỳ học tiếp theo.',
    'Your child is running out of sessions. Press the button and the centre will contact you about the next term.',
    '孩子的课时即将用完。点击下方按钮，中心会就下一期课程与您联系。',
  ],
  ['ph.renewal.send', 'Đề nghị gia hạn', 'Ask to continue', '申请续费'],
  [
    'ph.renewal.sent',
    'Đã gửi đề nghị ngày {{day}}. Trung tâm sẽ liên hệ với bạn.',
    'Request sent on {{day}}. The centre will contact you.',
    '已于 {{day}} 提交申请，中心会与您联系。',
  ],
  ['hocPhi.tab.giaHan', 'Yêu cầu gia hạn', 'Renewal requests', '续费申请'],
  [
    'giaHan.hint',
    'Phụ huynh gửi từ cổng phụ huynh. Ghi nhận ở đây không tạo gói và không ghi thanh toán: thu học phí ở Quầy thu ngân.',
    'Sent by parents in the portal. Answering here sells no package and records no payment: collect at the cashier.',
    '由家长在门户中提交。在此处理不会创建课时包，也不记录付款：请在收银台收费。',
  ],
  [
    'giaHan.empty',
    'Không có đề nghị nào đang chờ.',
    'No request is waiting.',
    '暂无待处理的申请。',
  ],
  ['giaHan.student', 'Học viên', 'Student', '学员'],
  ['giaHan.sessions', 'Còn buổi', 'Sessions left', '剩余课时'],
  ['giaHan.sentOn', 'Ngày gửi', 'Sent on', '提交日期'],
  ['giaHan.actions', 'Xử lý', 'Answer', '处理'],
  ['giaHan.accept', 'Đã nhận gia hạn', 'Will continue', '确认续费'],
  ['giaHan.decline', 'Không gia hạn', 'Will not continue', '不续费'],
  ['giaHan.cashier', 'Thu học phí', 'Collect tuition', '收取学费'],
];
