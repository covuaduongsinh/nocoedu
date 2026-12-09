/**
 * NocoEdu wording for the public registration page (D2-03b). Same shape as the rows in `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_DANG_KY_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  ['dangKy.title', 'Đăng ký tư vấn', 'Request a call', '预约咨询'],
  [
    'dangKy.description',
    'Để lại tên phụ huynh và số điện thoại, câu lạc bộ sẽ gọi lại tư vấn. Chúng tôi không hỏi thông tin của trẻ.',
    'Leave the name of a parent and a phone number and the club will call you back. We do not ask for any information about the child.',
    '请留下家长姓名和电话，俱乐部会回电咨询。我们不会询问孩子的任何信息。',
  ],
  ['dangKy.hoTen', 'Tên phụ huynh', 'Parent name', '家长姓名'],
  ['dangKy.soDienThoai', 'Số điện thoại', 'Phone number', '电话号码'],
  ['dangKy.coSo', 'Cơ sở', 'Branch', '分校'],
  [
    'dangKy.dongY',
    'Tôi đồng ý để câu lạc bộ liên hệ lại qua số điện thoại này để tư vấn.',
    'I agree that the club may contact me on this number to advise me.',
    '我同意俱乐部通过此电话号码联系我进行咨询。',
  ],
  ['dangKy.phienBan', 'phiên bản điều khoản', 'terms version', '条款版本'],
  ['dangKy.gui', 'Gửi đăng ký', 'Send', '提交'],
  [
    'dangKy.done',
    'Cảm ơn. Câu lạc bộ sẽ liên hệ với bạn sớm.',
    'Thank you. The club will contact you soon.',
    '谢谢。俱乐部会尽快与您联系。',
  ],
  [
    'dangKy.closed',
    'Trang đăng ký chưa mở. Vui lòng liên hệ trực tiếp câu lạc bộ.',
    'This page is not open yet. Please contact the club directly.',
    '报名页面尚未开放，请直接联系俱乐部。',
  ],
  [
    'dangKy.loadError',
    'Không tải được trang. Thử lại sau.',
    'The page could not be loaded. Try again later.',
    '无法加载页面，请稍后重试。',
  ],
  [
    'errors.EDU_INTAKE_RATE_LIMITED',
    'Bạn gửi quá nhiều lần. Vui lòng thử lại sau ít phút.',
    'Too many requests. Please try again in a few minutes.',
    '提交过于频繁，请几分钟后再试。',
  ],
];
