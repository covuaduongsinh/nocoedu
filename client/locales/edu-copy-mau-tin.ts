/**
 * NocoEdu wording around the ready-made Zalo messages (V-14); the messages themselves are in `shared/edu-mau-tin.ts`.
 * Same shape as the rows in `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_MAU_TIN_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  ['mauTin.open', 'Soạn tin Zalo', 'Write a Zalo message', '撰写 Zalo 消息'],
  [
    'mauTin.title',
    'Tin gửi phụ huynh: {{name}}',
    'Message to the family: {{name}}',
    '给家长的消息：{{name}}',
  ],
  [
    'mauTin.hint',
    'Sửa nếu cần, chép rồi dán vào Zalo. Gửi xong bấm "Đã gửi" để ghi nhật ký.',
    'Edit if needed, copy and paste into Zalo. Press "Sent" afterwards to log it.',
    '可按需修改，复制后粘贴到 Zalo。发送后点“已发送”记录。',
  ],
  ['mauTin.template', 'Mẫu tin', 'Template', '消息模板'],
  ['mauTin.text', 'Nội dung tin', 'Message text', '消息内容'],
  ['mauTin.copy', 'Chép tin', 'Copy', '复制'],
  ['mauTin.copied', 'Đã chép', 'Copied', '已复制'],
  ['mauTin.sent', 'Đã gửi', 'Sent', '已发送'],
  [
    'mauTin.copyError',
    'Không chép được. Hãy bôi đen nội dung và chép tay.',
    'Could not copy. Select the text and copy it yourself.',
    '复制失败，请手动选中复制。',
  ],
  [
    'mauTin.loadError',
    'Không tải được dữ liệu để soạn tin.',
    'The facts for the message could not be loaded.',
    '无法加载消息所需数据。',
  ],
  [
    'mauTin.none',
    'Chưa đủ dữ liệu để soạn tin cho em này.',
    'Not enough is known yet to write a message.',
    '数据不足，暂时无法生成消息。',
  ],
  [
    'mauTin.logged',
    'Đã gửi tin mẫu: {{template}}',
    'Sent template: {{template}}',
    '已发送模板消息：{{template}}',
  ],
  ['mauTin.name.tien_bo', 'Tiến bộ của con', 'Progress', '学习进步'],
  ['mauTin.name.hoc_phi', 'Học phí', 'Tuition', '学费'],
  ['mauTin.name.vang', 'Hỏi thăm khi vắng', 'Absence', '缺课问候'],
  [
    'mauTin.name.hoc_thu_mai',
    'Nhắc học thử ngày mai',
    'Trial tomorrow',
    '明天试听提醒',
  ],
  [
    'mauTin.name.sau_hoc_thu',
    'Sau buổi học thử',
    'After the trial',
    '试听后回访',
  ],
  ['mauTin.name.bao_luu', 'Bảo lưu sắp hết', 'Freeze ending', '保留即将到期'],
  [
    'mauTin.group',
    'Chép tin báo cho nhóm cơ sở',
    'Copy the notice for the branch group',
    '复制分校群通知',
  ],
];
