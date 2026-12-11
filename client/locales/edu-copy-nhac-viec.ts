/**
 * NocoEdu wording for the reminder rules (D2-08). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_NHAC_VIEC_ROWS: readonly Row[] = [
  ['nav.nhacViec', 'Nhắc việc', 'Reminders', '提醒'],
  [
    'nhacViec.navDescription',
    'Bật, tắt nhắc việc và chọn mốc ngày gửi.',
    'Turn reminders on or off and pick the days they go out.',
    '开启或关闭提醒，并选择发送的日期。',
  ],
  ['nhacViec.title', 'Nhắc việc', 'Reminders', '提醒'],
  [
    'nhacViec.description',
    'Quản trị tự bật, tắt từng loại nhắc và chọn mốc ngày, không cần nhờ lập trình viên. Thông báo chỉ mang số đếm, không có tên hay số điện thoại.',
    'The administrator turns each reminder on or off and picks the days, without a developer. A notification carries counts only, never a name or a phone.',
    '管理员可自行开启或关闭每种提醒并选择日期，无需开发人员。通知只含数量，不含姓名或电话。',
  ],
  [
    'nhacViec.loadError',
    'Không tải được luật nhắc việc.',
    'The reminder rules could not be loaded.',
    '无法加载提醒规则。',
  ],
  [
    'nhacViec.loai.tuyen_sinh.title',
    'Liên hệ tuyển sinh đến hạn gọi lại',
    'Admissions follow-ups due',
    '到期的招生回访',
  ],
  [
    'nhacViec.loai.tuyen_sinh.hint',
    'Gửi 08:00 mỗi ngày cho liên hệ còn mở có ngày nhắc.',
    'Sent at 08:00 every day for open contacts with a reminder day.',
    '每天 08:00 发送，针对仍在跟进且设有提醒日期的联系人。',
  ],
  [
    'nhacViec.loai.hoc_phi.title',
    'Học viên cần thu học phí',
    'Students due for tuition',
    '需要收学费的学员',
  ],
  [
    'nhacViec.loai.hoc_phi.hint',
    'Gửi 08:30 mỗi ngày khi học viên còn ít buổi hoặc nợ buổi.',
    'Sent at 08:30 every day when a student has few sessions left or owes some.',
    '每天 08:30 发送，当学员剩余课时很少或已欠课时。',
  ],
  [
    'nhacViec.loai.sinh_nhat.title',
    'Sinh nhật học viên',
    'Student birthdays',
    '学员生日',
  ],
  [
    'nhacViec.loai.sinh_nhat.hint',
    'Gửi 07:00 mỗi ngày: tên gọi và lớp của học viên đang học, không có năm sinh. Mốc 1 là báo trước một ngày.',
    'Sent at 07:00 every day: call name and class of students who are studying, no birth year. A day of 1 tells one day ahead.',
    '每天 07:00 发送：在读学员的称呼和班级，不含出生年份。设为 1 表示提前一天提醒。',
  ],
  [
    'nhacViec.loai.phan_anh.title',
    'Phản ánh quá hạn xử lý',
    'Complaints past their deadline',
    '超过处理期限的投诉',
  ],
  [
    'nhacViec.loai.phan_anh.hint',
    'Gửi 08:15 mỗi ngày khi có phản ánh chưa giải quyết đã quá hạn. Chỉ có số đếm.',
    'Sent at 08:15 every day while a complaint is unresolved past its deadline. Counts only.',
    '每天 08:15 发送，当有投诉超过期限仍未解决时。仅含数量。',
  ],
  [
    'nhacViec.loai.diem_danh_quen.title',
    'Buổi chưa điểm danh (gửi huấn luyện viên)',
    'Unmarked sessions (to coaches)',
    '未点名课程（发给教练）',
  ],
  [
    'nhacViec.loai.diem_danh_quen.hint',
    'Gửi 21:00 mỗi ngày cho từng huấn luyện viên còn buổi kết thúc hơn 2 giờ mà chưa điểm danh. Chỉ có số buổi.',
    'Sent at 21:00 every day to each coach with a session that ended over 2 hours ago and is not marked. The count only.',
    '每天 21:00 发给仍有下课超过 2 小时未点名课程的教练。仅含数量。',
  ],
  [
    'nhacViec.loai.tin_thu_hai.title',
    'Tin tổng hợp sáng thứ Hai',
    'Monday morning summary',
    '周一早间汇总',
  ],
  [
    'nhacViec.loai.tin_thu_hai.hint',
    'Gửi 08:00 thứ Hai: số em học thật, ngừng đến, chưa học buổi nào, bảo lưu; buổi chưa điểm danh; két chưa đếm. Không có tiền, không có tên.',
    'Sent Mondays at 08:00: students attending, stopped, never attended and on hold; unmarked sessions; cash not counted. No money, no names.',
    '每周一 08:00 发送：在读、停课、从未上课与暂停学员数；未点名课程；未盘点现金。不含金额与姓名。',
  ],
  [
    'sinhNhat.title',
    'Sinh nhật trong 7 ngày tới',
    'Birthdays in the next 7 days',
    '未来 7 天的生日',
  ],
  ['sinhNhat.today', 'Hôm nay', 'Today', '今天'],
  [
    'nhacViec.isDefault',
    '(đang dùng mặc định)',
    '(using the default)',
    '（使用默认值）',
  ],
  ['nhacViec.on', 'Bật', 'On', '开启'],
  [
    'nhacViec.days',
    'Mốc ngày trước hạn',
    'Days before the due day',
    '到期前的天数',
  ],
  [
    'nhacViec.daysHint',
    'Các số cách nhau bằng dấu phẩy, từ 0 đến {{max}}, tối đa {{count}} mốc. 0 là đúng ngày đến hạn và các ngày sau đó; ví dụ 1,0 gửi hôm trước và đúng ngày.',
    'Numbers separated by commas, 0 to {{max}}, at most {{count}}. 0 is the due day and every day after; for example 1,0 sends the day before and the day itself.',
    '用逗号分隔的数字，范围 0 到 {{max}}，最多 {{count}} 个。0 表示到期当天及之后；例如 1,0 表示前一天和当天都发送。',
  ],
  ['nhacViec.recipients', 'Người nhận', 'Recipients', '接收人'],
  [
    'nhacViec.recipientsHint',
    'Quản lý của từng cơ sở và Quản trị hệ thống luôn được báo thêm theo cơ sở.',
    'The managers of each branch and the system administrator are always told for their branch.',
    '各校区的负责人和系统管理员始终会收到本校区的提醒。',
  ],
  ['nhacViec.who.edu_quan_tri', 'Quản trị', 'Administrator', '管理员'],
  ['nhacViec.who.edu_ke_toan', 'Kế toán', 'Accountant', '会计'],
  [
    'nhacViec.who.edu_quan_ly_co_so',
    'Quản lý cơ sở',
    'Branch managers',
    '校区负责人',
  ],
  ['nhacViec.preview', 'Xem trước hôm nay', 'Preview today', '预览今天'],
  [
    'nhacViec.previewTitle',
    'Hôm nay sẽ gửi (chỉ số đếm, chưa gửi gì)',
    'Today it would send (counts only, nothing is sent)',
    '今天将发送（仅数量，尚未发送）',
  ],
  [
    'nhacViec.previewToday',
    'Đúng hạn và quá hạn',
    'Due and overdue',
    '到期及逾期',
  ],
  [
    'nhacViec.previewIn',
    'Còn {{count}} ngày',
    'In {{count}} day(s)',
    '还有 {{count}} 天',
  ],
  ['nhacViec.previewNone', 'Không có', 'Nothing', '无'],
  ['nhacViec.saved', 'Đã lưu.', 'Saved.', '已保存。'],
];
