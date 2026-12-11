/**
 * What a parent receives about one child: the answer of `POST /congPhuHuynh/hocVien` (D4-03b), shared by the server
 * (`server/edu/cong-phu-huynh-hoc-vien.ts`) and the page `/ph/hoc-vien/:id`.
 *
 * It is the whole list of what the parent portal may show (decision 26: sessions, the timetable and published monthly
 * comments, and since V-18 whether the child was reported absent; no money). A field is added here only when the owner has agreed that parents see it. Never: the full name,
 * the birth year, a phone number, an amount of money, the name of a member of staff, the lesson plan, the awareness
 * score, a remark on a session or a staff note.
 */

/** A weekly lesson of the class. `thu`: 2 = Monday … 7 = Saturday, 8 = Sunday (`eduLopLich.thu`). */
export interface ParentWeeklySlot {
  readonly thu: number;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

/** The term being used now, in sessions only. */
export interface ParentTerm {
  readonly kySo: number;
  readonly soBuoi: number;
  readonly daHoc: number;
  readonly conLai: number;
}

/** One session the child was marked in. `trangThai` is the attendance status (`co_mat`, `vang_co_phep` …). */
export interface ParentAttendance {
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly lop: string | null;
  readonly trangThai: string;
}

/** A published comment. `ky` is the period key: `2026-05`, `2026-K3` or `2026-CN`. */
export interface ParentComment {
  readonly ky: string;
  readonly noiDung: string;
}

/** A lesson to come, or one that will not take place: postponed (`hoan`), cancelled (`huy`) or a holiday. */
export interface ParentLesson {
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly trangThai: 'du_kien' | 'hoan' | 'huy' | 'nghi_le';
  /** A make-up session. */
  readonly hocBu: boolean;
  /** Absence notice (V-18): can still be sent, was sent in time or late; null when neither applies. */
  readonly baoNghi: 'co_the' | 'da_bao' | 'da_bao_muon' | null;
}

export interface ParentChildPage {
  readonly con: {
    readonly id: number;
    /** The short name: "Nguyễn M. An". */
    readonly ten: string;
    readonly lop: string | null;
    readonly lichTuan: readonly ParentWeeklySlot[];
  };
  readonly soBuoi: {
    /** Sessions left to attend now ("đang học"); below 0 when the child attended more than was registered. */
    readonly dangHoc: number;
    /** Sessions registered that are added once the ones above are used up ("chờ cộng"). */
    readonly choCong: number;
    readonly ky: ParentTerm | null;
  };
  /** The latest sessions, newest first. */
  readonly buoiGanDay: readonly ParentAttendance[];
  /** Published comments only, the one published last first. */
  readonly nhanXetThang: readonly ParentComment[];
  /** The coming weeks, soonest first. */
  readonly lichSapToi: readonly ParentLesson[];
}
