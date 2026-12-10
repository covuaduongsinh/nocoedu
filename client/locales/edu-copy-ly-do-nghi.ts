/**
 * NocoEdu wording for the reasons a student pauses or stops and for the status history (D2-06). Same shape as the rows
 * in `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_LY_DO_NGHI_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  ['lyDoNghi.label', 'Lý do', 'Reason', '原因'],
  ['lyDoNghi.ghiChu', 'Ghi chú thêm', 'More about it', '补充说明'],
  [
    'lyDoNghi.ghiChuHint',
    'Không bắt buộc, tối đa {{max}} ký tự.',
    'Optional, at most {{max}} characters.',
    '选填，最多 {{max}} 个字符。',
  ],
  ['lyDoNghi.hoc_phi', 'Học phí', 'Tuition', '学费'],
  [
    'lyDoNghi.lich_hoc',
    'Lịch học không phù hợp',
    'The schedule does not fit',
    '课时不合适',
  ],
  [
    'lyDoNghi.khong_tien_bo',
    'Cháu không tiến bộ',
    'No progress',
    '孩子没有进步',
  ],
  ['lyDoNghi.chuyen_cho_o', 'Chuyển chỗ ở', 'Moved away', '搬家'],
  ['lyDoNghi.suc_khoe', 'Sức khỏe', 'Health', '健康'],
  ['lyDoNghi.het_hung_thu', 'Cháu hết hứng thú', 'Lost interest', '失去兴趣'],
  [
    'lyDoNghi.chuyen_noi_khac',
    'Chuyển sang nơi khác',
    'Went to another club',
    '转到其他机构',
  ],
  [
    'lyDoNghi.khong_dang_ky_sau_hoc_thu',
    'Không đăng ký sau học thử',
    'Did not register after the trial',
    '试听后未报名',
  ],
  ['lyDoNghi.khac', 'Lý do khác', 'Another reason', '其他原因'],
  ['trangThaiLichSu.title', 'Lịch sử trạng thái', 'Status history', '状态记录'],
  [
    'trangThaiLichSu.empty',
    'Chưa có thay đổi trạng thái nào.',
    'No change of status yet.',
    '暂无状态变更。',
  ],
  [
    'trangThaiLichSu.loadError',
    'Không tải được lịch sử.',
    'The history could not be loaded.',
    '无法加载记录。',
  ],
  ['trangThaiLichSu.next', 'Trang sau', 'Next page', '下一页'],
  ['trangThaiLichSu.prev', 'Trang trước', 'Previous page', '上一页'],
  ['trangThaiLichSu.start', 'Bắt đầu', 'Started', '开始'],
  ['trangThaiLichSu.nguon.giao_dien', 'Giao diện', 'Screen', '界面'],
  ['trangThaiLichSu.nguon.nhap', 'Nhập tệp', 'Import', '导入'],
  ['trangThaiLichSu.nguon.lark', 'Lark', 'Lark', 'Lark'],
  ['trangThaiLichSu.nguon.he_thong', 'Hệ thống', 'System', '系统'],
  [
    'errors.EDU_USE_STOP_FLOW',
    'Học viên còn buổi hoặc đang bảo lưu nên chưa đổi sang "Đã nghỉ" ở đây. Vào Học phí, tab "Bảo lưu", chọn học viên rồi bấm "Nghỉ hẳn" để xem trước số buổi bị mất và chọn cách xử lý.',
    'This student still has sessions or a running freeze, so the status cannot become "Left" here. Go to Tuition, the "Freeze" tab, pick the student and use "Stop for good" to see what would be lost and choose what happens.',
    '该学员还有课时或正在保留课时，不能在此改为“已退出”。请到“学费”的“保留课时”页签，选择学员后点“永久退出”，查看将失去的课时并选择处理方式。',
  ],
  [
    'errors.EDU_REASON_REQUIRED',
    'Hãy chọn lý do khi cho học viên nghỉ hoặc tạm nghỉ.',
    'Choose a reason when a student pauses or stops.',
    '学员暂停或退出时请选择原因。',
  ],
  [
    'errors.EDU_USE_STATUS_ROUTE',
    'Trạng thái học viên đổi qua chức năng đổi trạng thái.',
    'The status of a student changes through the status function.',
    '学员状态请通过状态功能修改。',
  ],
];
