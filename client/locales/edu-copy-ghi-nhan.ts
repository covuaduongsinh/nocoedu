/**
 * NocoEdu wording for the recognised revenue and the unearned tuition reports (D1-04b). Same shape as
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_GHI_NHAN_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  [
    'baoCao.k.doanhThuGhiNhan',
    'Doanh thu ghi nhận theo buổi dạy',
    'Revenue recognised by sessions taught',
    '按已授课时确认的收入',
  ],
  [
    'baoCao.k.hocPhiChuaDay',
    'Học phí đã thu chưa dạy',
    'Tuition collected, not yet taught',
    '已收未授课学费',
  ],
  ['baoCao.groupByLabel', 'Chia theo', 'Group by', '分组方式'],
  ['baoCao.group.coSo', 'Cơ sở', 'Branch', '分校'],
  ['baoCao.group.lop', 'Lớp', 'Class', '班级'],
  ['baoCao.group.hlv', 'Huấn luyện viên', 'Coach', '教练'],
  ['baoCao.col.nhom', 'Nhóm', 'Group', '分组'],
  [
    'baoCao.col.ghiNhan',
    'Doanh thu ghi nhận (đồng)',
    'Recognised revenue (VND)',
    '确认收入（越南盾）',
  ],
  ['baoCao.col.soBuoi', 'Số buổi dạy', 'Sessions taught', '授课节数'],
  [
    'baoCao.col.soBuoiChuaCoGia',
    'Buổi chưa có giá',
    'Sessions without a price',
    '无单价课节',
  ],
  ['baoCao.col.soGoi', 'Số gói', 'Packages', '课时包数'],
  [
    'baoCao.col.nghiaVu',
    'Còn nghĩa vụ dạy (đồng)',
    'Still owed in teaching (VND)',
    '待授课义务（越南盾）',
  ],
  [
    'baoCao.ghiNhanDefinitions',
    'Mỗi buổi học được định giá theo đợt thu của gói: học phí của đợt chia đều cho số buổi của đợt, phần dư (đồng lẻ) dồn vào các buổi đầu. Doanh thu ghi nhận của một tháng là tổng giá các buổi đã dạy trong tháng, chia theo cơ sở của buổi học. Gói chưa có giá (nhập từ Lark) có buổi nhưng chưa có tiền: đếm ở cột "Buổi chưa có giá", không cộng vào doanh thu. Doanh thu thu tiền (báo cáo Doanh thu) không đổi.',
    'Each session is priced by the instalment of its package: the tuition of the instalment divided by its sessions, the remainder (odd dong) on the first sessions. The recognised revenue of a month is the price of the sessions taught in it, split by the branch of the session. A package without a price (imported from Lark) has sessions but no money: it is counted in "Sessions without a price" and left out of the revenue. The cash revenue (Revenue report) is unchanged.',
    '每节课按所属收费期定价：该期学费平均分配到该期课节，余数（零头）归前几节。某月确认收入为当月已授课节的价格之和，按课节所属校区划分。无单价的课时包（从 Lark 导入）有课节无金额：计入“无单价课节”，不计入收入。收款收入（收入报表）不变。',
  ],
  [
    'baoCao.hocPhiChuaDayDefinitions',
    'Còn nghĩa vụ dạy của một gói = tiền đã thu đến ngày chọn trừ giá các buổi đã dạy đến ngày đó, không âm và không vượt số đã thu. Lấy "Đến ngày" làm mốc; để trống là hôm nay. Chỉ gói đã thu tiền.',
    'Still owed on a package = the money collected up to the chosen day less the price of the sessions taught up to it, never below zero and never above what was collected. "To date" is the day; empty is today. Only packages with money collected.',
    '某课时包待授课义务 = 截至所选日期已收款减去已授课节价格，不为负且不超过已收款。以“截止日期”为准；留空为今天。仅含已收款的课时包。',
  ],
];
