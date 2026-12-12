/**
 * The student file and the notice of a tuition term, shared by the server and the pages (D4-03a). The terms and which
 * session belongs to which are worked out on the server only (`server/edu/phan-bo-doc.ts`); what is here reads that
 * answer and never allocates a session itself.
 */

/** `server/edu/can-thu.ts` puts a balance in one of these bands. */
export type BalanceBand = 'vuot_goi' | 'sap_het' | 'binh_thuong';

/** The answer of `POST /hocVien/hoSo360` (`server/edu/ho-so.ts`). A section is `null` when the person may not see it. */
export interface Profile {
  readonly hocVien: {
    readonly id: number;
    readonly ma: string;
    readonly hoTen: string;
    readonly levelKey: string;
    readonly trangThai: string;
    readonly lopId: number | null;
    readonly lopTen: string | null;
    readonly nhomId: number | null;
    readonly nhomTen: string | null;
    readonly coSoId: number | null;
    readonly coSoTen: string | null;
  };
  readonly phuHuynhChinh: {
    readonly id: number;
    readonly hoTen: string;
    readonly soDienThoai: string;
    readonly quanHe: string;
  } | null;
  readonly tongHop: {
    readonly soBuoiConLai: number;
    /** Sessions of an instalment that waits for the balance to run out; `null` without the tuition section. */
    readonly soBuoiChoCong?: number | null;
    readonly dai: BalanceBand;
    readonly canThu: boolean;
    readonly tongSoBuoiDaMua: number | null;
    readonly tongSoBuoiDaHoc: number | null;
    readonly vuotSoDu: number | null;
    readonly tongTienHocPhi: number | null;
    readonly tongDaThanhToan: number | null;
    readonly tongConNoHocPhi: number | null;
    readonly tienSachDaPhat: number | null;
    readonly tienSachDaNop: number | null;
    readonly quySach: number | null;
    readonly congNoSach: number | null;
  };
  readonly hocPhi: {
    readonly cacKy: readonly Term[];
    /** Every payment of the student, newest first; absent from an older server. */
    readonly cacLanNop?: readonly Payment[];
    /** Each time the parent was told about a term, newest first; absent from an older server. */
    readonly cacLanBao?: readonly NoticeMark[];
    /** The totals of the terms, as in `tongHop`. */
    readonly vuotSoDu?: number;
    readonly tongSoBuoiDaMua?: number;
    readonly tongTienHocPhi?: number;
    readonly tongDaThanhToan?: number;
    readonly tongConNo?: number;
  } | null;
  readonly buoiHoc: readonly SessionRow[] | null;
  /** The share of the student's level learned and the gaps open; `null` without `edu.kienThuc` and what it reads. */
  readonly kienThuc: {
    readonly levelKey: string;
    readonly tong: number;
    readonly daHoc: number;
    readonly dat: number;
    readonly chuaVung: number;
    readonly phanTram: number;
    readonly canBu: number;
  } | null;
  readonly sach: {
    readonly cacLanPhat: readonly BookHandout[];
    readonly daPhat: number;
    readonly daNop: number;
    readonly conLai: number;
    readonly congNo: number;
  } | null;
}

/** One term (a package, or a manual adjustment that added sessions) with the sessions allocated to it. */
export interface Term {
  readonly kySo: number;
  readonly goiHocId: number | null;
  readonly loai: 'mua' | 'chuyen_so_du' | 'dieu_chinh';
  readonly trangThaiGoi: string;
  readonly ngayMua: string;
  readonly soBuoi: number;
  readonly donGia: number;
  readonly thanhTien: number;
  readonly daThanhToan: number;
  readonly conNo: number;
  /** A term loaded from Lark whose payment was not found: the price is unknown, nothing is owed. */
  readonly chuaRoTien?: boolean;
  readonly daDung: number;
  readonly conLai: number;
  /** Sessions inside this term that were manually pinned (`eduDiemDanh.goiHocId`). */
  readonly soBuoiGanTay?: number;
  /** E-04: warning flags on the money of this term (`thuVuotHocPhi`, `giaGoiBatThuong`, `coHoanHoacHuy`); absent when none. */
  readonly canhBao?: Readonly<Record<string, boolean>>;
  readonly tienDo: number;
}

