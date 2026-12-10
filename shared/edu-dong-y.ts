/**
 * Consent of a parent for the processing of a child's data (D4-07): what the server and the pages share. The wording
 * itself is in `server/edu/dieu-khoan.ts`; the server sends it with the answer of `POST /congPhuHuynh/dongY`, so a
 * parent always reads the version their answer is stored with.
 */
export const CONSENT_PURPOSES = [
  'hoc_tap',
  'anh_video',
  'xep_hang_cong_khai',
] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** The wording of one version in one language. */
export interface ConsentTerms {
  readonly moDau: string;
  readonly mucDich: Readonly<
    Record<
      ConsentPurpose,
      { readonly tieuDe: string; readonly noiDung: string }
    >
  >;
  /** The sentence of the box a child of 7 or more ticks with the parent. */
  readonly treDongY: string;
  readonly quyen: string;
  /** Which language binds. */
  readonly ghiChuPhapLy: string;
}

/** Where one purpose stands: agreed, refused, agreed and then withdrawn, or never answered. */
export type ConsentState = 'dong_y' | 'tu_choi' | 'da_rut' | 'chua_tra_loi';

export interface ParentConsent {
  readonly mucDich: ConsentPurpose;
  readonly trangThai: ConsentState;
  /** The day (in Vietnam, `YYYY-MM-DD`) of the answer or of the withdrawal; null when never answered. */
  readonly ngay: string | null;
}

/** The answer of the consent routes of the parent portal. Never who answered, nor the birth year of the child. */
export interface ParentConsentPage {
  /** The version of the wording below; the answer of the parent names it. */
  readonly phienBan: string;
  /** The child is 7 or more: agreeing needs the child's agreement too. */
  readonly canTreDongY: boolean;
  /** Vietnamese binds; the others are translations. */
  readonly dieuKhoan: {
    readonly vi: ConsentTerms;
    readonly en: ConsentTerms;
    readonly zh: ConsentTerms;
  };
  readonly mucDich: readonly ParentConsent[];
}
