/** What `/baiTapCo/*` and `/boBaiTap/*` answer (`server/routes/edu-bai-tap-co.ts`). */
export interface Exercise {
  readonly id: number;
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  /** UCI moves separated by one space. */
  readonly loiGiai: string;
  readonly goiY: string | null;
  readonly giaiThich: string | null;
  readonly kyNangId: number | null;
  readonly doKho: number | null;
  readonly nguon: string;
  readonly nguonMa: string | null;
  readonly chiaSe: boolean;
  readonly trangThai: string;
  readonly cuaToi: boolean;
  readonly coTheSua: boolean;
}

/** An exercise as `chiTiet` answers it: replayed to the position the student solves. */
export interface ReplayedExercise extends Exercise {
  readonly startFen: string;
  readonly nguoiGiai: 'white' | 'black' | null;
  readonly nuocSan: readonly string[];
}

export interface ExerciseList {
  readonly tong: number;
  readonly trang: number;
  readonly limit: number;
  readonly baiTap: readonly Exercise[];
}

export interface ExerciseSet {
  readonly id: number;
  readonly ten: string;
  readonly moTa: string | null;
  readonly kyNangId: number | null;
  readonly chiaSe: boolean;
  readonly trangThai: string;
  readonly soBai: number;
  readonly cuaToi: boolean;
  readonly coTheSua: boolean;
}

export interface SetList {
  readonly tong: number;
  readonly trang: number;
  readonly limit: number;
  readonly boBaiTap: readonly ExerciseSet[];
}

export interface SetDetail extends ExerciseSet {
  readonly baiTap: readonly ReplayedExercise[];
  /** Exercises of the set that are no longer shared or are hidden. */
  readonly anBot: number;
}

export interface Skill {
  readonly id: number;
  readonly ma: string;
  readonly ten: string;
  readonly levelKey: string;
}
