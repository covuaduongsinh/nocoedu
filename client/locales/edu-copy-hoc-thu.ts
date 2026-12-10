/**
 * NocoEdu wording for trial lessons (D2-02a). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_HOC_THU_ROWS: readonly Row[] = [
  ['status.hen_hoc_thu', 'Hẹn học thử', 'Trial booked', '已约试课'],
  ['tuyenSinh.board.hen_hoc_thu', 'Hẹn học thử', 'Trial booked', '已约试课'],
  ['hocThu.book', 'Hẹn học thử', 'Book a trial', '预约试课'],
  [
    'hocThu.bookTitle',
    'Hẹn học thử cho con của {{name}}',
    'Book a trial for the child of {{name}}',
    '为{{name}}的孩子预约试课',
  ],
  [
    'hocThu.bookHint',
    'Phụ huynh và số điện thoại lấy từ liên hệ. Chỉ hỏi tên và năm sinh của con.',
    'The parent and the phone come from the contact. Only the name and the birth year of the child are asked.',
    '家长和电话取自联系人。只需填写孩子的姓名和出生年份。',
  ],
  [
    'hocThu.rebookHint',
    'Con đã có hồ sơ học thử. Chọn lớp và ngày mới.',
    'The child already has a trial file. Choose the class and the new day.',
    '孩子已有试课档案。请选择班级和新日期。',
  ],
  ['hocThu.childName', 'Họ tên con', 'Name of the child', '孩子姓名'],
  ['hocThu.birthYear', 'Năm sinh', 'Birth year', '出生年份'],
  ['hocThu.class', 'Lớp học thử', 'Class to try', '试课班级'],
  ['hocThu.date', 'Ngày học thử', 'Day of the trial', '试课日期'],
  ['hocThu.time', 'Khung giờ', 'Time', '时间段'],
  [
    'hocThu.noTime',
    'Lớp không có lịch ngày này',
    'The class has no slot on this day',
    '该班当天没有课',
  ],
  [
    'hocThu.consent',
    'Phụ huynh đồng ý cho CLB lưu họ tên và năm sinh của con để dạy học.',
    'The parent agrees that the club keeps the name and birth year of the child to teach him.',
    '家长同意俱乐部保存孩子的姓名和出生年份用于教学。',
  ],
  ['hocThu.file', 'Hồ sơ học viên', 'Student file', '学员档案'],
  ['hocThu.enrol', 'Bắt đầu học', 'Start studying', '开始上课'],
  [
    'hocThu.enrolHint',
    'Chuyển con sang Đang học và đóng liên hệ là Đã chốt. Chưa bán gói buổi: bán ở trang Học phí.',
    'Moves the child to Studying and closes the contact as Enrolled. No package is sold: sell it on the Tuition page.',
    '将孩子转为在读，并把联系人标记为已报名。未出售课包：请在学费页面办理。',
  ],
  ['hocThu.tag', 'Học thử', 'Trial', '试课'],
  [
    'hocThu.anonymise',
    'Trẻ học thử không đăng ký quá một năm cũng được ẩn tên.',
    'Children who tried and did not enrol more than a year ago also lose their name.',
    '超过一年未报名的试课儿童姓名也会被隐藏。',
  ],
  [
    'errors.EDU_CLASS_OTHER_BRANCH',
    'Lớp phải cùng cơ sở.',
    'The class must be of the same branch.',
    '班级必须属于同一校区。',
  ],
  [
    'errors.EDU_TRIAL_DATE_PAST',
    'Chọn hôm nay hoặc một ngày sau.',
    'Choose today or a later day.',
    '请选择今天或以后的日期。',
  ],
  [
    'errors.EDU_CONTACT_CLOSED',
    'Liên hệ này đã đóng. Hãy mở lại trước.',
    'This contact is closed. Reopen it first.',
    '该联系人已关闭，请先重新打开。',
  ],
  [
    'errors.EDU_CLASS_CLOSED',
    'Lớp này đã đóng.',
    'This class is closed.',
    '该班级已关闭。',
  ],
  [
    'errors.EDU_TRIAL_ON_HOLIDAY',
    'CLB nghỉ ngày này.',
    'The club is closed that day.',
    '俱乐部当天休息。',
  ],
  [
    'errors.EDU_NOT_TRIAL',
    'Con không còn là học viên học thử.',
    'This child is no longer a trial student.',
    '该孩子已不是试课学员。',
  ],
  [
    'errors.EDU_TRIAL_CHILD_REQUIRED',
    'Nhập họ tên và năm sinh của con.',
    'Give the name and the birth year of the child.',
    '请填写孩子的姓名和出生年份。',
  ],
  [
    'errors.EDU_TRIAL_ALREADY_MARKED',
    'Buổi này đã điểm danh.',
    'The register of this lesson has already been taken.',
    '该课已点名。',
  ],
];
