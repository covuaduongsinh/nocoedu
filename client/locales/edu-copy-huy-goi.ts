/**
 * NocoEdu wording for voiding a package sold by mistake (D1-06a). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_HUY_GOI_ROWS: readonly Row[] = [
  ['huyGoi.action', 'Hủy gói', 'Void package', '作废套餐'],
  [
    'huyGoi.title',
    'Hủy gói bán nhầm',
    'Void a package sold by mistake',
    '作废误售套餐',
  ],
  [
    'huyGoi.hint',
    'Chỉ hủy được gói chưa dùng buổi nào và không còn phiếu thu hiệu lực (hủy phiếu thu trước). Các buổi gói đã cộng được trừ lại; tiền không hoàn tự động.',
    'Only a package with no session used and no receipt in force can be voided (void the receipts first). The sessions the package credited are taken back; no money is refunded automatically.',
    '仅可作废未使用课时且无有效收据的套餐（请先作废收据）。套餐已增加的课时将被扣回；不会自动退款。',
  ],
  ['huyGoi.reason', 'Lý do hủy', 'Reason', '作废原因'],
  ['huyGoi.submit', 'Hủy gói', 'Void package', '作废套餐'],
];
