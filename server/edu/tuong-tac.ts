import { z } from 'zod';

import {
  TUONG_TAC_CHIEU,
  TUONG_TAC_KENH,
  TUONG_TAC_KET_QUA,
  TUONG_TAC_LOAI,
  TUONG_TAC_NOI_DUNG_MAX,
} from '../../shared/edu-tuong-tac.js';

const Id = z.coerce.number().int().positive();
const DayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * The body of `POST /tuongTac/ghi`. The author and the branch are not here on purpose: the server sets them (a value a
 * client sends for them is dropped by the schema).
 */
export const TuongTacGhiInput = z.object({
  lienHeId: Id.nullish(),
  phuHuynhId: Id.nullish(),
  hocVienId: Id.nullish(),
  /** Only needed when a parent has students in more than one branch and no student is named. */
  coSoId: Id.nullish(),
  kenh: z.enum(TUONG_TAC_KENH),
  chieu: z.enum(TUONG_TAC_CHIEU).default('di'),
  ketQua: z.enum(TUONG_TAC_KET_QUA),
  loai: z.enum(TUONG_TAC_LOAI).default('cham_soc'),
  diemHaiLong: z.number().int().min(1).max(5).nullish(),
  noiDung: z.string().trim().max(TUONG_TAC_NOI_DUNG_MAX).nullish(),
  ngay: DayText.optional(),
  gio: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullish(),
  henLai: DayText.nullish(),
});
export type TuongTacGhi = z.infer<typeof TuongTacGhiInput>;

export interface RuleFailure {
  readonly reason: string;
  readonly field: string;
}

/** What the schema cannot say: the subject, the survey score and the call-back day. */
export function checkTuongTac(
  input: TuongTacGhi,
  today: string,
): RuleFailure | null {
  if (!input.lienHeId && !input.phuHuynhId)
    return { reason: 'EDU_INTERACTION_NO_SUBJECT', field: 'lienHeId' };
  if (input.diemHaiLong != null && input.loai !== 'khao_sat')
    return { reason: 'EDU_INTERACTION_SCORE_NOT_SURVEY', field: 'diemHaiLong' };
  if (input.henLai && input.henLai < (input.ngay ?? today))
    return { reason: 'EDU_INTERACTION_CALLBACK_IN_PAST', field: 'henLai' };
  return null;
}

/** An outgoing talk with a new prospect moves it to "being cared for"; nothing else changes a status. */
export function nextContactStatus(
  current: string,
  chieu: string,
): string | null {
  return current === 'moi' && chieu === 'di' ? 'dang_cham_soc' : null;
}
