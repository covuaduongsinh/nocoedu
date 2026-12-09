/**
 * NocoEdu wording for the work record of the coaches (L5-1). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_CHAM_CONG_ROWS: readonly Row[] = [
  [
    'chamCong.title',
    'Công giáo viên theo tháng',
    'Coach work by month',
    '教师月度工时',
  ],
  [
    'chamCong.hint',
    'Công tự tính từ các buổi đã điểm danh: buổi hoãn hoặc hủy không tính. Trợ giảng tính theo thù lao riêng; chỉnh tay phải có lý do.',
    'The work is worked out from the sessions whose register was taken: a postponed or cancelled session counts for nothing. An assistant is paid at their own rate; a manual change needs a reason.',
    '工时由已点名的课次自动计算：延期或取消的课次不计入。助教按单独的课酬计算；手动调整必须填写原因。',
  ],
  [
    'chamCong.beforeStart',
    'Tháng này nằm trước kỳ lương (từ {{month}}): chỉ xem tham khảo, không chỉnh công.',
    'This month is before the pay periods (from {{month}}): for reference only, no manual change.',
    '该月早于薪酬周期（自 {{month}} 起）：仅供参考，不可手动调整。',
  ],
  ['chamCong.chinh', 'Buổi dạy chính', 'Main sessions', '主教课次'],
  ['chamCong.troGiang', 'Buổi trợ giảng', 'Assistant sessions', '助教课次'],
  ['chamCong.chinhTay', 'Chỉnh tay', 'Manual', '手动调整'],
  ['chamCong.adjust', 'Chỉnh công', 'Adjust', '调整工时'],
  [
    'chamCong.adjustTitle',
    'Chỉnh công của {{name}}',
    'Adjust the work of {{name}}',
    '调整 {{name}} 的工时',
  ],
  [
    'chamCong.adjustHint',
    'Thêm hoặc bớt buổi, chọn lý do. Dòng được giữ lại với đơn giá hiện tại; nếu nhầm, đảo bằng một dòng ngược dấu chứ không sửa.',
    'Add or take sessions and choose a reason. The row stays at the current rate; if it was a mistake, reverse it with a row of the opposite sign instead of editing.',
    '增加或扣减课次并选择原因。该行以当前课酬保留；如有误，请用相反符号的一行冲销，而不是修改。',
  ],
  ['chamCong.adjustSubmit', 'Ghi', 'Record', '记录'],
  ['chamCong.soBuoi', 'Số buổi', 'Sessions', '课次'],
  [
    'chamCong.soBuoiHint',
    'Số dương để thêm, số âm để bớt; từ 1 đến 31.',
    'A positive number adds, a negative one takes; 1 to 31.',
    '正数为增加，负数为扣减；1 至 31。',
  ],
  ['chamCong.vaiTro', 'Vai trò', 'Role', '角色'],
  ['chamCong.reason', 'Lý do', 'Reason', '原因'],
  ['chamCong.note', 'Ghi chú', 'Note', '备注'],
  [
    'chamCong.noteRequired',
    'Chọn "Khác" thì phải ghi chú ít nhất 5 ký tự.',
    'The reason "Other" needs a note of at least 5 characters.',
    '选择“其他”时，备注至少 5 个字符。',
  ],
  [
    'chamCong.manualTitle',
    'Các dòng chỉnh tay trong tháng',
    'Manual rows of the month',
    '本月手动调整记录',
  ],
  ['chamCong.reverse', 'Đảo', 'Reverse', '冲销'],
  [
    'chamCong.reverseTitle',
    'Đảo dòng chỉnh tay',
    'Reverse a manual row',
    '冲销手动调整',
  ],
  [
    'chamCong.reverseHint',
    'Ghi một dòng ngược dấu với đơn giá của dòng gốc. Mỗi dòng chỉ đảo một lần.',
    'Writes a row of the opposite sign at the rate of the original. A row is reversed once.',
    '以原记录的课酬写入一条相反符号的记录。每条记录只能冲销一次。',
  ],
  ['chamCong.roles.chinh', 'Dạy chính', 'Main teacher', '主教'],
  ['chamCong.roles.tro_giang', 'Trợ giảng', 'Assistant', '助教'],
  ['chamCong.reasons.quen_cham', 'Quên chấm', 'Forgot to record', '漏记'],
  [
    'chamCong.reasons.giao_vien_nuoc_ngoai',
    'Giáo viên nước ngoài',
    'Foreign teacher',
    '外籍教师',
  ],
  ['chamCong.reasons.doi_soat', 'Đối soát', 'Reconciliation', '对账'],
  ['chamCong.reasons.khac', 'Khác', 'Other', '其他'],
];
