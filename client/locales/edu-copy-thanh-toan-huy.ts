/**
 * NocoEdu wording for the receipt number and the voiding of a tuition payment (L3-2). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_THANH_TOAN_HUY_ROWS: readonly Row[] = [
  ['thanhToan.col.soPhieu', 'Số phiếu', 'Receipt no.', '收据号'],
  ['thanhToan.voided', 'Đã hủy', 'Voided', '已作废'],
  ['thanhToan.void.action', 'Hủy phiếu thu', 'Void the receipt', '作废收据'],
  [
    'thanhToan.void.rowActions',
    'Thao tác cho phiếu thu {{number}}',
    'Actions for receipt {{number}}',
    '收据 {{number}} 的操作',
  ],
  [
    'thanhToan.void.title',
    'Hủy phiếu thu {{number}}',
    'Void receipt {{number}}',
    '作废收据 {{number}}',
  ],
  [
    'thanhToan.void.hint',
    'Phiếu vẫn được giữ lại, đánh dấu đã hủy; số tiền không còn tính vào học phí đã nộp và phiếu thu trong sổ quỹ cũng bị hủy. Không hủy được khi tháng đã khóa hoặc quỹ không còn đủ tiền.',
    'The receipt stays, marked as voided; the money no longer counts as paid and its cash-book receipt is cancelled too. Not possible when the month is closed or the fund no longer holds the money.',
    '收据会保留并标记为已作废；该金额不再计入已缴学费，现金账中的收款也会作废。月份已结账或资金不足时无法作废。',
  ],
  ['thanhToan.void.reason', 'Lý do hủy', 'Reason', '作废原因'],
  ['thanhToan.void.submit', 'Hủy phiếu', 'Void receipt', '作废收据'],
];
