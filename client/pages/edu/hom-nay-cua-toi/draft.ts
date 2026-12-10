import { STATUSES, type Status } from '../diem-danh/roster.js';

/**
 * The attendance a coach has tapped but not saved yet, kept in the browser so a lost signal or a closed tab does not
 * lose it. Only what attendance is: student ids, the status and the homework tick. Never a name, a remark, a score or
 * the content of the lesson (decision of 09/12/2026). A draft lives for the day it was made and is removed when the
 * session is saved. It belongs to the signed-in user: a shared phone never shows one coach the taps of another. The
 * browser may refuse storage (private window); the screen works without it.
 */
export interface DraftMark {
  readonly trangThai: Status;
  readonly daLamBtvn: boolean;
}
export type Draft = Readonly<Record<number, DraftMark>>;

const PREFIX = 'nocoedu.diemDanhNhap.';
const keyOf = (userId: string, buoiHocId: number): string =>
  `${PREFIX}${userId}.${buoiHocId}`;

export function readDraft(
  userId: string,
  buoiHocId: number,
  today: string,
): Draft {
  try {
    purge(today);
    if (!userId) return {};
    const raw = window.localStorage.getItem(keyOf(userId, buoiHocId));
    if (!raw) return {};
    const stored = JSON.parse(raw) as {
      marks?: Record<string, [string, boolean]>;
    };
    const draft: Record<number, DraftMark> = {};
    for (const [id, [trangThai, daLamBtvn]] of Object.entries(
      stored.marks ?? {},
    )) {
      if ((STATUSES as readonly string[]).includes(trangThai))
        draft[Number(id)] = {
          trangThai: trangThai as Status,
          daLamBtvn: daLamBtvn === true,
        };
    }
    return draft;
  } catch {
    return {};
  }
}

export function writeDraft(
  userId: string,
  buoiHocId: number,
  today: string,
  draft: Draft,
): void {
  if (!userId) return;
  try {
    window.localStorage.setItem(
      keyOf(userId, buoiHocId),
      JSON.stringify({
        ngay: today,
        marks: Object.fromEntries(
          Object.entries(draft).map(([id, mark]) => [
            id,
            [mark.trangThai, mark.daLamBtvn],
          ]),
        ),
      }),
    );
  } catch {
    // No storage: the marks stay on the screen only.
  }
}

export function clearDraft(userId: string, buoiHocId: number): void {
  try {
    window.localStorage.removeItem(keyOf(userId, buoiHocId));
  } catch {
    // Nothing was stored.
  }
}

/** Removes the drafts of earlier days. */
function purge(today: string): void {
  const stale: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(PREFIX)) continue;
    try {
      const stored = JSON.parse(window.localStorage.getItem(key) ?? '') as {
        ngay?: string;
      };
      if (stored.ngay !== today) stale.push(key);
    } catch {
      stale.push(key);
    }
  }
  for (const key of stale) window.localStorage.removeItem(key);
}