export interface SessionRow {
  readonly diemDanhId: number;
  readonly buoiHocId: number;
  readonly stt: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly lopId: number | null;
  readonly lopTen: string | null;
  readonly trangThai: string;
  readonly daLamBtvn: boolean;
  readonly yThucDiem: number | null;
  readonly nhanXet: string;
  readonly soBuoiDaTru: number;
  /** The term the session was deducted from; `null` when it deducted nothing or the person sees no tuition. */
  readonly kySo: number | null;
  /** The effective package id the session was allocated to (`null` for manual adjustments or non-deducted rows). */
  readonly goiHocId?: number | null;
  /** Non-null when this attendance row was manually pinned to a package (`eduDiemDanh.goiHocId`). */
  readonly ganTayGoiHocId?: number | null;
  /**
   * `true` when this attendance row is uncounted historical attendance (`tinhVaoSoDu = false`, `soBuoiDaTru = 0`)
   * whose status would deduct under the session's rule; assigning it to a tuition term activates deduction and records
   * it in the balance ledger.
   */
  readonly chuaTinhSoDu?: boolean;
  readonly vuotSoDu: boolean;
}

export interface BookHandout {
  readonly id: number;
  readonly sachId?: number;
  readonly kyHieu: string;
  readonly tenSach: string;
  readonly ngay: string;
  readonly giaBia: number | null;
  readonly uuDai: number;
  readonly tienSach: number;
  readonly ghiChu: string;
}

/** One "the parent was told" mark: the package of the term it was about (`null`: a term without a package). */
export interface NoticeMark {
  readonly id: number;
  readonly goiHocId: number | null;
  readonly ngay: string;
  readonly soBuoiConLai: number;
  /** The name of the staff member who marked it; empty when the account is gone. */
  readonly nguoiBao: string;
}

/** One payment of the student and the term it pays for (`null`: not linked to a term). */
export interface Payment {
  readonly id: number;
  readonly ngay: string;
  readonly soTien: number;
  readonly hinhThuc: string;
  readonly kySo: number | null;
  /** The receipt number (`BL-000001`); `null` for a payment made before receipt numbers existed. */
  readonly soPhieu?: string | null;
  /** The payment was voided: it stays in the list but no longer counts. */
  readonly daHuy?: boolean;
}

/**
 * The notice of one tuition term a parent receives ("Phiếu báo kỳ học phí"): what Lark's "Kỳ nộp học phí" row used to
 * show in a screenshot. Everything here is worked out from the one answer of the student file (`/hocVien/hoSo360`):
 * the terms and which session belongs to which term are the server's allocation, never a second computation, and
 * "running out" is the band the server put the balance in (`tongHop.dai`, the source of "Cần thu").
 *
 * - `het`: the last term is used up, nothing is owed in sessions;
 * - `vuot`: the last term is used up and the student attended beyond everything paid for;
 * - `sap_het`: the last term still has sessions and the server says the balance is running out;
 * - `dang_hoc`: sessions are left;
 * - `da_sang_ky_moi`: this term is used up and a later one is being used.
 */
export type NoticeStatus =
  'het' | 'vuot' | 'sap_het' | 'dang_hoc' | 'da_sang_ky_moi';

export interface NoticeSession {
  /** The running number of the session inside its list, from 1. */
  readonly stt: number;
  /** `YYYY-MM-DD`. */
  readonly ngay: string;
  /** Absent, and the session was deducted all the same. */
  readonly vang: boolean;
}

export interface FreeSession {
  /** `YYYY-MM-DD`. */
  readonly ngay: string;
  readonly loai: 'hoc_thu' | 'tang';
}

export interface Notice {
  readonly hocVien: {
    readonly hoTen: string;
    readonly ma: string;
    readonly lopTen: string | null;
    readonly coSoTen: string | null;
  };
  readonly term: Term;
  /** The first session deducted from the term; `null` while none was. */
  readonly batDau: string | null;
  /** The last session of the term once it is used up; `null` while it still has sessions. */
  readonly ketThuc: string | null;
  readonly cacBuoi: readonly NoticeSession[];
  /** Absences inside the term's period that deducted nothing (`YYYY-MM-DD`). */
  readonly nghiKhongTinh: readonly string[];
  /**
   * Trial sessions and sessions given for free: present, nothing deducted, so part of no term. Each is told on one
   * term: the first term also takes those before it started (a trial session usually is), the last one those up to
   * today, the others those after the previous term ended up to their own end.
   */
  readonly khongTinh: readonly FreeSession[];
  /** Sessions attended beyond everything paid for; listed on the last term only. */
  readonly hocThem: readonly NoticeSession[];
  /** How many sessions are owed (0 unless `status` is `vuot`). */
  readonly soBuoiVuot: number;
  readonly status: NoticeStatus;
  /** The sessions left that the conclusion speaks of: the balance on the last term, the term's own before it. */
  readonly conLai: number;
  /** The term the student moved on to (`da_sang_ky_moi`). */
  readonly kyTiepTheo: Term | null;
  /** The day the notice was made, `YYYY-MM-DD`. */
  readonly ngayLap: string;
}

