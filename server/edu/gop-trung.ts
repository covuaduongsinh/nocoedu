import { createHash } from 'node:crypto';

import { buildFilter } from '@nocobase/repository-input';

/**
 * Merging duplicate parents (D2-05 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). Pure rules, no
 * database: which parents look like one family, what a merge does to each table that names a parent, and the
 * fingerprint that tells whether anything changed between the preview and the merge.
 */

/**
 * **Off by default**: merging and "not duplicate" answer `EDU_MERGE_DISABLED` until the deployment sets
 * `EDU_PARENT_MERGE` to `1` or `true`. The Lark import (`server/edu/lark/ghi.ts`) does not know merged parents yet and
 * could link students to one again, so the switch is turned on only after the last Lark import.
 */
export const mergeOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_PARENT_MERGE ?? '').trim().toLowerCase(),
  );

/** The lock every merge and every "not duplicate" decision runs under. */
export const MERGE_LOCK = 'edu:gop-trung';

/** A merge chain longer than this is treated as broken (a merge never makes a cycle, this only bounds a bad row). */
export const MAX_CHAIN = 20;

/**
 * Every column that names a parent, and what a merge does with it:
 *
 * - `chuyen_bo_trung`: the row moves to the parent that is kept; a row the kept parent already has (the same child) is
 *   removed instead (the link of the kept parent stays, and becomes the main contact if the removed one was).
 * - `giu_nguyen`: the row is evidence (a consent) and never changes; it is found through the chain of `gopVaoId`.
 * - `chuyen`: the row moves to the parent that is kept.
 * - `thu_hoi`: access, not data (the portal link, D4-01a): it never moves. The merge revokes it with the sessions opened
 *   from it, and it stays on the merged parent. The kept parent keeps their own link, or gets a new one.
 *
 * `tests/server/edu-backup-guard.test.ts` reads the real foreign keys and `phuHuynhId` columns of the database and
 * fails when a table that points at a parent is missing here: a new table is added in the change that creates it.
 */
export const PARENT_REFERENCES = [
  {
    table: 'eduHocVienPhuHuynh',
    column: 'phuHuynhId',
    strategy: 'chuyen_bo_trung',
  },
  { table: 'eduDongY', column: 'phuHuynhId', strategy: 'giu_nguyen' },
  { table: 'eduTuongTac', column: 'phuHuynhId', strategy: 'chuyen' },
  { table: 'eduPhanAnh', column: 'phuHuynhId', strategy: 'chuyen' },
  // Renewal requests (D4-05): no foreign key.
  { table: 'eduYeuCauGiaHan', column: 'phuHuynhId', strategy: 'chuyen' },
  // The parent a converted contact became (D2-02a): no foreign key.
  { table: 'eduLienHe', column: 'phuHuynhId', strategy: 'chuyen' },
  // The parent who referred a contact (V-15): no foreign key.
  { table: 'eduLienHe', column: 'gioiThieuPhuHuynhId', strategy: 'chuyen' },
  { table: 'eduLinkPhuHuynh', column: 'phuHuynhId', strategy: 'thu_hoi' },
] as const;

export type ReferenceTable = (typeof PARENT_REFERENCES)[number]['table'];

export interface ParentRow {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly soDienThoai: string;
  readonly zalo: string | null;
  readonly gopVaoId: number | null;
}

/**
 * The filter that finds the parent to reuse for a phone number: never a merged one (its family is the parent it was
 * merged into, which holds the same number when they were duplicates by phone).
 */
export const activeParentWithPhone = (phone: string) =>
  buildFilter((f) =>
    f.and([f.string('soDienThoai').eq(phone), f.number('gopVaoId').empty()]),
  );

/** The digits of a phone or Zalo number, `''` when it has fewer than 9 (too short to say two people are one). */
export function phoneKey(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/gu, '');
  return digits.length >= 9 ? digits : '';
}

/** `khong_trung:<smaller>:<larger>`: one key per pair, whichever way round it was asked. */
export function notDuplicateKey(a: number, b: number): string {
  return `khong_trung:${Math.min(a, b)}:${Math.max(a, b)}`;
}

/** `gop:<merged id>`: a parent is merged once. */
export function mergeKey(mergedId: number): string {
  return `gop:${mergedId}`;
}

/**
 * Groups of parents that look like one family: they share a phone number, or the Zalo number of one is the phone or
 * Zalo of another. Merged parents are left out. A group is proposed while at least one of its pairs was not marked
 * "not duplicate". Groups come largest first, then by their lowest id; parents inside a group by id.
 */
