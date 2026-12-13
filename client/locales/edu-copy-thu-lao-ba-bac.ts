/**
 * NocoEdu wording for the rate of a class and of a session (E-06). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_THU_LAO_BA_BAC_ROWS: readonly Row[] = [
  ['lop.tab.pay', 'Thù lao riêng', 'Pay rates', '课酬'],
  [
    'thuLaoLop.title',
    'Thù lao riêng của lớp',
    'Pay rates of this class',
    '本班课酬标准',
  ],
  [
    'thuLaoLop.hint',
    'Buổi của lớp này trả theo mức riêng của lớp thay cho mức hồ sơ, từ ngày áp dụng. Mức riêng của một buổi vẫn được ưu tiên hơn. Số tiền 0 là trả 0.',
    'Sessions of this class are paid this rate instead of the profile rate, from the day it applies. A rate set on one session still comes first. An amount of 0 pays 0.',
    '本班课程自生效日期起按本班标准支付，而不是档案标准。单节课标准仍然优先。金额为 0 即支付 0。',
  ],
  [
    'thuLaoLop.empty',
    'Lớp chưa có mức riêng: mọi buổi trả theo mức hồ sơ.',
    'No class rate yet: every session is paid the profile rate.',
    '本班暂无标准：所有课程按档案标准支付。',
  ],
  ['thuLaoLop.coach', 'Huấn luyện viên', 'Coach', '教练'],
  ['thuLaoLop.ended', 'Thôi mức riêng', 'Class rate ended', '停用本班标准'],
  [
    'thuLaoLop.add',
    'Thêm mức riêng của lớp',
    'Add a class rate',
    '新增本班标准',
  ],
  [
    'thuLaoLop.amountHint',
    'Để trống để thôi mức riêng của lớp từ ngày này (trả lại mức hồ sơ).',
    'Leave empty to end the class rate from this day (the profile rate applies again).',
    '留空则自该日起停用本班标准（恢复档案标准）。',
  ],
  ['thuLaoBac.buoi', 'Mức riêng buổi', 'Session rate', '单节课标准'],
  ['thuLaoBac.lop', 'Mức riêng lớp', 'Class rate', '班级标准'],
  ['thuLaoBac.hoSo', 'Mức hồ sơ', 'Profile rate', '档案标准'],
  ['thuLaoBuoi.open', 'Từng buổi', 'Sessions', '逐节课'],
  [
    'thuLaoBuoi.title',
    'Từng buổi tính công: {{name}}, tháng {{month}}',
    'Sessions paid: {{name}}, {{month}}',
    '计薪课程：{{name}}，{{month}}',
  ],
  [
    'thuLaoBuoi.hint',
    'Mỗi buổi trả theo mức riêng của buổi; không có thì mức riêng của lớp; không có thì mức hồ sơ. Tháng đã khóa hiện đúng mức đã chốt.',
    'Each session is paid its own rate, else the class rate, else the profile rate. A closed month shows the rates it was closed with.',
    '每节课按单节课标准支付；没有则按班级标准；再没有则按档案标准。已锁定的月份显示锁定时的标准。',
  ],
  [
    'thuLaoBuoi.empty',
    'Tháng này chưa có buổi nào tính công.',
    'No session paid this month yet.',
    '本月暂无计薪课程。',
  ],
  ['thuLaoBuoi.day', 'Ngày', 'Day', '日期'],
  ['thuLaoBuoi.class', 'Lớp', 'Class', '班级'],
  ['thuLaoBuoi.rate', 'Đơn giá', 'Rate', '单价'],
  ['thuLaoBuoi.tier', 'Theo', 'From', '来源'],
  ['thuLaoBuoi.set', 'Đặt mức buổi', 'Set a rate', '设置单节标准'],
  ['thuLaoBuoi.clear', 'Bỏ mức buổi', 'Clear the rate', '取消单节标准'],
  [
    'thuLaoBuoi.setTitle',
    'Mức riêng của buổi {{day}}',
    'Rate of the session of {{day}}',
    '{{day}} 课程的单节标准',
  ],
  [
    'thuLaoBuoi.setHint',
    'Chỉ đặt được khi tháng của buổi chưa khóa lương. Số tiền 0 là trả 0.',
    'Only while the pay month of the session is open. An amount of 0 pays 0.',
    '仅在该课程的工资月份未锁定时可设置。金额为 0 即支付 0。',
  ],
  ['thuLaoBuoi.reason', 'Lý do', 'Reason', '原因'],
  [
    'thuLaoBuoi.reasonHint',
    'Ít nhất 5 ký tự.',
    'At least 5 characters.',
    '至少 5 个字符。',
  ],
  [
    'thuLaoBuoi.locked',
    'Tháng đã khóa lương: mức của các buổi không đổi được.',
    'The pay of this month is closed: the rates cannot change.',
    '该月工资已锁定：课程标准无法更改。',
  ],
  [
    'errors.EDU_CLASS_RATE_NOTHING_TO_END',
    'Lớp chưa có mức riêng đang áp dụng cho người này và vai trò này để thôi.',
    'No class rate is running for this coach and role to end.',
    '该教练和角色当前没有可停用的本班标准。',
  ],
  [
    'errors.EDU_CLASS_RATE_NOT_FOUND',
    'Không tìm thấy mức riêng của lớp này.',
    'This class rate was not found.',
    '未找到该班级标准。',
  ],
  [
    'errors.EDU_SESSION_RATE_NOT_ON_SESSION',
    'Người này không dạy buổi đó ở vai trò này.',
    'This coach does not work that session in this role.',
    '该教练未以此角色参与该课程。',
  ],
  [
    'errors.EDU_SESSION_RATE_NOT_FOUND',
    'Buổi này chưa có mức riêng.',
    'This session has no rate of its own.',
    '该课程没有单节标准。',
  ],
  [
    'errors.EDU_WORK_PERIOD_NOT_STARTED',
    'Kỳ lương bắt đầu từ tháng 1/2027.',
    'The pay periods start from January 2027.',
    '工资周期从 2027 年 1 月开始。',
  ],
];
