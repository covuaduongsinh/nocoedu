/**
 * NocoEdu wording for the retention report (D1-03a). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_KPI_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  [
    'baoCao.k.kpiGiuChan',
    'Giữ chân theo tháng',
    'Retention by month',
    '按月留存',
  ],
  ['baoCao.col.dangHoc', 'Đang học', 'Active', '在读'],
  ['baoCao.col.moi', 'Mới', 'New', '新增'],
  ['baoCao.col.roi', 'Rời', 'Left', '流失'],
  ['baoCao.col.chuaChot', 'Chưa chốt', 'Not settled', '未确定'],
  ['baoCao.col.giuChan', 'Giữ chân (%)', 'Retention (%)', '留存率 (%)'],
  [
    'baoCao.kpiGiuChanChart',
    'Tỉ lệ giữ chân theo tháng, tất cả cơ sở',
    'Retention by month, all branches',
    '各月留存率（全部校区）',
  ],
  [
    'baoCao.kpiDefinitions',
    'Đang học: có ít nhất một buổi có mặt trong tháng (học thử và buổi tặng không tính). Mới: buổi có mặt đầu tiên rơi vào tháng; tháng đầu có dữ liệu để trống. Rời: buổi có mặt cuối của tháng không có buổi nào trong 30 ngày sau; chưa đủ 30 ngày thì ghi "Chưa chốt". Giữ chân: số học viên học cả tháng trước và tháng này, chia cho số đang học tháng trước. Chia theo cơ sở của buổi học.',
    'Active: at least one session attended in the month (trials and gifted sessions do not count). New: the first session falls in the month; the first month with data is left blank. Left: the last session of the month is followed by none in the next 30 days; fewer than 30 days gives "Not settled". Retention: students who attended both last month and this month, over those active last month. Split by the branch of the session.',
    '在读：当月至少出勤一节（试听与赠课不计）。新增：首节出勤落在当月；有数据的第一个月留空。流失：当月最后一节之后 30 天内无出勤；不足 30 天则记为“未确定”。留存：上月与本月都出勤的学员数除以上月在读人数。按课节所属校区划分。',
  ],
];