export function duplicateGroups(
  parents: readonly ParentRow[],
  notDuplicate: ReadonlySet<string>,
): number[][] {
  const active = parents.filter((p) => p.gopVaoId === null);
  const root = new Map<number, number>(active.map((p) => [p.id, p.id]));
  const find = (id: number): number => {
    let at = id;
    while (root.get(at) !== at) at = root.get(at) as number;
    root.set(id, at);
    return at;
  };
  const owner = new Map<string, number>();
  for (const parent of active) {
    for (const key of new Set([
      phoneKey(parent.soDienThoai),
      phoneKey(parent.zalo),
    ])) {
      if (!key) continue;
      const seen = owner.get(key);
      if (seen === undefined) owner.set(key, parent.id);
      else root.set(find(parent.id), find(seen));
    }
  }
  const groups = new Map<number, number[]>();
  for (const parent of active) {
    const top = find(parent.id);
    groups.set(top, [...(groups.get(top) ?? []), parent.id]);
  }
  return [...groups.values()]
    .filter((ids) => ids.length > 1)
    .map((ids) => [...ids].sort((a, b) => a - b))
    .filter((ids) =>
      ids.some((a, i) =>
        ids.slice(i + 1).some((b) => !notDuplicate.has(notDuplicateKey(a, b))),
      ),
    )
    .sort((a, b) => b.length - a.length || (a[0] ?? 0) - (b[0] ?? 0));
}

export interface LinkRow {
  readonly id: number;
  readonly hocVienId: number;
  readonly lienHeChinh: boolean;
}

/**
 * What a merge does to the links of the merged parent (`bo`) given those of the kept one (`giu`): a link to a child the
 * kept parent does not have moves; a link to a child it already has is removed, and when that link was the main
 * contact and the kept one's was not, the kept one's becomes the main contact (a child never loses its main contact).
 */
export function planLinks(
  giu: readonly LinkRow[],
  bo: readonly LinkRow[],
): { move: number[]; drop: number[]; makeMain: number[] } {
  const keptByChild = new Map(giu.map((link) => [link.hocVienId, link]));
  const move: number[] = [];
  const drop: number[] = [];
  const makeMain: number[] = [];
  for (const link of bo) {
    const kept = keptByChild.get(link.hocVienId);
    if (!kept) {
      move.push(link.id);
      continue;
    }
    drop.push(link.id);
    if (link.lienHeChinh && !kept.lienHeChinh) makeMain.push(kept.id);
  }
  return { move, drop, makeMain };
}

/** Rows that name each of the two parents, per table, with what decides the plan (links: child and main contact). */
export interface MergeState {
  readonly giu: ParentRow;
  readonly bo: ParentRow;
  readonly rows: Readonly<
    Record<
      ReferenceTable,
      { readonly giu: readonly string[]; readonly bo: readonly string[] }
    >
  >;
}

/**
 * The fingerprint of a merge: both parents and every row that names them. The preview returns it and the merge refuses
 * (`EDU_MERGE_STALE`) when the state it reads again under the lock has another one. Ids and codes only go in; the
 * answer is a hash, so no phone number leaves through it.
 */
export function mergeFingerprint(state: MergeState): string {
  const parent = (p: ParentRow) => [
    p.id,
    p.ma,
    p.hoTen,
    p.soDienThoai,
    p.zalo,
    p.gopVaoId,
  ];
  const rows = PARENT_REFERENCES.map(({ table }) => [
    table,
    [...state.rows[table].giu].sort(),
    [...state.rows[table].bo].sort(),
  ]);
  return createHash('sha256')
    .update(JSON.stringify([parent(state.giu), parent(state.bo), rows]))
    .digest('hex')
    .slice(0, 32);
}

/**
 * The parent a code now stands for: follow `gopVaoId` until a parent that was not merged. `undefined` when the chain is
 * broken (a missing row, a cycle, or longer than `MAX_CHAIN`).
 */
export function resolveChain(
  startId: number,
  mergedInto: (id: number) => number | null | undefined,
): number | undefined {
  const seen = new Set<number>();
  let at = startId;
  for (let step = 0; step <= MAX_CHAIN; step += 1) {
    if (seen.has(at)) return undefined;
    seen.add(at);
    const next = mergedInto(at);
    if (next === undefined) return undefined;
    if (next === null) return at;
    at = next;
  }
  return undefined;
}

/** Every parent merged into `keptId`, directly or through another merged parent, `keptId` first. */
export function chainMembers(
  keptId: number,
  merged: readonly { readonly id: number; readonly gopVaoId: number }[],
): number[] {
  const out = [keptId];
  const into = new Map<number, number[]>();
  for (const row of merged)
    into.set(row.gopVaoId, [...(into.get(row.gopVaoId) ?? []), row.id]);
  for (let i = 0; i < out.length && out.length <= 1000; i += 1)
    for (const id of into.get(out[i]) ?? [])
      if (!out.includes(id)) out.push(id);
  return out;
}
