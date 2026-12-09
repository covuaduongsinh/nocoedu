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
  ['baoCao.k.taiTuc', 'Tái tục theo tháng', 'Renewal by month', '按月续费'],
  ['baoCao.col.dungHet', 'Gói dùng hết', 'Packages used up', '用完的课时包'],
  ['baoCao.col.taiTuc', 'Tái tục', 'Renewed', '已续费'],
  ['baoCao.col.tiLe', 'Tái tục (%)', 'Renewal (%)', '续费率 (%)'],
  [
    'baoCao.taiTucChart',
    'Tỉ lệ tái tục theo tháng, tất cả cơ sở',
    'Renewal rate by month, all branches',
    '各月续费率（全部校区）',
  ],
  [
    'baoCao.renewalBeside',
    'Tái tục trong kỳ này: {{rate}}% ({{renewed}} trên {{settled}} gói đã chốt).',
    'Renewal in this period: {{rate}}% ({{renewed}} of {{settled}} settled packages).',
    '本期续费率：{{rate}}%（{{settled}} 个已确定课时包中有 {{renewed}} 个续费）。',
  ],
  [
    'baoCao.taiTucDefinitions',
    'Gói dùng hết: gói đã mua còn hiệu lực mà các buổi đã trừ hết theo thứ tự mua; tính vào tháng của buổi cuối. Gói chuyển số dư từ Lark, gói điều chỉnh và gói đã hủy không tính. Tái tục: học viên mua gói kế tiếp chậm nhất 30 ngày sau buổi cuối (mua trước khi hết buổi cũng tính). Các đợt thu của một gói là một gói. Chưa chốt: chưa tái tục và chưa đủ 30 ngày; chưa tính vào tỉ lệ. Tỉ lệ = tái tục chia cho (gói dùng hết trừ chưa chốt). Chia theo cơ sở của lớp ở buổi cuối.',
    'Packages used up: bought packages in effect whose sessions were all deducted, first in first out; counted in the month of the last session. Packages carried over from Lark, manual adjustments and cancelled packages do not count. Renewed: the student bought the next package within 30 days of the last session (buying before the sessions ran out counts). The instalments of one package are one package. Not settled: not renewed yet and fewer than 30 days passed; left out of the rate. Rate = renewed over (used up minus not settled). Split by the branch of the class of the last session.',
    '用完的课时包：仍有效的已购课时包，其课时已按先进先出全部扣完；计入最后一节所在月份。从 Lark 转入的余额包、手工调整包和已取消的包不计。续费：学员在最后一节后 30 天内购买下一个包（课时用完前购买也算）。同一课时包的分期收款算一个包。未确定：尚未续费且不足 30 天；不计入比率。比率 = 续费数 ÷（用完数 − 未确定）。按最后一节所属班级的校区划分。',
  ],
];
