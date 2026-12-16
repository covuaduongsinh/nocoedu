/**
 * NocoEdu wording for the deeper admissions reports (G4, M08 and M11). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_TUYEN_SINH_SAU_ROWS: readonly Row[] = [
  [
    'baoCao.k.tuyenSinhThoiGianChot',
    'Thời gian từ liên hệ tới học viên',
    'Time from contact to student',
    '从咨询到学员的时间',
  ],
  [
    'baoCao.k.tuyenSinhTonDong',
    'Liên hệ tồn theo giai đoạn',
    'Open contacts by stage',
    '各阶段未结咨询',
  ],
  [
    'baoCao.k.tuyenSinhTaiViec',
    'Tải việc tuyển sinh theo người',
    'Admissions workload by person',
    '各人招生工作量',
  ],
  [
    'baoCao.tuyenSinhThoiGianChotDefinitions',
    'Mỗi dòng là các liên hệ đến trong một tháng, theo cơ sở. "Số ngày trung bình" tính từ ngày liên hệ đến tới ngày có học viên đầu tiên cho liên hệ đó (đặt học thử hoặc đăng ký). Liên hệ đã đăng ký nhưng không có ngày này (nhập từ trước) được đếm ở "Không rõ ngày" và không đưa vào số trung bình.',
    'A row is the contacts of one month, by branch. "Average days" runs from the day the contact arrived to the day the first student was made for it (a trial booked or an enrolment). An enrolled contact without that day (imported earlier) is counted under "Unknown day" and left out of the average.',
    '每行是某月按校区统计的咨询。“平均天数”从咨询到达之日算到为其建立首位学员之日（预约试课或报名）。已报名但没有该日期（早前导入）的咨询计入“日期不明”，不计入平均值。',
  ],
  [
    'baoCao.tuyenSinhTonDongDefinitions',
    'Chỉ tính liên hệ còn mở, tới hôm nay. Giai đoạn là bước xa nhất đã đạt: mới, đã liên hệ, đã hẹn học thử, đã đến học thử. Tuổi là số ngày kể từ ngày liên hệ đến.',
    'Open contacts only, as of today. The stage is the furthest step reached: new, contacted, trial booked, came to try. Age is the days since the contact arrived.',
    '仅统计未结咨询，截至今天。阶段为已达到的最远一步：新建、已联系、已约试课、已到试课。账龄为咨询到达后的天数。',
  ],
  [
    'baoCao.tuyenSinhTaiViecDefinitions',
    'Mỗi dòng là một người phụ trách: số liên hệ còn mở họ đang phụ trách, số việc đang mở giao cho họ về các liên hệ đó, và số việc quá hạn. "Chưa ai phụ trách" là việc và liên hệ chưa có người nhận.',
    'A row is one person in charge: the open contacts they handle, the open tasks given to them about those contacts, and how many are late. "Nobody in charge" is work nobody has taken.',
    '每行是一位负责人：其负责的未结咨询、分配给其的相关未完成任务数，以及逾期数。“无人负责”表示尚无人认领的工作。',
  ],
  ['baoCao.col.lienHe', 'Liên hệ mới', 'New contacts', '新咨询'],
  ['baoCao.col.daChuyenDoi', 'Đã có học viên', 'Became students', '已有学员'],
  [
    'baoCao.col.trungBinhNgay',
    'Số ngày trung bình',
    'Average days',
    '平均天数',
  ],
  ['baoCao.col.khongRo', 'Không rõ ngày', 'Unknown day', '日期不明'],
  ['baoCao.col.giaiDoan', 'Giai đoạn', 'Stage', '阶段'],
  ['baoCao.col.d0_7', '0–7 ngày', '0–7 days', '0–7天'],
  ['baoCao.col.d8_30', '8–30 ngày', '8–30 days', '8–30天'],
  ['baoCao.col.d31_90', '31–90 ngày', '31–90 days', '31–90天'],
  ['baoCao.col.d91', 'Từ 91 ngày', '91 days or more', '91天以上'],
  [
    'baoCao.col.lienHeDangPhuTrach',
    'Liên hệ đang phụ trách',
    'Contacts in charge',
    '负责的咨询',
  ],
  ['baoCao.col.tongLienHe', 'Tổng', 'Total', '合计'],
  ['baoCao.col.nguoiPhuTrach', 'Người phụ trách', 'Person in charge', '负责人'],
  ['baoCao.col.viecMo', 'Việc đang mở', 'Open tasks', '未完成任务'],
  ['baoCao.col.viecQuaHan', 'Việc quá hạn', 'Late tasks', '逾期任务'],
];
