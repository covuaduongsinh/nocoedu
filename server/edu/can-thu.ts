import type { RepositoryPolicy } from '@nocobase/db';
import {
  buildFilter,
  buildSort,
  type FilterBuilder,
  type FilterNode,
} from '@nocobase/repository-input';

import type { BalanceBand } from '../../shared/edu-phieu-bao.js';
import { asText } from './names.js';
import { LOW_BALANCE_THRESHOLD } from './so-du.js';

/**
 * Who has to pay the next term, in one place. The "Cần thu" tab of the tuition page, the counters of the audit page and
 * the warning of the home page all ask this module, so they count the same students with the same threshold
 * (`LOW_BALANCE_THRESHOLD`, defined with the balance rules in `so-du.ts`).
 *
 * - `vuot_goi`: the balance is below zero (the student attended more than they paid for).
 * - `sap_het`: 0 up to `LOW_BALANCE_THRESHOLD` sessions left.
 * - `binh_thuong`: more than that.
 *
 * A student needs collecting when they are studying (`dang_hoc`) and are not `binh_thuong`; a student who left is not
 * chased for a next term.
 */
export type { BalanceBand };

export function balanceBand(balance: number): BalanceBand {
  if (balance < 0) return 'vuot_goi';
  return balance <= LOW_BALANCE_THRESHOLD ? 'sap_het' : 'binh_thuong';
}

interface StudentLike {
  readonly soBuoiConLai?: unknown;
  readonly trangThai?: unknown;
}

export const isStudying = (student: StudentLike): boolean =>
  asText(student.trangThai) === 'dang_hoc';

export const needsCollection = (student: StudentLike): boolean =>
  isStudying(student) &&
  balanceBand(Number(student.soBuoiConLai ?? 0)) !== 'binh_thuong';

type Row = Record<string, unknown>;

interface StudentReader {
  repository(name: string): { withPolicy(policy: RepositoryPolicy): unknown };
}

/** The most students the "told / not told" filter reads before it cuts a page; a club has a few hundred to chase. */
const MAX_NEED_COLLECTION = 5000;

type FilterFn = (f: FilterBuilder) => FilterNode;

export interface NeedCollectionPage {
  readonly limit: number;
  readonly offset: number;
  /** Narrows the list further; it can never widen it. */
  readonly where?: FilterFn;
  /** Defaults to the worst balance first. */
  readonly sort?: unknown;
}

/**
 * One page of the students who need collecting, with the total (the page of the policy decides which students are
 * visible: a branch manager gets their branches).
 */
export async function readNeedCollection(
  database: StudentReader,
  policy: RepositoryPolicy,
  page: NeedCollectionPage,
): Promise<{ rows: Row[]; total: number }> {
  const students = database.repository('eduHocVien').withPolicy(policy) as {
    findMany(input: unknown): Promise<Row[]>;
    count(input: unknown): Promise<number>;
  };
  const filter = buildFilter((f) =>
    f.and([
      f.string('trangThai').eq('dang_hoc'),
      f.number('soBuoiConLai').lte(LOW_BALANCE_THRESHOLD),
      ...(page.where ? [page.where(f)] : []),
    ]),
  );
  const sort = page.sort ?? buildSort((s) => s.field('soBuoiConLai').asc());
  const [rows, total] = await Promise.all([
    students.findMany({ filter, sort, limit: page.limit, offset: page.offset }),
    students.count({ filter }),
  ]);
  return { rows, total: Number(total) || 0 };
}

export type ToldFilter = 'tat_ca' | 'chua_bao' | 'da_bao';

/**
 * The same page with the "was the parent told?" marks of the term each student is on. Pass `readMarks` only for a
 * caller who sees tuition; without it the told filter is ignored and no row carries a mark.
 */
export async function readNeedCollectionWithMarks<Mark>(
  database: StudentReader,
  policy: RepositoryPolicy,
  page: NeedCollectionPage & { readonly told: ToldFilter },
  readMarks?: (ids: number[]) => Promise<Map<number, Mark | null>>,
): Promise<{
  rows: ReturnType<typeof needCollectionRow<Mark>>[];
  total: number;
}> {
  let rows: Row[];
  let total: number;
  let marks = new Map<number, Mark | null>();
  const idsOf = (list: Row[]) => list.map((row) => Number(row.id));
  if (readMarks && page.told !== 'tat_ca') {
    // The mark is worked out per student, so the filter reads the whole list and cuts the page afterwards.
    const all = await readNeedCollection(database, policy, {
      ...page,
      limit: MAX_NEED_COLLECTION,
      offset: 0,
    });
    marks = await readMarks(idsOf(all.rows));
    const kept = all.rows.filter(
      (row) => (marks.get(Number(row.id)) != null) === (page.told === 'da_bao'),
    );
    total = kept.length;
    rows = kept.slice(page.offset, page.offset + page.limit);
  } else {
    ({ rows, total } = await readNeedCollection(database, policy, page));
    if (readMarks) marks = await readMarks(idsOf(rows));
  }
  return {
    rows: rows.map((row) =>
      needCollectionRow<Mark>(
        row,
        readMarks ? { daBao: marks.get(Number(row.id)) ?? null } : {},
      ),
    ),
    total,
  };
}

/** The only fields of a student that leave the server with this list. */
function needCollectionRow<Mark>(row: Row, mark: { daBao?: Mark | null }) {
  return {
    id: Number(row.id),
    ma: asText(row.ma),
    hoTen: asText(row.hoTen),
    lopId: row.lopId == null ? null : Number(row.lopId),
    soBuoiConLai: Number(row.soBuoiConLai),
    // Absent for a caller who sees no tuition.
    ...mark,
  };
}
