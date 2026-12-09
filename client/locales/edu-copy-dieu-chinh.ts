/**
 * NocoEdu wording for the manual adjustment of the sessions of a student (D1-01). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_DIEU_CHINH_ROWS: readonly Row[] = [
  ['dieuChinh.action', 'Điều chỉnh số buổi', 'Adjust sessions', '调整课时'],
  [
    'dieuChinh.title',
    'Điều chỉnh số buổi của học viên',
    'Adjust the sessions of the student',
    '调整学员课时',
  ],
  [
    'dieuChinh.hint',
    'Thêm hoặc trừ số buổi, kèm lý do. Dòng sổ được giữ lại; nếu nhầm, đảo bằng một dòng ngược dấu chứ không sửa. Số buổi có thể xuống dưới 0 (nợ buổi).',
    'Add or take sessions, with a reason. The ledger row stays; if it was a mistake, reverse it with a row of the opposite sign instead of editing. The balance may go below 0 (a session debt).',
    '增加或扣减课时并填写原因。账目行会保留；如有误，请用相反符号的一行冲销，而不是修改。课时可以低于 0（欠课）。',
  ],
  ['dieuChinh.change', 'Số buổi thay đổi', 'Change in sessions', '课时变动'],
  [
    'dieuChinh.changeHint',
    'Số dương để thêm, số âm để trừ; từ 1 đến 100.',
    'A positive number adds, a negative one takes; 1 to 100.',
    '正数为增加，负数为扣减；范围 1 到 100。',
  ],
  ['dieuChinh.kindLabel', 'Loại điều chỉnh', 'Kind', '调整类型'],
  ['dieuChinh.kinds.tang_buoi', 'Tặng buổi', 'Gift sessions', '赠送课时'],
  ['dieuChinh.kinds.sua_nham', 'Sửa nhầm', 'Fix a mistake', '更正错误'],
  [
    'dieuChinh.kinds.khop_lark',
    'Khớp bảng Lark',
    'Match the Lark sheet',
    '对齐 Lark 表',
  ],
  ['dieuChinh.kinds.khac', 'Khác', 'Other', '其他'],
  ['dieuChinh.reason', 'Lý do', 'Reason', '原因'],
  ['dieuChinh.submit', 'Ghi điều chỉnh', 'Record adjustment', '记录调整'],
  ['dieuChinh.reverse', 'Đảo', 'Reverse', '冲销'],
  [
    'dieuChinh.reverseTitle',
    'Đảo điều chỉnh này',
    'Reverse this adjustment',
    '冲销此调整',
  ],
  [
    'dieuChinh.reverseHint',
    'Ghi một dòng ngược dấu để số buổi về như trước. Mỗi điều chỉnh chỉ đảo được một lần.',
    'A row of the opposite sign is written so the balance returns to what it was. An adjustment is reversed once.',
    '写入一行相反符号的记录，使课时恢复原状。每次调整只能冲销一次。',
  ],
  ['dieuChinh.reverseSubmit', 'Đảo điều chỉnh', 'Reverse', '冲销'],
];
