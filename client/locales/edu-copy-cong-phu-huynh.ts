/**
 * NocoEdu wording for the parent portal: the refusals of its routes (D4-01a), the parent's page `/ph` and the staff's
 * link dialog (D4-01b). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_CONG_PHU_HUYNH_ROWS: readonly Row[] = [
  [
    'errors.EDU_PORTAL_NO_CHILD',
    'Phụ huynh này chưa gắn với học viên nào. Hãy gắn học viên trước khi tạo link.',
    'This parent has no student yet. Link a student before making the link.',
    '该家长尚未关联学员。请先关联学员再生成链接。',
  ],
  [
    'errors.EDU_PORTAL_OTHER_BRANCH',
    'Phụ huynh này còn có con học ở cơ sở khác. Hãy nhờ Quản trị tạo link.',
    'This parent also has a child at another branch. Ask an administrator to make the link.',
    '该家长还有孩子在其他校区。请联系管理员生成链接。',
  ],
  [
    'errors.EDU_PORTAL_LINK_UNAVAILABLE',
    'Link này không tồn tại hoặc không còn dùng được. Hãy xin trung tâm một link mới.',
    'This link does not exist or is no longer available. Ask the centre for a new one.',
    '该链接不存在或已失效。请向中心索取新链接。',
  ],
  [
    'errors.EDU_PORTAL_SESSION_REQUIRED',
    'Phiên đã kết thúc. Hãy mở lại link riêng của bạn.',
    'Your session has ended. Open your private link again.',
    '会话已结束。请重新打开您的专属链接。',
  ],
  [
    'errors.EDU_PORTAL_RATE_LIMITED',
    'Có quá nhiều lượt truy cập. Hãy thử lại sau ít phút.',
    'Too many requests. Try again in a few minutes.',
    '请求过于频繁。请几分钟后再试。',
  ],
  ['ph.title', 'Cổng phụ huynh', 'Parent portal', '家长门户'],
  ['ph.children', 'Con của bạn', 'Your children', '您的孩子'],
  ['ph.class', 'Lớp: {{name}}', 'Class: {{name}}', '班级：{{name}}'],
  ['ph.noClass', 'Chưa xếp lớp', 'Not in a class yet', '尚未分班'],
  [
    'ph.noChildren',
    'Hiện chưa có học viên nào gắn với bạn. Hãy liên hệ trung tâm.',
    'No student is linked to you at the moment. Contact the centre.',
    '目前没有与您关联的学员。请联系中心。',
  ],
  [
    'ph.until',
    'Bạn đang đăng nhập trên máy này đến ngày {{day}}.',
    'You stay signed in on this device until {{day}}.',
    '本设备的登录有效期至 {{day}}。',
  ],
  [
    'ph.private',
    'Link này dành riêng cho gia đình bạn, đừng chuyển cho người khác. Dùng máy chung thì hãy thoát sau khi xem.',
    'This link is for your family only; do not forward it. On a shared device, sign out when you are done.',
    '此链接仅供您的家庭使用，请勿转发。如使用公用设备，查看后请退出。',
  ],
  ['ph.signOut', 'Thoát', 'Sign out', '退出'],
  [
    'ph.signedOut',
    'Bạn chưa đăng nhập hoặc phiên đã kết thúc. Hãy mở lại link riêng mà trung tâm đã gửi.',
    'You are not signed in or your session has ended. Open the private link the centre sent you again.',
    '您尚未登录或会话已结束。请重新打开中心发给您的专属链接。',
  ],
  [
    'ph.failed',
    'Chưa tải được. Hãy kiểm tra mạng rồi thử lại.',
    'Could not load. Check your connection and try again.',
    '加载失败。请检查网络后重试。',
  ],
  [
    'phLink.button',
    'Link cổng phụ huynh',
    'Parent portal link',
    '家长门户链接',
  ],
  [
    'phLink.buttonFor',
    'Link cổng phụ huynh của {{name}}',
    'Parent portal link of {{name}}',
    '{{name}} 的家长门户链接',
  ],
  [
    'phLink.title',
    'Link cổng phụ huynh: {{name}}',
    'Parent portal link: {{name}}',
    '家长门户链接：{{name}}',
  ],
  [
    'phLink.hint',
    'Ai có link này đều xem được mọi con của phụ huynh. Chỉ gửi riêng cho đúng phụ huynh.',
    'Anyone with this link sees every child of this parent. Send it privately, to this parent only.',
    '持有此链接者可查看该家长的所有孩子。请仅私下发给该家长。',
  ],
  ['phLink.none', 'Chưa có link nào.', 'No link yet.', '尚无链接。'],
  [
    'phLink.active',
    'Link đang dùng được đến {{day}}. Số lần đã mở: {{count}}.',
    'The link works until {{day}}. Times opened: {{count}}.',
    '链接有效期至 {{day}}。已打开次数：{{count}}。',
  ],
  [
    'phLink.expired',
    'Link gần nhất đã hết hạn ngày {{day}}.',
    'The last link expired on {{day}}.',
    '最近的链接已于 {{day}} 过期。',
  ],
  [
    'phLink.revoked',
    'Link gần nhất đã bị thu hồi.',
    'The last link was revoked.',
    '最近的链接已被撤销。',
  ],
  [
    'phLink.loadFailed',
    'Chưa xem được tình trạng link.',
    'Could not read the state of the link.',
    '无法读取链接状态。',
  ],
  ['phLink.create', 'Tạo link', 'Make a link', '生成链接'],
  ['phLink.createAgain', 'Tạo link mới', 'Make a new link', '生成新链接'],
  [
    'phLink.replaces',
    'Tạo link mới thì link đang dùng ngừng hoạt động và phụ huynh phải mở link mới.',
    'A new link ends the current one: the parent has to open the new one.',
    '生成新链接后，当前链接即失效，家长需打开新链接。',
  ],
  ['phLink.revoke', 'Thu hồi link', 'Revoke the link', '撤销链接'],
  [
    'phLink.once',
    'Link chỉ hiện một lần này. Sao chép và gửi ngay.',
    'The link is shown only this once. Copy and send it now.',
    '链接仅显示这一次，请立即复制并发送。',
  ],
  [
    'phLink.messageLabel',
    'Lời nhắn gửi phụ huynh',
    'Message to the parent',
    '发给家长的消息',
  ],
  [
    'phLink.message',
    'Chào phụ huynh {{name}}, Cờ vua Dương Sinh gửi link riêng để phụ huynh xem thông tin của con: {{url}}\nLink dùng đến ngày {{day}}. Phụ huynh vui lòng không chuyển link cho người khác.',
    'Hello {{name}}, here is your private link from Duong Sinh Chess to see your child: {{url}}\nThe link works until {{day}}. Please do not forward it.',
    '{{name}} 家长您好，这是杨生国际象棋发给您的专属链接，可查看孩子的信息：{{url}}\n链接有效期至 {{day}}。请勿转发给他人。',
  ],
  [
    'phLink.copy',
    'Sao chép lời nhắn Zalo',
    'Copy the Zalo message',
    '复制 Zalo 消息',
  ],
  [
    'phLink.copied',
    'Đã sao chép. Dán vào cuộc trò chuyện Zalo với phụ huynh.',
    'Copied. Paste it into the Zalo chat with the parent.',
    '已复制。请粘贴到与家长的 Zalo 对话中。',
  ],
  [
    'phLink.copyFailed',
    'Chưa sao chép được. Hãy bôi đen lời nhắn rồi chép tay.',
    'Could not copy. Select the message and copy it by hand.',
    '复制失败。请选中消息后手动复制。',
  ],
  ['phLink.close', 'Đóng', 'Close', '关闭'],
];
