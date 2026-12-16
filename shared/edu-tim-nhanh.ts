/**
 * The limits of the quick search (M17 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`), listed once
 * for the server and the page.
 */

/** Shortest and longest text searched: one letter would read the whole table, a long text is never a name. */
export const QUICK_SEARCH_MIN = 2;
export const QUICK_SEARCH_MAX = 60;

/** Most rows answered for each group (contacts, parents, students, classes). */
export const QUICK_SEARCH_GROUP_LIMIT = 10;
