import {
  currentTermNo,
  noticeTerms,
} from '../../../../../shared/edu-phieu-bao.js';
import type { Profile } from '../types.js';

/**
 * The notice of one tuition term (`buildNotice`) lives in `shared/edu-phieu-bao.ts`; this adds what only the page
 * needs.
 */
export {
  buildNotice,
  currentTermNo,
  noticeTerms,
  type FreeSession,
  type Notice,
  type NoticeSession,
  type NoticeStatus,
} from '../../../../../shared/edu-phieu-bao.js';

export { formatDayVn } from '../../format.js';

/**
 * Reads the `phieu` parameter of the address: `hien-tai` is the term in use, a number is that term. `null` when the
 * parameter is empty, names no term of the student, or the person may not make a notice.
 */
export function resolveTermNo(
  profile: Profile,
  requested: string,
): number | null {
  if (requested === '') return null;
  const terms = noticeTerms(profile);
  if (requested === 'hien-tai') return currentTermNo(profile);
  const kySo = Number(requested);
  return terms.some((term) => term.kySo === kySo) ? kySo : null;
}
