/**
 * Level-up certificates (D4-06): what the server and the client both know. A certificate carries a random code; the
 * printed QR leads to the lookup page with that code after `#`.
 */

/** No `0`, `O`, `1`, `I` or `L`: the code is read off paper and typed on a phone. */
export const CERT_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CERT_CODE_LENGTH = 10;

const CODE_PATTERN = new RegExp(
  `^[${CERT_CODE_ALPHABET}]{${CERT_CODE_LENGTH}}$`,
  'u',
);

/** What a person typed or scanned as the stored code (spaces and dashes dropped), or null when it cannot be one. */
export function normalizeCertificateCode(value: string): string | null {
  const code = value.replace(/[\s-]/gu, '').toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}

/** The code as it is printed: two groups of five. */
export function formatCertificateCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export const CERT_STATUSES = ['hieu_luc', 'da_thu_hoi'] as const;
export type CertificateStatus = (typeof CERT_STATUSES)[number];

export const CERT_REASON_MAX = 500;

/** Everything the public lookup answers. The name is abbreviated; there is no id and no full name. */
export interface PublicCertificate {
  readonly ma: string;
  readonly ten: string;
  readonly tuCap: string | null;
  readonly denCap: string;
  readonly ngayLenCap: string;
  readonly ngayCap: string;
  readonly trangThai: CertificateStatus;
}

/** What the sheet of one certificate is printed from. */
export interface PrintableCertificate extends PublicCertificate {
  /** The address in the QR: the configured lookup address with the code after `#`. */
  readonly urlTraCuu: string;
}

export interface CertificateSettings {
  /** The lookup address printed on certificates, without a code. */
  readonly urlTraCuu: string;
  /** `EDU_CERT_VERIFY_URL` was set; otherwise the address is the built-in default. */
  readonly daCauHinhUrl: boolean;
  /** The public lookup of this deployment is open (`EDU_CERT_PUBLIC_PAGE`). */
  readonly trangTraCuuMo: boolean;
}

export interface PendingCertificateRow {
  readonly lenCapId: number;
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly tuCap: string | null;
  readonly denCap: string;
  readonly ngayLenCap: string;
  /** A closed test for that level-up (`len_cap`) was passed. */
  readonly coBaiDat: boolean;
}

export interface PendingCertificateList {
  readonly tong: number;
  readonly danhSach: readonly PendingCertificateRow[];
}

export interface CertificateRow {
  readonly id: number;
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly maChungNhan: string;
  readonly tuCap: string | null;
  readonly denCap: string;
  readonly ngayLenCap: string;
  readonly ngayCap: string;
  readonly trangThai: CertificateStatus;
  readonly lyDoThuHoi: string | null;
}

export interface CertificateList {
  readonly tong: number;
  readonly danhSach: readonly CertificateRow[];
  readonly cauHinh: CertificateSettings;
}
