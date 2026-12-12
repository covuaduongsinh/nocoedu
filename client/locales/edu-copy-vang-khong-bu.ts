/**
 * NocoEdu wording for "excused, no make-up" (E-03). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_VANG_KHONG_BU_ROWS: readonly Row[] = [
  [
    'diemDanh.s.vang_co_phep_khong_bu',
    'Vắng có phép, không bù',
    'Excused, no make-up',
    '请假不补课',
  ],
  [
    'ph.status.vang_co_phep_khong_bu',
    'Vắng có phép, không học bù',
    'Absent, excused, no make-up',
    '请假，不补课',
  ],
  [
    'baoCao.col.vangKhongBu',
    'Vắng có phép, không bù',
    'Excused, no make-up',
    '请假不补课',
  ],
  [
    'coSo.vangKhongBu',
    'Cho chọn "vắng có phép, không bù" từ ngày',
    '"Excused, no make-up" from',
    '“请假不补课”启用日期',
  ],
  [
    'coSo.vangKhongBuHint',
    'Để trống: tắt, sổ điểm danh không hiện lựa chọn này. Vắng có phép, không bù luôn trừ 1 buổi, kể cả khi vắng có phép không trừ buổi.',
    'Empty: off, the register does not offer it. "Excused, no make-up" always uses one session, even where an excused absence uses none.',
    '留空：关闭，点名表不显示此项。“请假不补课”始终扣 1 节课时，即使请假本身不扣课时。',
  ],
  ['coSo.vangKhongBuNone', 'Tắt', 'Off', '关闭'],
  [
    'errors.EDU_NO_MAKEUP_OFF',
    'Cơ sở chưa bật "vắng có phép, không bù" cho buổi này, hoặc học viên đang học thử.',
    'The branch has not turned on "excused, no make-up" for this lesson, or the student is on a trial.',
    '该分校尚未为此课程启用“请假不补课”，或该学员正在试课。',
  ],
];
