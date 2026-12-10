/**
 * NocoEdu wording for the care KPI report (D2-13). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_KPI_CHAM_SOC_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  ['baoCao.k.kpiChamSoc', 'KPI chăm sóc', 'Care KPIs', '跟进指标'],
  ['baoCao.col.nguoi', 'Người làm', 'Staff', '员工'],
  ['baoCao.col.soDi', 'Tương tác đi', 'Outgoing talks', '主动联系次数'],
  ['baoCao.col.tiLeKetNoi', 'Kết nối (%)', 'Got through (%)', '接通率 (%)'],
  [
    'baoCao.col.lienHeTong',
    'Liên hệ mới đến hạn',
    'New contacts due',
    '到期新线索',
  ],
  ['baoCao.col.lienHeDungHan', 'Gọi đúng hạn', 'Called on time', '按时联系'],
  ['baoCao.col.tiLeSla', 'Đúng hạn (%)', 'On time (%)', '按时率 (%)'],
  ['baoCao.col.csat', 'Hài lòng (1-5)', 'Satisfaction (1-5)', '满意度 (1-5)'],
  ['baoCao.col.csatSo', 'Lượt chấm', 'Ratings', '评分次数'],
  ['baoCao.col.winBack', 'Học viên quay lại', 'Students won back', '挽回学员'],
  [
    'baoCao.kpiChamSocDefinitions',
    'Mặc định 8 tuần gần nhất. Tương tác đi: lượt trung tâm chủ động liên hệ. Kết nối: tỉ lệ liên lạc được. Đúng hạn: liên hệ mới được gọi lần đầu trước hết ngày hôm sau, ghi cho người gọi đầu tiên; liên hệ chưa ai gọi ghi ở dòng "Chưa ai gọi". Quay lại: học viên nghỉ rồi đi học lại, ghi cho người gọi gần nhất trong 60 ngày trước đó. Ô trống nghĩa là bạn không có quyền xem nguồn số liệu hoặc không có dữ liệu.',
    'The last 8 weeks by default. Outgoing talks: contacts the center started. Got through: the share that reached the family. On time: a new contact first called before the end of the next day, credited to the first caller; contacts nobody called are in the "nobody called" row. Won back: a student who left and returned, credited to the last caller within the 60 days before. An empty cell means you may not read the source or there is no data.',
    '默认最近 8 周。主动联系：中心发起的联系。接通率：联系到家长的比例。按时：新线索在次日结束前完成首次联系，记给首个联系人；无人联系的记在“无人联系”行。挽回：退出后复学的学员，记给复学前 60 天内最后联系的人。空白表示无权查看来源或没有数据。',
  ],
];
