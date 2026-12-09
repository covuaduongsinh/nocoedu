/**
 * NocoEdu wording for the "data to complete" report (D1-12) and its tile on the home page. Same shape as
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_DU_LIEU_THIEU_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  [
    'baoCao.k.duLieuThieu',
    'Dữ liệu cần hoàn thiện',
    'Data to complete',
    '待完善数据',
  ],
  [
    'duLieuThieu.thieuPhuHuynhSdt',
    'Học viên đang học chưa có phụ huynh có số điện thoại',
    'Active students with no parent phone number',
    '在读学员缺少家长电话',
  ],
  [
    'duLieuThieu.hint.thieuPhuHuynhSdt',
    'Thêm phụ huynh và số điện thoại ở hồ sơ học viên.',
    'Add a parent and a phone number on the student profile.',
    '请在学员档案中添加家长及电话。',
  ],
  [
    'duLieuThieu.choXepLop',
    'Học viên chờ xếp lớp',
    'Students waiting for a class',
    '待分班学员',
  ],
  [
    'duLieuThieu.hint.choXepLop',
    'Hệ thống chưa lưu ngày vào trạng thái này nên chưa lọc được theo số ngày chờ.',
    'The date a student entered this status is not stored, so the waiting time cannot be filtered yet.',
    '系统未记录进入该状态的日期，暂无法按等待天数筛选。',
  ],
  [
    'duLieuThieu.goiGiaBang0',
    'Gói buổi có giá 0 hoặc chưa rõ tiền',
    'Packages priced 0 or with no clear amount',
    '价格为 0 或金额不明的课时包',
  ],
  [
    'duLieuThieu.hint.goiGiaBang0',
    'Mở học viên để kiểm tra lại gói đã bán.',
    'Open the student to check the package that was sold.',
    '打开学员以核对已售课时包。',
  ],
  [
    'duLieuThieu.thanhToanKhongGoi',
    'Khoản thanh toán không gắn gói',
    'Payments with no package',
    '未关联课时包的付款',
  ],
  [
    'duLieuThieu.hint.thanhToanKhongGoi',
    'Mở học viên để gắn khoản thu vào đúng gói.',
    'Open the student to attach the payment to its package.',
    '打开学员，将付款关联到对应课时包。',
  ],
  [
    'duLieuThieu.soDuAmChuaBao',
    'Học viên vượt gói chưa có phiếu báo',
    'Students over their package with no notice',
    '超出课时包且无通知单的学员',
  ],
  [
    'duLieuThieu.hint.soDuAmChuaBao',
    'Báo phụ huynh ở trang Học phí, tab Cần thu.',
    'Tell the parent on the Tuition page, "To collect" tab.',
    '请在学费页“待收”标签中通知家长。',
  ],
  [
    'duLieuThieu.sdtDungChung',
    'Một số điện thoại dùng cho nhiều học viên',
    'One phone number used for several students',
    '一个电话号码对应多名学员',
  ],
  [
    'duLieuThieu.hint.sdtDungChung',
    'Số được che, chỉ hiện 3 số cuối và số học viên. Rà xong nhóm này trước khi mở cổng phụ huynh.',
    'The number is masked: the last 3 digits and how many students. Review this group before the parent portal opens.',
    '号码已遮挡，仅显示后三位及学员人数。开放家长门户前须先核对。',
  ],
  [
    'duLieuThieu.khongLienHeChinh',
    'Học viên đang học chưa có liên hệ chính',
    'Active students with no main contact',
    '在读学员缺少主要联系人',
  ],
  [
    'duLieuThieu.hint.khongLienHeChinh',
    'Chọn một phụ huynh làm liên hệ chính ở hồ sơ học viên.',
    'Choose a parent as the main contact on the student profile.',
    '请在学员档案中指定一位家长为主要联系人。',
  ],
  [
    'duLieuThieu.phuHuynhChuaLienKet',
    'Phụ huynh chưa liên kết học viên',
    'Parents not linked to a student',
    '未关联学员的家长',
  ],
  [
    'duLieuThieu.hint.phuHuynhChuaLienKet',
    'Liên kết với học viên hoặc xóa nếu nhập thừa. Nhóm này ẩn khi lọc theo cơ sở.',
    'Link to a student, or remove if entered by mistake. Hidden when filtering by branch.',
    '请关联学员，若为多余录入则删除。按校区筛选时隐藏此组。',
  ],
  [
    'duLieuThieu.more',
    'Và {{count}} dòng nữa',
    'And {{count}} more',
    '另有 {{count}} 条',
  ],
  [
    'homNay.dataGaps',
    'Dữ liệu cần hoàn thiện',
    'Data to complete',
    '待完善数据',
  ],
  [
    'homNay.dataGapsHint',
    'Mở báo cáo để xem từng nhóm',
    'Open the report for each group',
    '打开报表查看各组',
  ],
];