const isAbsence = (status: string): boolean => status.startsWith('vang');
/** Present on a trial session or a free one: nothing deducted (`server/edu/so-du.ts`). */
const isFree = (status: string): boolean =>
  status === 'hoc_thu' || status === 'tang';

/** The terms a notice can be made for; none when the person sees no tuition or no sessions. */
export function noticeTerms(profile: Profile): readonly Term[] {
  return profile.hocPhi && profile.buoiHoc ? profile.hocPhi.cacKy : [];
}

/** The term being used now: the first one with sessions left, else the last one. `null` without terms. */
export function currentTermNo(profile: Profile): number | null {
  const terms = noticeTerms(profile);
  const open = terms.find((term) => term.conLai > 0);
  return (open ?? terms[terms.length - 1])?.kySo ?? null;
}

function numbered(rows: readonly SessionRow[]): NoticeSession[] {
  return rows.map((row, index) => ({
    stt: index + 1,
    ngay: row.ngay,
    vang: isAbsence(row.trangThai),
  }));
}

/** The notice of term `kySo`; `null` when the student has no such term or the person sees no tuition. */
export function buildNotice(
  profile: Profile,
  kySo: number,
  today: string,
): Notice | null {
  const terms = noticeTerms(profile);
  const index = terms.findIndex((candidate) => candidate.kySo === kySo);
  const term = terms[index];
  if (!term) return null;
  const sessions = profile.buoiHoc ?? [];
  const last = index === terms.length - 1;

  const ofTerm = sessions.filter(
    (row) => row.kySo === kySo && row.soBuoiDaTru > 0 && !row.vuotSoDu,
  );
  const batDau = ofTerm[0]?.ngay ?? null;
  const ketThuc =
    term.conLai <= 0 ? (ofTerm[ofTerm.length - 1]?.ngay ?? null) : null;

  // An absence that deducted nothing belongs to no term; it is shown with the term whose period it falls in.
  const until = ketThuc ?? today;
  const nghiKhongTinh =
    batDau === null
      ? []
      : sessions
          .filter(
            (row) =>
              row.soBuoiDaTru === 0 &&
              isAbsence(row.trangThai) &&
              row.ngay >= batDau &&
              row.ngay <= until,
          )
          .map((row) => row.ngay);

  // Trial and free sessions, told on exactly one term (see `Notice.khongTinh`).
  const previous = index > 0 ? terms[index - 1] : undefined;
  const previousSessions = previous
    ? sessions.filter(
        (row) =>
          row.kySo === previous.kySo && row.soBuoiDaTru > 0 && !row.vuotSoDu,
      )
    : [];
  const previousEnd =
    previous && previous.conLai <= 0
      ? (previousSessions[previousSessions.length - 1]?.ngay ?? null)
      : null;
  const freeUntil = last ? today : (ketThuc ?? today);
  const khongTinh: FreeSession[] =
    index > 0 && previousEnd === null
      ? []
      : sessions
          .filter(
            (row) =>
              isFree(row.trangThai) &&
              row.soBuoiDaTru === 0 &&
              (previousEnd === null || row.ngay > previousEnd) &&
              row.ngay <= freeUntil,
          )
          .map((row) => ({
            ngay: row.ngay,
            loai: row.trangThai as FreeSession['loai'],
          }));

  const balance = profile.tongHop.soBuoiConLai;
  const over = last ? sessions.filter((row) => row.vuotSoDu) : [];
  const soBuoiVuot = last
    ? Math.max(profile.tongHop.vuotSoDu ?? 0, balance < 0 ? -balance : 0)
    : 0;

  let status: NoticeStatus;
  if (!last) status = term.conLai > 0 ? 'dang_hoc' : 'da_sang_ky_moi';
  else if (soBuoiVuot > 0) status = 'vuot';
  else if (term.conLai <= 0 && balance <= 0) status = 'het';
  else if (profile.tongHop.dai === 'sap_het') status = 'sap_het';
  else status = 'dang_hoc';

  return {
    hocVien: {
      hoTen: profile.hocVien.hoTen,
      ma: profile.hocVien.ma,
      lopTen: profile.hocVien.lopTen,
      coSoTen: profile.hocVien.coSoTen,
    },
    term,
    batDau,
    ketThuc,
    cacBuoi: numbered(ofTerm),
    nghiKhongTinh,
    khongTinh,
    hocThem: numbered(over),
    soBuoiVuot: status === 'vuot' ? soBuoiVuot : 0,
    status,
    conLai: last ? Math.max(0, balance) : term.conLai,
    kyTiepTheo: status === 'da_sang_ky_moi' ? (terms[index + 1] ?? null) : null,
    ngayLap: today,
  };
}
