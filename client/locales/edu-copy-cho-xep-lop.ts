/**
 * NocoEdu wording for the waiting list (L4-3). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_CHO_XEP_LOP_ROWS: readonly Row[] = [
  ['nav.choXepLop', 'Chờ xếp lớp', 'Waiting list', '等待分班'],
  ['choXepLop.title', 'Danh sách chờ xếp lớp', 'Waiting list', '等待分班名单'],
  [
    'choXepLop.description',
    '"Chờ xếp lớp" chính là danh sách chờ: xem theo cơ sở và trình độ, biết nguồn và ngày vào chờ, xếp lớp ngay từ đây. Chưa thu cọc.',
    '"Waiting for a class" is the waiting list: by branch and level, with the source and the day, and a class can be given from here. No deposit yet.',
    '“等待分班”即等待名单：按校区和水平查看，了解来源和加入日期，可直接在此分班。尚未收取定金。',
  ],
  [
    'choXepLop.add',
    'Thêm vào danh sách chờ',
    'Add to the list',
    '加入等待名单',
  ],
  [
    'choXepLop.addTitle',
    'Thêm học viên vào danh sách chờ',
    'Add a student to the waiting list',
    '将学员加入等待名单',
  ],
  [
    'choXepLop.addHint',
    'Học viên đang học trong một lớp thì không đưa vào danh sách chờ. Nhập mã (id) của học viên.',
    'A student learning in a class is not put on the list. Enter the id of the student.',
    '正在班级学习的学员不能加入名单。请输入学员编号。',
  ],
  ['choXepLop.studentId', 'Mã học viên (id)', 'Student id', '学员编号'],
  ['choXepLop.branch', 'Cơ sở', 'Branch', '校区'],
  ['choXepLop.level', 'Trình độ', 'Level', '水平'],
  ['choXepLop.all', 'Tất cả', 'All', '全部'],
  ['choXepLop.student', 'Học viên', 'Student', '学员'],
  ['choXepLop.source', 'Nguồn', 'Source', '来源'],
  ['choXepLop.since', 'Vào chờ từ', 'Waiting since', '加入日期'],
  ['choXepLop.note', 'Ghi chú', 'Note', '备注'],
  ['choXepLop.unknown', 'Không rõ', 'Unknown', '未知'],
  ['choXepLop.sources.nhap_tay', 'Nhập tay', 'Entered by hand', '手动录入'],
  [
    'choXepLop.sources.lead_chot',
    'Lead chốt từ NocoCRM',
    'Lead closed in NocoCRM',
    'NocoCRM 成交线索',
  ],
  [
    'choXepLop.sources.quay_lai_sau_nghi',
    'Quay lại sau khi nghỉ',
    'Back after leaving',
    '离开后返回',
  ],
  ['choXepLop.place', 'Xếp lớp', 'Place in a class', '分班'],
  [
    'choXepLop.placeTitle',
    'Xếp lớp cho {{name}}',
    'Place {{name}} in a class',
    '为 {{name}} 分班',
  ],
  [
    'choXepLop.placeHint',
    'Chỉ các lớp cùng cơ sở với học viên.',
    'Only the classes of the same branch as the student.',
    '仅限与学员同一校区的班级。',
  ],
  ['choXepLop.class', 'Lớp', 'Class', '班级'],
  [
    'choXepLop.empty',
    'Chưa có ai trong danh sách chờ.',
    'Nobody is waiting.',
    '暂无等待分班的学员。',
  ],
];
