/**
 * NocoEdu wording for bringing the sessions created in advance in step with a class (V-07). Same shape as the rows in
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
export const EDU_DONG_BO_ROWS: readonly (readonly [
  string,
  string,
  string,
  string,
])[] = [
  [
    'dongBo.title',
    'Cập nhật buổi đã tạo',
    'Update sessions already created',
    '更新已生成的课次',
  ],
  [
    'dongBo.hint',
    'Dùng sau khi đổi lịch lớp. Chỉ sửa buổi do máy tạo và còn trống.',
    'Use after the timetable changed. Only empty sessions created automatically are touched.',
    '课表变更后使用。仅修改系统自动生成且无任何记录的课次。',
  ],
  ['dongBo.from', 'Áp dụng từ ngày', 'Apply from', '生效日期'],
  [
    'dongBo.pastDay',
    'Chọn ngày từ hôm nay trở đi.',
    'Pick today or a later day.',
    '请选择今天或之后的日期。',
  ],
  ['dongBo.show', 'Xem trước', 'Preview', '预览'],
  ['dongBo.apply', 'Cập nhật', 'Update', '更新'],
  [
    'dongBo.preview',
    'Sẽ sửa {{changed}} buổi, bỏ {{removed}} buổi.',
    '{{changed}} sessions will change, {{removed}} will be removed.',
    '将修改 {{changed}} 节课，删除 {{removed}} 节课。',
  ],
  [
    'dongBo.done',
    'Đã sửa {{changed}}, bỏ {{removed}}, tạo thêm {{created}} buổi.',
    '{{changed}} changed, {{removed}} removed, {{created}} created.',
    '已修改 {{changed}}、删除 {{removed}}、新增 {{created}} 节课。',
  ],
  [
    'dongBo.blocked',
    'Giữ nguyên, cần sửa tay:',
    'Left as they are, to fix by hand:',
    '保持不变，需手动处理：',
  ],
  [
    'dongBo.reason.nghi',
    'buổi đã hoãn hoặc hủy',
    'postponed or cancelled',
    '已延期或取消',
  ],
  [
    'dongBo.reason.da_co_du_lieu',
    'đã có dữ liệu',
    'already has records',
    '已有记录',
  ],
  [
    'dongBo.reason.trung_gio',
    'trùng giờ buổi khác',
    'clashes with another session',
    '与其他课次时间冲突',
  ],
  [
    'errors.EDU_COACH_NOT_SAVED',
    'Hãy lưu HLV mới cho lớp trước.',
    'Save the new coach on the class first.',
    '请先在班级中保存新教练。',
  ],
  [
    'dongBo.noCoach',
    'Lớp đang mở chưa có HLV chính: {{names}}.',
    'Open classes with no main coach: {{names}}.',
    '尚无主教练的开班：{{names}}。',
  ],
];
