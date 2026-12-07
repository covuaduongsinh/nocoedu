/**
 * The standard tuition packages offered at the cashier. The tuition is `soBuoi * donGia`; the book money is paid apart
 * (it is not part of the package) and 0 means the books come free.
 */
export const STANDARD_PACKAGES = [
  { soBuoi: 10, donGia: 150_000, tienSach: 200_000 },
  { soBuoi: 20, donGia: 150_000, tienSach: 200_000 },
  { soBuoi: 40, donGia: 137_500, tienSach: 0 },
] as const;

export const DEFAULT_PACKAGE = STANDARD_PACKAGES[1];
