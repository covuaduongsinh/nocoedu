/**
 * NocoEdu wording for the quick search (G3, M17). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_TIM_NHANH_ROWS: readonly Row[] = [
  ['timNhanh.nut', 'Tìm nhanh', 'Quick search', '快速搜索'],
  ['timNhanh.title', 'Tìm nhanh', 'Quick search', '快速搜索'],
  [
    'timNhanh.hint',
    'Gõ tên, mã hoặc số điện thoại (từ 3 chữ số). Chỉ hiện những gì Thầy/Cô được xem.',
    'Type a name, a code or a phone number (3 digits or more). You only see what you are allowed to see.',
    '输入姓名、编号或电话号码（至少3位数字）。只显示您有权查看的内容。',
  ],
  [
    'timNhanh.placeholder',
    'Tên, mã hoặc số điện thoại…',
    'Name, code or phone number…',
    '姓名、编号或电话号码…',
  ],
  [
    'timNhanh.tooShort',
    'Gõ ít nhất 2 ký tự.',
    'Type at least 2 characters.',
    '请至少输入2个字符。',
  ],
  ['timNhanh.empty', 'Không có kết quả.', 'No results.', '没有结果。'],
  [
    'timNhanh.error',
    'Không tìm được. Thử lại sau.',
    'The search failed. Try again later.',
    '搜索失败，请稍后重试。',
  ],
  [
    'timNhanh.nhom.lienHe',
    'Liên hệ tuyển sinh',
    'Admissions contacts',
    '招生联系人',
  ],
  ['timNhanh.nhom.phuHuynh', 'Phụ huynh', 'Parents', '家长'],
  ['timNhanh.nhom.hocVien', 'Học viên', 'Students', '学员'],
  ['timNhanh.nhom.lop', 'Lớp', 'Classes', '班级'],
  ['timNhanh.dienThoai', 'SĐT …{{tail}}', 'Phone …{{tail}}', '电话 …{{tail}}'],
];
