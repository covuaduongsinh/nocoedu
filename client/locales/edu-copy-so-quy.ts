/**
 * NocoEdu wording for the cash book (L2-1): the funds, the ledger and the backfill of receipts. Same shape as
 * `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_SO_QUY_ROWS: readonly Row[] = [
  ['nav.soQuy', 'Sổ quỹ', 'Cash book', '资金账簿'],
  ['soQuy.title', 'Sổ quỹ', 'Cash book', '资金账簿'],
  [
    'soQuy.description',
    'Các quỹ (tiền mặt, ngân hàng, ví) và sổ thu chi. Phiếu thu tự sinh từ mỗi khoản học phí ghi nhận; phiếu đã ghi không sửa, chỉ hủy kèm lý do.',
    'The funds (cash, bank, wallet) and the ledger of receipts and expenses. A receipt is made from every recorded tuition payment; an entry is never edited, only cancelled with a reason.',
    '资金（现金、银行、钱包）及收支账簿。每笔登记的学费都会自动生成收款单；已记账的单据不可修改，只能注明原因后作废。',
  ],
  ['soQuy.empty', 'Chưa có phiếu nào', 'No entries yet', '暂无单据'],
  [
    'soQuy.emptyHint',
    'Lập quỹ rồi ghi nhận học phí, phiếu thu sẽ hiện ở đây. Sổ bắt đầu từ 01/01/2027.',
    'Open a fund and record tuition: the receipts show here. The ledger starts on 01/01/2027.',
    '先建立资金，再登记学费，收款单会显示在此。账簿自 2027 年 1 月 1 日起。',
  ],
  ['soQuy.newFund', 'Lập quỹ', 'Open a fund', '建立资金'],
  [
    'soQuy.fundBalance',
    '{{name}}: số dư',
    '{{name}}: balance',
    '{{name}}：余额',
  ],
  [
    'soQuy.fundSub',
    '{{kind}} · từ {{day}}',
    '{{kind}} · from {{day}}',
    '{{kind}} · 自 {{day}}',
  ],
  [
    'soQuy.noFunds',
    'Chưa có quỹ nào. Hãy lập quỹ tiền mặt cho cơ sở và quỹ ngân hàng trước khi ghi nhận học phí.',
    'No fund yet. Open a cash fund for the branch and a bank fund before recording tuition.',
    '尚无资金。登记学费前，请先为分校建立现金资金和银行资金。',
  ],
  ['soQuy.kind.tien_mat', 'Tiền mặt', 'Cash', '现金'],
  ['soQuy.kind.ngan_hang', 'Ngân hàng', 'Bank', '银行'],
  ['soQuy.kind.vi', 'Ví điện tử', 'E-wallet', '电子钱包'],

  // The form of a fund
  ['soQuy.form.title', 'Lập quỹ', 'Open a fund', '建立资金'],
  [
    'soQuy.form.hint',
    'Số dư đầu là số tiền có trong quỹ vào ngày bắt đầu sổ (không sớm hơn 01/01/2027). Quỹ tiền mặt thuộc một cơ sở; quỹ ngân hàng, ví có thể dùng chung.',
    'The opening balance is the money in the fund on the day it starts (not before 01/01/2027). A cash fund belongs to a branch; a bank or wallet fund may be shared.',
    '期初余额为起始日资金中的金额（不早于 2027 年 1 月 1 日）。现金资金属于某分校；银行或钱包资金可共用。',
  ],
  ['soQuy.form.name', 'Tên quỹ', 'Fund name', '资金名称'],
  ['soQuy.form.kind', 'Loại quỹ', 'Kind', '类型'],
  ['soQuy.form.branch', 'Cơ sở', 'Branch', '分校'],
  ['soQuy.form.shared', 'Dùng chung', 'Shared', '共用'],
  [
    'soQuy.form.opening',
    'Số dư đầu (đồng)',
    'Opening balance (dong)',
    '期初余额（越南盾）',
  ],
  ['soQuy.form.start', 'Ngày bắt đầu', 'Start date', '起始日期'],

  // The ledger
  ['soQuy.filter.fund', 'Quỹ', 'Fund', '资金'],
  ['soQuy.filter.allFunds', 'Mọi quỹ', 'All funds', '全部资金'],
  ['soQuy.filter.allKinds', 'Mọi loại phiếu', 'All kinds', '全部类型'],
  ['soQuy.col.number', 'Số phiếu', 'Number', '单号'],
  ['soQuy.col.date', 'Ngày', 'Date', '日期'],
  ['soQuy.col.kind', 'Loại', 'Kind', '类型'],
  ['soQuy.col.fund', 'Quỹ', 'Fund', '资金'],
  ['soQuy.col.category', 'Danh mục', 'Category', '类别'],
  ['soQuy.col.amount', 'Số tiền', 'Amount', '金额'],
  ['soQuy.col.status', 'Trạng thái', 'Status', '状态'],
  ['soQuy.entry.thu', 'Thu', 'Receipt', '收款'],
  ['soQuy.entry.chi', 'Chi', 'Expense', '付款'],
  ['soQuy.entry.chuyen', 'Chuyển quỹ', 'Transfer', '转账'],
  ['soQuy.status.da_ghi', 'Đã ghi', 'Recorded', '已记账'],
  ['soQuy.status.da_huy', 'Đã hủy', 'Cancelled', '已作废'],
  ['soQuy.category.hoc_phi', 'Học phí', 'Tuition', '学费'],
  ['soQuy.category.sach', 'Sách', 'Books', '书籍'],
  ['soQuy.category.thu_khac', 'Thu khác', 'Other receipt', '其他收入'],
  ['soQuy.category.luong', 'Lương', 'Salaries', '工资'],
  ['soQuy.category.thue_mat_bang', 'Thuê mặt bằng', 'Rent', '房租'],
  ['soQuy.category.dien_nuoc', 'Điện nước', 'Utilities', '水电'],
  ['soQuy.category.van_phong_pham', 'Văn phòng phẩm', 'Stationery', '文具'],
  [
    'soQuy.category.sach_vat_tu',
    'Sách, vật tư',
    'Books and supplies',
    '书籍和用品',
  ],
  ['soQuy.category.marketing', 'Marketing', 'Marketing', '市场推广'],
  ['soQuy.category.chi_khac', 'Chi khác', 'Other expense', '其他支出'],
  ['soQuy.category.chuyen_quy', 'Chuyển quỹ', 'Fund transfer', '资金转账'],

  // Expense, receipt and transfer vouchers (L2-2)
  ['soQuy.entry.button', 'Ghi thu chi', 'Record an entry', '记录收支'],
  [
    'soQuy.entry.title',
    'Ghi phiếu thu, chi hoặc chuyển quỹ',
    'Record a receipt, an expense or a transfer',
    '记录收款、付款或转账',
  ],
  [
    'soQuy.entry.hint',
    'Học phí tự sinh phiếu thu từ khoản đã ghi nhận, nên ở đây chỉ ghi thu khác. Quỹ không được âm; phiếu đã ghi không sửa, chỉ hủy kèm lý do.',
    'Tuition receipts are made from recorded payments, so only other receipts are entered here. A fund cannot go below zero; an entry is never edited, only cancelled with a reason.',
    '学费收款单由已登记的缴费自动生成，此处仅录入其他收入。资金不得为负；已记账的单据不可修改，只能注明原因后作废。',
  ],
  ['soQuy.entry.from', 'Từ quỹ', 'From fund', '转出资金'],
  ['soQuy.entry.to', 'Đến quỹ', 'To fund', '转入资金'],
  ['soQuy.entry.note', 'Ghi chú', 'Note', '备注'],
  [
    'soQuy.entry.available',
    'Quỹ đang có {{amount}} đồng',
    'The fund holds {{amount}} dong',
    '该资金现有 {{amount}} 越南盾',
  ],
  ['soQuy.cancel.action', 'Hủy phiếu', 'Cancel entry', '作废单据'],
  [
    'soQuy.cancel.title',
    'Hủy phiếu {{number}}',
    'Cancel entry {{number}}',
    '作废单据 {{number}}',
  ],
  [
    'soQuy.cancel.hint',
    'Phiếu vẫn nằm trong sổ, đánh dấu đã hủy cùng lý do. Việc này không hoàn tác được.',
    'The entry stays in the ledger, marked as cancelled with the reason. This cannot be undone.',
    '单据仍保留在账簿中，并标记为已作废及原因。此操作无法撤销。',
  ],
  ['soQuy.cancel.reason', 'Lý do hủy', 'Reason', '作废原因'],
  ['soQuy.cancel.submit', 'Hủy phiếu', 'Cancel entry', '作废'],
  [
    'soQuy.cancel.rowActions',
    'Thao tác cho phiếu {{number}}',
    'Actions for entry {{number}}',
    '单据 {{number}} 的操作',
  ],
  [
    'soQuy.cancelled',
    'Lý do hủy: {{reason}}',
    'Reason: {{reason}}',
    '作废原因：{{reason}}',
  ],

  // The backfill
  [
    'soQuy.backfill.button',
    'Nhập bù phiếu thu',
    'Make up receipts',
    '补开收款单',
  ],
  [
    'soQuy.backfill.title',
    'Nhập bù phiếu thu từ học phí',
    'Make up receipts from tuition',
    '根据学费补开收款单',
  ],
  [
    'soQuy.backfill.hint',
    'Tạo phiếu thu cho các khoản học phí từ 01/01/2027 chưa có phiếu (ghi nhận trước khi có quỹ, hoặc nhập từ Lark). Chạy lại không tạo trùng.',
    'Makes a receipt for every tuition payment from 01/01/2027 that has none (recorded before a fund existed, or imported from Lark). Running it again never makes a duplicate.',
    '为 2027 年 1 月 1 日起尚无收款单的学费补开收款单（在资金建立前登记，或自 Lark 导入）。重复运行不会产生重复单据。',
  ],
  [
    'soQuy.backfill.preview',
    '{{count}} khoản học phí chưa có phiếu thu, tổng {{amount}} đồng.',
    '{{count}} tuition payments have no receipt, {{amount}} dong in all.',
    '有 {{count}} 笔学费尚无收款单，合计 {{amount}} 越南盾。',
  ],
  [
    'soQuy.backfill.none',
    'Không còn khoản nào cần nhập bù.',
    'Nothing is left to make up.',
    '没有需要补开的款项。',
  ],
  ['soQuy.backfill.apply', 'Tạo phiếu thu', 'Make the receipts', '生成收款单'],
  [
    'soQuy.backfill.done',
    'Đã tạo {{created}} phiếu; {{missing}} khoản chưa có quỹ phù hợp.',
    'Made {{created}} receipts; {{missing}} payments have no fund that fits yet.',
    '已生成 {{created}} 张；{{missing}} 笔暂无合适的资金。',
  ],
  [
    'soQuy.forbidden',
    'Bạn không có quyền xem sổ quỹ.',
    'You may not view the cash book.',
    '您无权查看资金账簿。',
  ],
];
