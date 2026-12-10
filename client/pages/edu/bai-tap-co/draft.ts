import { STARTING_FEN } from '@nocoedu/edu-chess';

import type { Exercise } from './types.js';

/** What the exercise editor starts from: an exercise of the library, or a new one from the start position. */
export interface ExerciseDraft {
  readonly id?: number;
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  readonly loiGiai: string;
  readonly goiY: string | null;
  readonly giaiThich: string | null;
  readonly kyNangId: number | null;
  readonly doKho: number | null;
  readonly chiaSe: boolean;
  readonly trangThai: string;
  /** False for somebody else's shared exercise: the editor only shows it. */
  readonly coTheSua: boolean;
}

export const newDraft = (): ExerciseDraft => ({
  ten: '',
  fen: STARTING_FEN,
  nuocMoDau: null,
  loiGiai: '',
  goiY: null,
  giaiThich: null,
  kyNangId: null,
  doKho: null,
  chiaSe: false,
  trangThai: 'hoat_dong',
  coTheSua: true,
});

export const draftOf = (exercise: Exercise): ExerciseDraft => ({
  id: exercise.id,
  ten: exercise.ten,
  fen: exercise.fen,
  nuocMoDau: exercise.nuocMoDau,
  loiGiai: exercise.loiGiai,
  goiY: exercise.goiY,
  giaiThich: exercise.giaiThich,
  kyNangId: exercise.kyNangId,
  doKho: exercise.doKho,
  chiaSe: exercise.chiaSe,
  trangThai: exercise.trangThai,
  coTheSua: exercise.coTheSua,
});
