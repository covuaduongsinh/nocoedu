/**
 * NocoEdu wording for the dated log of a class's timetable and main coach (E-07). Same shape as the rows in
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_LOP_MOC_ROWS: readonly Row[] = [
  [
    'lopMoc.title',
    'Lịch sử đổi lịch và HLV chính',
    'Changes of timetable and main coach',
    '课表与主教练变更记录',
  ],
  [
    'lopMoc.hint',
    'Mỗi lần đổi áp dụng từ một ngày; buổi trước ngày đó và lương các tháng trước không đổi. Chỉ gỡ được lần đổi mới nhất của mỗi loại.',
    'Each change applies from a day; sessions before it and the pay of earlier months stay as they are. Only the newest change of each kind can be taken back.',
    '每次变更自某日起生效；此前的课次和以往月份的薪酬不变。每类只能撤销最新一次变更。',
  ],
  ['lopMoc.changeSchedule', 'Đổi lịch học', 'Change the timetable', '修改课表'],
  [
    'lopMoc.scheduleHint',
    'Lịch mới áp dụng từ ngày chọn. Buổi máy đã tạo từ ngày đó mà còn trống sẽ theo lịch mới.',
    'The new timetable applies from the day chosen. Empty sessions created automatically from that day follow it.',
    '新课表自所选日期起生效。该日起系统自动生成且无记录的课次将随之调整。',
  ],
  [
    'lopMoc.coachHint',
    'HLV mới nhận các buổi từ ngày này; buổi trước giữ HLV cũ.',
    'The new coach takes the sessions from this day; earlier ones keep the old coach.',
    '新教练自该日起接手课次；此前课次保留原教练。',
  ],
  [
    'lopMoc.empty',
    'Lớp chưa đổi lịch hay HLV chính lần nào.',
    'The timetable and main coach of this class have not changed yet.',
    '该班级尚未变更过课表或主教练。',
  ],
  ['lopMoc.col.ngay', 'Áp dụng từ', 'From', '生效日期'],
  ['lopMoc.col.loai', 'Thay đổi', 'Change', '变更'],
  ['lopMoc.col.truoc', 'Trước', 'Before', '变更前'],
  ['lopMoc.col.sau', 'Sau', 'After', '变更后'],
  ['lopMoc.col.nguoi', 'Người đổi', 'Changed by', '变更人'],
  ['lopMoc.loai.hlv', 'HLV chính', 'Main coach', '主教练'],
  ['lopMoc.loai.lich', 'Lịch học', 'Timetable', '课表'],
  ['lopMoc.noCoach', 'Chưa có HLV', 'No coach', '无教练'],
  ['lopMoc.noSlot', 'Không có buổi', 'No lesson', '无课次'],
  ['lopMoc.undone', 'Đã gỡ', 'Taken back', '已撤销'],
  ['lopMoc.undo', 'Gỡ', 'Take back', '撤销'],
  [
    'lopMoc.undoTitle',
    'Gỡ lần đổi từ ngày {{day}}',
    'Take back the change from {{day}}',
    '撤销自 {{day}} 起的变更',
  ],
  [
    'lopMoc.undoHint',
    'Lớp trở về như trước lần đổi. Buổi còn trống từ ngày đó trở về như cũ; buổi đã điểm danh giữ nguyên.',
    'The class goes back to what it was before. Empty sessions from that day go back too; sessions already marked stay as they are.',
    '班级恢复到变更前。该日起无记录的课次随之恢复；已点名的课次保持不变。',
  ],
  ['lopMoc.start', 'Bắt đầu', 'Start', '开始'],
  ['lopMoc.end', 'Kết thúc', 'End', '结束'],
  [
    'lopMoc.addSlot',
    'Thêm buổi trong tuần',
    'Add a weekly lesson',
    '添加每周课次',
  ],
  ['lopMoc.removeSlot', 'Bỏ', 'Remove', '移除'],
  [
    'errors.EDU_USE_CLASS_MILESTONE',
    'Đổi HLV chính hoặc lịch học của lớp bằng "áp dụng từ ngày" (tab Lịch học).',
    'Change the main coach or the timetable of the class with "apply from" (Timetable tab).',
    '请通过“生效日期”修改班级主教练或课表（课表标签页）。',
  ],
  [
    'errors.EDU_MILESTONE_BEFORE_NEWEST',
    'Ngày áp dụng không được trước lần đổi mới nhất cùng loại.',
    'The day cannot be before the newest change of the same kind.',
    '生效日期不能早于同类最新一次变更。',
  ],
  [
    'errors.EDU_MILESTONE_NOT_NEWEST',
    'Chỉ gỡ được lần đổi mới nhất của mỗi loại.',
    'Only the newest change of each kind can be taken back.',
    '每类只能撤销最新一次变更。',
  ],
  [
    'errors.EDU_MILESTONE_ALREADY_UNDONE',
    'Lần đổi này đã được gỡ.',
    'This change was already taken back.',
    '该变更已被撤销。',
  ],
  [
    'errors.EDU_MILESTONE_STALE',
    'Lớp đã đổi sau lần này; hãy sửa tay.',
    'The class changed since; take it back by hand.',
    '此后班级已有变更，请手动处理。',
  ],
  [
    'errors.EDU_MILESTONE_NOT_FOUND',
    'Không tìm thấy lần đổi này.',
    'Change not found.',
    '未找到该变更。',
  ],
  [
    'errors.EDU_NOTHING_CHANGED',
    'Không có gì thay đổi.',
    'Nothing changes.',
    '没有任何变化。',
  ],
  [
    'errors.EDU_SLOT_HAS_EXTRA_LESSON',
    'Có học viên học thêm ca này; hãy ngừng ca thêm trước khi bỏ buổi đó.',
    'A student takes this lesson as an extra one; end the extra lesson before removing it.',
    '有学员以加课形式参加该课次；请先结束加课再移除。',
  ],
  [
    'errors.EDU_DUPLICATE_SLOT',
    'Hai buổi trùng thứ và giờ bắt đầu.',
    'Two lessons share a weekday and start time.',
    '两个课次的星期和开始时间相同。',
  ],
  [
    'errors.EDU_TOO_MANY_SLOTS',
    'Lớp có quá nhiều buổi trong tuần.',
    'The class has too many weekly lessons.',
    '班级每周课次过多。',
  ],
];
