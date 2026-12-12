/**
 * The words of the club's to-do list (E-01 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`), listed once for the
 * server and the page.
 */

/** A task is open until somebody marks it done; it is never deleted. */
export const VIEC_STATUSES = ['mo', 'xong'] as const;
export type ViecStatus = (typeof VIEC_STATUSES)[number];

/** The filters of the list. `chua_xong` is the default. */
export const VIEC_FILTERS = ['chua_xong', 'da_xong', 'tat_ca'] as const;
export type ViecFilter = (typeof VIEC_FILTERS)[number];

/** Longest text of a task, and of the short reason given when one is closed (for instance "ghi nhầm"). */
export const VIEC_TEXT_MAX = 500;
export const VIEC_REASON_MAX = 200;

/** An open task older than this many days (counted from the day it was made) is past handling and leaves the default list. */
export const VIEC_OPEN_DAYS = 30;
/** A done task leaves the "done" list this many days after it was done. */
export const VIEC_DONE_DAYS = 14;
/** How many of one's own open tasks the home page lists (E-01). */
export const VIEC_HOME_LIMIT = 5;
