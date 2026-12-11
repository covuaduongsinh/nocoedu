/**
 * NocoEdu wording for the pay periods of the coaches (L5-2). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_KY_LUONG_ROWS: readonly Row[] = [
  ['kyLuong.title', 'Kỳ lương', 'Pay period', '薪酬周期'],
  [
    'kyLuong.hint',
    'Thưởng sĩ số tính theo bậc cao nhất đạt được của buổi, chỉ cho giáo viên chính. Khóa kỳ xong thì công, điểm danh và giáo viên của các buổi trong tháng không sửa được nữa.',
    'The headcount bonus is the highest step a session reaches, for the main coach only. Once the period is closed, the work, the attendance and who taught the sessions of the month can no longer change.',
    '人数奖金按课次达到的最高档计算，仅限主教。关账后，该月的工时、点名和授课教师不可再修改。',
  ],
  ['kyLuong.closed', 'Kỳ đã khóa', 'Period closed', '已关账'],
  ['kyLuong.notClosed', 'Kỳ đang mở', 'Period open', '未关账'],
  ['kyLuong.tiers', 'Bậc thưởng', 'Bonus steps', '奖金档位'],
  [
    'kyLuong.tiersNow',
    'Bậc thưởng đang dùng: {{steps}}',
    'Bonus steps in force: {{steps}}',
    '当前奖金档位：{{steps}}',
  ],
  [
    'kyLuong.tiersTitle',
    'Đặt bậc thưởng từ tháng {{month}}',
    'Set the bonus steps from {{month}}',
    '自 {{month}} 起设置奖金档位',
  ],
  [
    'kyLuong.tiersHint',
    'Áp dụng từ tháng này cho đến khi đặt bảng mới; không áp dụng cho tháng đã khóa.',
    'Applies from this month until a new table is set; never to a closed month.',
    '自本月起生效，直到设置新表；不适用于已关账的月份。',
  ],
  [
    'kyLuong.tiersField',
    'Các bậc (mỗi dòng: số học viên, tiền một buổi)',
    'Steps (a line each: students, amount per session)',
    '档位（每行：学员人数，每课次金额）',
  ],
  [
    'kyLuong.tiersFieldHint',
    'Ví dụ "6 20000": từ 6 học viên có mặt, thưởng 20.000 một buổi.',
    'For example "6 20000": from 6 students present, 20.000 per session.',
    '例如“6 20000”：到课学员达 6 人起，每课次奖励 20,000。',
  ],
  ['kyLuong.close', 'Khóa kỳ', 'Close the period', '关账'],
  [
    'kyLuong.closeTitle',
    'Khóa kỳ lương tháng {{month}}',
    'Close the pay period of {{month}}',
    '关闭 {{month}} 的薪酬周期',
  ],
  [
    'kyLuong.closeHint',
    'Các dòng công và thưởng của tháng được chốt và không đổi nữa. Không thể mở lại.',
    'The lines of work and bonus of the month are frozen. It cannot be reopened.',
    '本月的工时和奖金记录将被冻结，且不可重新开启。',
  ],
  ['kyLuong.csv', 'Xuất CSV', 'Export CSV', '导出 CSV'],
  ['kyLuong.bonus', 'Thưởng sĩ số', 'Headcount bonus', '人数奖金'],
  ['kyLuong.paid', 'Đã chi', 'Paid', '已支付'],
  ['kyLuong.pay', 'Chi lương', 'Pay', '发放'],
  [
    'kyLuong.payTitle',
    'Chi lương cho {{name}}: {{amount}}',
    'Pay {{name}}: {{amount}}',
    '向 {{name}} 发放：{{amount}}',
  ],
  [
    'kyLuong.payHint',
    'Ghi một phiếu chi vào sổ quỹ. Quỹ phải đủ số dư và mỗi giáo viên chỉ chi một lần mỗi kỳ.',
    'Writes a payment entry to the cash book. The fund must hold enough, and a coach is paid once per period.',
    '在现金账簿中记一笔支出。资金须足够，且每位教师每个周期只发放一次。',
  ],
  ['kyLuong.cancelPay', 'Hủy chi', 'Cancel payment', '取消发放'],
  [
    'kyLuong.cancelPayTitle',
    'Hủy chi lương của {{name}}: {{amount}}',
    'Cancel the payment to {{name}}: {{amount}}',
    '取消向 {{name}} 的发放：{{amount}}',
  ],
  [
    'kyLuong.cancelPayHint',
    'Phiếu chi {{number}} bị hủy và tiền quay lại quỹ. Sau đó chi lại được.',
    'Entry {{number}} is cancelled and the money goes back to the fund. The coach can then be paid again.',
    '单据 {{number}} 将作废，款项退回资金账户。之后可重新发放。',
  ],
  ['kyLuong.cancelReason', 'Lý do hủy', 'Reason', '取消原因'],
  [
    'errors.EDU_ALREADY_PAID',
    'Giáo viên này đã được chi trong kỳ.',
    'This coach was already paid for this period.',
    '该教师本周期已发放。',
  ],
  [
    'errors.EDU_PAYOUT_ALREADY_CANCELLED',
    'Lần chi này đã hủy rồi.',
    'This payment is already cancelled.',
    '该笔发放已取消。',
  ],
  [
    'errors.EDU_ENTRY_FROM_PAYROLL',
    'Đây là phiếu lương. Hủy lần chi ở Kỳ lương.',
    'This is a salary entry. Cancel the payment on the pay period.',
    '这是工资单据，请在薪酬周期中取消该笔发放。',
  ],
  ['kyLuong.fund', 'Quỹ chi', 'Fund', '支出资金'],
  ['kyLuong.date', 'Ngày chi', 'Payment date', '支付日期'],
];
