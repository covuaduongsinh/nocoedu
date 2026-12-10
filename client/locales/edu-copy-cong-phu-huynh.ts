/**
 * NocoEdu wording for the parent portal (D4-01a: the refusals of its routes; the pages come with D4-01b). Same shape as
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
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
];
