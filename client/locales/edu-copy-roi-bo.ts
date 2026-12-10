/**
 * NocoEdu wording for the leaving reports (D2-06). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_ROI_BO_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  [
    'baoCao.k.roiBo',
    'Nghỉ học theo lý do',
    'Students leaving, by reason',
    '按原因统计流失',
  ],
  [
    'baoCao.k.quayLai',
    'Đã nghỉ, cần gọi lại',
    'Stopped students to call back',
    '待挽回学员',
  ],
  ['baoCao.col.nghiHan', 'Nghỉ hẳn', 'Stopped', '退出'],
  ['baoCao.col.tamNghi', 'Tạm nghỉ', 'Paused', '暂停'],
  ['baoCao.col.daQuayLai', 'Đã quay lại', 'Came back', '已复学'],
  ['baoCao.col.ngayNghi', 'Ngày nghỉ', 'Stopped on', '退出日期'],
  ['baoCao.col.soNgayNghi', 'Số ngày nghỉ', 'Days away', '离开天数'],
  ['baoCao.col.ngayQuayLai', 'Ngày quay lại', 'Came back on', '复学日期'],
  [
    'baoCao.roiBoDefinitions',
    'Đếm theo tháng đổi trạng thái, từ lịch sử trạng thái. "Đã quay lại" là số lượt trong đó học viên đã đi học lại. Học viên nhập vào khi đã nghỉ sẵn không có lịch sử nên không được tính.',
    'Counted by the month the status changed, from the status history. "Came back" is how many of those students have returned. A student who was imported already stopped has no history and is not counted.',
    '按状态变更月份统计，数据来自状态记录。“已复学”指其中已回来上课的人次。导入时已退出的学员没有记录，不计入。',
  ],
  [
    'baoCao.quayLaiDefinitions',
    'Học viên nghỉ hẳn trong 90 ngày gần nhất (hoặc khoảng ngày đã chọn). Người chưa quay lại xếp trước, mới nghỉ nhất ở trên cùng.',
    'Students who stopped in the last 90 days, or in the days chosen. Those still away come first, the latest to stop at the top.',
    '最近 90 天（或所选日期内）退出的学员。尚未复学的排在前面，最近退出的在最上方。',
  ],
];
