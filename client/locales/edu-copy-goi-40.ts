/**
 * NocoEdu wording for the 40-session package (L3-4). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_GOI_40_ROWS: readonly Row[] = [
  [
    'goi40.title',
    'Gói 40 buổi chờ nộp đợt 2',
    '40-session packages waiting for the second instalment',
    '等待第二期缴费的 40 课时包',
  ],
  [
    'goi40.empty',
    'Không có gói 40 nào đang chờ nộp đợt 2',
    'No 40-session package is waiting for the second instalment',
    '没有等待第二期缴费的 40 课时包',
  ],
  ['goi40.due', 'Hạn nộp đợt 2', 'Second instalment due', '第二期截止日'],
  ['goi40.overdue', 'Quá hạn', 'Overdue', '已逾期'],
  ['goi40.soon', 'Sắp đến hạn', 'Due soon', '即将到期'],
  ['goi40.convert', 'Chuyển thành gói 20', 'Turn into a 20', '转为 20 课时包'],
  [
    'goi40.convertTitle',
    'Chuyển gói của {{name}} thành gói 20',
    'Turn the package of {{name}} into a 20',
    '将 {{name}} 的课程包转为 20 课时包',
  ],
  [
    'goi40.convertHint',
    'Hệ thống không tự chuyển. Chỉ chuyển được khi đã quá hạn và chưa nộp đủ. Số buổi đã cộng giữ nguyên.',
    'The system never converts by itself. Only an overdue package that is not paid up can be turned into a 20. The sessions already added stay.',
    '系统不会自动转换。仅逾期且未缴清的课程包可转换。已添加的课时保持不变。',
  ],
  [
    'goi40.convertPreview',
    'Đã nộp {{paid}} thành học phí gói 20; phụ huynh nộp thêm tiền sách {{books}}; quà đổi thành {{gift}}.',
    '{{paid}} paid becomes the tuition of a 20; the parent pays {{books}} of books more; the gift becomes {{gift}}.',
    '已缴 {{paid}} 作为 20 课时包学费；家长另需缴教材费 {{books}}；赠品改为 {{gift}}。',
  ],
  [
    'goi40.costTitle',
    'Chi phí quà tặng và sách miễn theo tháng',
    'Cost of gifts and waived books by month',
    '按月统计赠品与免教材费用',
  ],
  ['goi40.month', 'Tháng', 'Month', '月份'],
  ['goi40.packages', 'Số gói', 'Packages', '课程包数'],
  ['goi40.giftValue', 'Giá trị quà', 'Gift value', '赠品价值'],
  ['goi40.bookWaived', 'Sách miễn', 'Books waived', '免收教材'],
];
