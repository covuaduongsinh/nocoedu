/**
 * NocoEdu wording for the pay line explained as a sentence and the payslip (E-08). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`. The sentence is put together on the client from these pieces, so it reads in
 * every language; only the amount in words of the payslip is Vietnamese (`server/edu/doc-so-tien.ts`).
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_PHIEU_LUONG_ROWS: readonly Row[] = [
  [
    'phieuLuong.ve.lichLop',
    '{{n}} buổi theo lịch các lớp phụ trách',
    '{{n}} scheduled sessions of own classes',
    '负责班级排课 {{n}} 节',
  ],
  [
    'phieuLuong.ve.hoanHuy',
    '{{n}} buổi hoãn hoặc hủy',
    '{{n}} postponed or cancelled',
    '延期或取消 {{n}} 节',
  ],
  [
    'phieuLuong.ve.chuaDiemDanh',
    '{{n}} buổi chưa điểm danh',
    '{{n}} not taken yet',
    '尚未点名 {{n}} 节',
  ],
  [
    'phieuLuong.ve.giaoNguoiKhac',
    '{{n}} buổi giao người khác dạy',
    '{{n}} taught by someone else',
    '交由他人授课 {{n}} 节',
  ],
  [
    'phieuLuong.ve.khongNguoiDay',
    '{{n}} buổi không ghi người dạy',
    '{{n}} with no teacher recorded',
    '未记录授课人 {{n}} 节',
  ],
  [
    'phieuLuong.ve.dayThay',
    '{{n}} buổi dạy thay',
    '{{n}} taught as a substitute',
    '代课 {{n}} 节',
  ],
  [
    'phieuLuong.ve.dongDay',
    '{{n}} buổi đồng giảng',
    '{{n}} as second main coach',
    '共同主讲 {{n}} 节',
  ],
  [
    'phieuLuong.ve.troGiang',
    '{{n}} buổi trợ giảng',
    '{{n}} as assistant',
    '助教 {{n}} 节',
  ],
  [
    'phieuLuong.counted',
    '{{n}} buổi tính công',
    '{{n}} sessions counted',
    '计薪 {{n}} 节',
  ],
  [
    'phieuLuong.money.line',
    '{{n}} {{role}} × {{rate}} ({{tier}})',
    '{{n}} {{role}} × {{rate}} ({{tier}})',
    '{{n}} 节{{role}} × {{rate}}（{{tier}}）',
  ],
  ['phieuLuong.role.chinh', 'buổi dạy chính', 'main sessions', '主讲'],
  ['phieuLuong.role.tro_giang', 'buổi trợ giảng', 'assistant sessions', '助教'],
  ['phieuLuong.tier.buoi', 'mức riêng của buổi', 'session rate', '单节标准'],
  ['phieuLuong.tier.lop', 'mức riêng của lớp', 'class rate', '本班标准'],
  ['phieuLuong.tier.hoSo', 'mức hồ sơ', 'profile rate', '档案标准'],
  [
    'phieuLuong.money.manual',
    '{{n}} buổi chỉnh tay × {{rate}}',
    '{{n}} manual sessions × {{rate}}',
    '手动调整 {{n}} 节 × {{rate}}',
  ],
  [
    'phieuLuong.money.bonus',
    'thưởng sĩ số {{amount}}',
    'headcount bonus {{amount}}',
    '人数奖金 {{amount}}',
  ],
  [
    'phieuLuong.money.extra',
    'khoản ngoài buổi dạy {{amount}}',
    'work outside lessons {{amount}}',
    '课外工作 {{amount}}',
  ],
  ['phieuLuong.needsCheck', 'Cần kiểm', 'Needs checking', '需核对'],
  [
    'phieuLuong.needsCheckHint',
    'Các vế không cộng ra đúng số buổi tính công hoặc tổng tiền, nên không hiện phép tính. Số liệu lương không đổi; hãy kiểm lại buổi học của tháng.',
    'The terms do not add up to the sessions counted or the total, so no breakdown is shown. The pay figures do not change; check the sessions of the month.',
    '各项相加与计薪节数或总额不符，因此不显示计算过程。工资数据不变；请核对本月课程。',
  ],
  ['phieuLuong.slip.button', 'Phiếu lương', 'Payslip', '工资单'],
  [
    'phieuLuong.slip.title',
    'Phiếu lương tháng {{month}}',
    'Payslip of {{month}}',
    '{{month}} 工资单',
  ],
  ['phieuLuong.slip.coach', 'Huấn luyện viên', 'Coach', '教练'],
  ['phieuLuong.slip.sessions', 'Số buổi', 'Sessions', '课时'],
  ['phieuLuong.slip.explain', 'Phép tính', 'Breakdown', '计算'],
  [
    'phieuLuong.slip.extras',
    'Khoản ngoài buổi dạy',
    'Work outside lessons',
    '课外工作',
  ],
  ['phieuLuong.slip.total', 'Tổng cộng', 'Total', '合计'],
  ['phieuLuong.slip.inWords', 'Bằng chữ', 'In words', '大写'],
  ['phieuLuong.slip.print', 'In phiếu', 'Print', '打印'],
  ['phieuLuong.slip.close', 'Đóng', 'Close', '关闭'],
  [
    'phieuLuong.slip.open',
    'Kỳ lương chưa khóa: số liệu còn có thể đổi.',
    'The pay period is not closed: the figures can still change.',
    '工资周期尚未锁定：数据仍可能变化。',
  ],
  ['phieuLuong.slip.signCoach', 'Người nhận', 'Received by', '领取人'],
  ['phieuLuong.slip.signMaker', 'Người lập phiếu', 'Prepared by', '制单人'],
  [
    'errors.EDU_PAYSLIP_NOT_FOUND',
    'Người này chưa có hồ sơ HLV nên chưa có phiếu lương.',
    'This person has no coach profile, so there is no payslip.',
    '此人没有教练档案，因此没有工资单。',
  ],
];
