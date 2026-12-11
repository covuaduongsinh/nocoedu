import { z } from 'zod';

import { LY_DO_KHONG_CHOT } from '../../shared/edu-hoc-thu.js';
import {
  TUONG_TAC_CHIEU,
  TUONG_TAC_KENH,
  TUONG_TAC_KET_QUA,
  TUONG_TAC_LOAI,
  TUONG_TAC_NOI_DUNG_MAX,
  Y_DINH_TAI_TUC,
} from '../../shared/edu-tuong-tac.js';
import { LY_DO_NGHI } from '../../shared/edu-ly-do-nghi.js';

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
  /** About going on, for a student who is running out (V-12). */
  yDinh: z.enum(Y_DINH_TAI_TUC).nullish(),
  /** Why they are not going on. */
  lyDoNghi: z.enum(LY_DO_NGHI).nullish(),
  /** Only for a prospect who refused. */
  lyDoKhongChot: z.enum(LY_DO_KHONG_CHOT).nullish(),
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
  if (input.lienHeId && input.ketQua === 'tu_choi' && !input.lyDoKhongChot)
    return {
      reason: 'EDU_INTERACTION_LOST_REASON_REQUIRED',
      field: 'lyDoKhongChot',
    };
  if (input.diemHaiLong != null && input.loai !== 'khao_sat')
    return { reason: 'EDU_INTERACTION_SCORE_NOT_SURVEY', field: 'diemHaiLong' };
  if (input.yDinh && !input.hocVienId)
    return { reason: 'EDU_INTERACTION_INTENT_NEEDS_STUDENT', field: 'yDinh' };
  if (input.yDinh === 'khong_hoc_tiep' && !input.lyDoNghi)
    return { reason: 'EDU_INTERACTION_LEAVE_REASON', field: 'lyDoNghi' };
  if (
    (input.yDinh === 'se_dong' ||
      input.yDinh === 'can_nhac' ||
      input.ketQua === 'hen_lai') &&
    !input.henLai
  )
    return { reason: 'EDU_INTERACTION_CALLBACK_REQUIRED', field: 'henLai' };
  if (input.henLai && input.henLai < (input.ngay ?? today))
    return { reason: 'EDU_INTERACTION_CALLBACK_IN_PAST', field: 'henLai' };
  return null;
}

/**
 * An outgoing talk that reached a new prospect moves it to "being cared for"; a call nobody answered or a message still
 * waiting leaves it new (V-10). Nothing else changes a status.
 */
export function nextContactStatus(
  current: string,
  chieu: string,
  ketQua: string,
): string | null {
  const reached = ketQua !== 'khong_nghe' && ketQua !== 'da_nhan';
  return current === 'moi' && chieu === 'di' && reached
    ? 'dang_cham_soc'
    : null;
}
