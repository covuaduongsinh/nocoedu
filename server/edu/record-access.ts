import { defineRecordAccess } from '@nocobase/authorization/core';
import type { AppAuthorization } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager } from '@nocobase/db';

import { buildFilter } from '@nocobase/repository-input';

import { extraLessons } from './ca-them.js';
import { BOOKING_ACTIVE, BOOKING_MAKEUP } from './danh-sach-buoi.js';
import { anyOf, anyOfNode } from './filters.js';
import { addDays, todayVn } from './so-du.js';

/**
 * The three data scopes of NocoEdu.
 *
 * - `recordAccess.allRecords` (built in): every record, for administrators and accountants.
 * - `edu.myBranches`: records of the branches the user manages (table `eduCoSoQuanLy`).
 * - `edu.myClasses`: records of the classes the user teaches (`eduLop.hlvId`).
 *
 * A resolver answers `false` — never "all records" — when the user has no branch or class, so a coach with no class
 * sees nothing. The lookups are trusted internal queries; their results only narrow what the caller may read.
 */
export const MY_BRANCHES = 'edu.myBranches';
export const MY_CLASSES = 'edu.myClasses';
/**
 * `edu.mySessions`: what `edu.myClasses` gives for sessions, attendance and the student list, plus the sessions whose
 * actual teacher (`eduBuoiHoc.hlvId`) is the user from yesterday to tomorrow, so a substitute can open the register
 * and nothing else of the class (notes, groups, tests, skills, level-ups, balances stay on `edu.myClasses`).
 */
export const MY_SESSIONS = 'edu.mySessions';
/** Days before and after today in which a substitute sees the sessions given to them. */
export const SUBSTITUTE_WINDOW_DAYS = 1;
/**
 * How far back a coach reads and corrects every line of the registers of their own classes, including the lines of
 * students who have since moved or who came to make up a lesson (V-05).
 */
export const OWN_REGISTER_DAYS = 180;
/** How long before the first day and after the last one a coach reads the record of an extra student. */
const EXTRA_MARGIN_DAYS = 7;
const SESSION_COLLECTIONS = [
  'eduBuoiHoc',
  'eduDiemDanh',
  'eduHocVien',
] as const;

const SCOPED_COLLECTIONS = [
  'eduCoSo',
  'eduLop',
  'eduLopLich',
  'eduLopNhom',
  'eduHocVien',
  'eduHocVienChuyenNhom',
  'eduHocVienKyNang',
  'eduBuoiHocKyNang',
  'eduBaiKiemTra',
  'eduKetQuaKiemTra',
  'eduHocVienLenCap',
  'eduPhuHuynh',
  'eduHocVienPhuHuynh',
  'eduDongY',
  'eduBuoiHoc',
  'eduDiemDanh',
  'eduGoiHoc',
  'eduThanhToan',
  'eduPhatSach',
  'eduLienHe',
  'eduSachHoc',
  'eduSoDuNhatKy',
  'eduNhanXetThang',
  'eduCoSoQuanLy',
  'eduXuatDuLieuNhatKy',
  'eduQuy',
  'eduSoQuy',
  'eduTuongTac',
  'eduHocVienTrangThai',
  'eduDeNghiThu',
  'eduBaoLuu',
  'eduChoXepLop',
  'eduPhanAnh',
  'eduHocThu',
  'eduSuKien',
  'eduSuKienDangKy',
  'eduChienDich',
  'eduLinkPhuHuynh',
  'eduYeuCauGiaHan',
  'eduChungNhan',
  'eduViec',
] as const;

type Query = ReturnType<DatabaseManager['connection']>['query'];

interface Scope {
  readonly coSoIds: readonly number[];
  readonly lopIds: readonly number[];
  readonly hocVienIds: readonly number[];
  /** Students of other classes who come to a class of the coach every week (V-06). */
  readonly extraIds?: readonly number[];
}

const ids = (rows: readonly { id?: unknown }[], key = 'id'): number[] =>
  rows.map((row) => Number((row as Record<string, unknown>)[key]));

async function branchScope(query: Query, userId: string): Promise<Scope> {
  const links = await query
    .selectFrom('eduCoSoQuanLy')
    .select('coSoId')
    .where('userId', '=', userId)
    .execute();
  const coSoIds = ids(links, 'coSoId');
  if (!coSoIds.length) return { coSoIds, lopIds: [], hocVienIds: [] };
  const lops = await query
    .selectFrom('eduLop')
    .select('id')
    .where('coSoId', 'in', coSoIds)
    .execute();
  const students = await query
    .selectFrom('eduHocVien')
    .select('id')
    .where('coSoId', 'in', coSoIds)
    .execute();
  return { coSoIds, lopIds: ids(lops), hocVienIds: ids(students) };
}

async function classScope(query: Query, userId: string): Promise<Scope> {
  const lops = await query
    .selectFrom('eduLop')
    .select(['id', 'coSoId'])
    .where('hlvId', '=', userId)
    .execute();
  const lopIds = ids(lops);
  if (!lopIds.length) return { coSoIds: [], lopIds, hocVienIds: [] };
  const students = await query
    .selectFrom('eduHocVien')
    .select('id')
    .where('lopId', 'in', lopIds)
    .execute();
  // A week's margin on both sides: a coach prepares the first lesson and corrects the last one.
  const today = todayVn();
  const extraIds = (
    await extraLessons(query, { lopIds }, addDays(today, -EXTRA_MARGIN_DAYS))
  )
    .filter((row) => row.tuNgay <= addDays(today, EXTRA_MARGIN_DAYS))
    .map((row) => row.hocVienId);
  return {
    coSoIds: [...new Set(ids(lops, 'coSoId'))],
    lopIds,
    hocVienIds: [...new Set([...ids(students), ...extraIds])],
    extraIds: [...new Set(extraIds)],
  };
}

/**
 * The lessons of the coach's own classes where somebody who is not their student has, or may get, a line: a student
 * who moved, a make-up student, a trial child. Only these are added to the attendance scope: listing every lesson of
 * every class would make each read of the register slow.
 */
async function registersWithVisitors(
  query: Query,
  own: Scope,
  since: string,
): Promise<number[]> {
  if (!own.lopIds.length) return [];
  const lopIds = [...own.lopIds];
  const marked = query
    .selectFrom('eduDiemDanh as mark')
    .innerJoin('eduBuoiHoc as lesson', 'lesson.id', 'mark.buoiHocId')
    .select('lesson.id as id')
    .where('lesson.lopId', 'in', lopIds)
    .where('lesson.ngay', '>=', since);
  const moved = await (
    own.hocVienIds.length
      ? marked.where('mark.hocVienId', 'not in', [...own.hocVienIds])
      : marked
  ).execute();
  const makeUps = await query
    .selectFrom('eduDangKyBuoi as booking')
    .innerJoin('eduBuoiHoc as lesson', (join) =>
      join
        .onRef('lesson.lopId', '=', 'booking.lopId')
        .onRef('lesson.ngay', '=', 'booking.ngay')
        .onRef('lesson.gioBatDau', '=', 'booking.gioBatDau'),
    )
    .select('lesson.id as id')
    .where('booking.lopId', 'in', lopIds)
    .where('booking.ngay', '>=', since)
    .where('booking.loai', '=', BOOKING_MAKEUP)
    .where('booking.trangThai', '=', BOOKING_ACTIVE)
    .execute();
  const trials = await query
    .selectFrom('eduHocThu as trial')
    .innerJoin('eduBuoiHoc as lesson', (join) =>
      join
        .onRef('lesson.lopId', '=', 'trial.lopId')
        .onRef('lesson.ngay', '=', 'trial.ngay'),
    )
    .select('lesson.id as id')
    .where('trial.lopId', 'in', lopIds)
    .where('trial.ngay', '>=', since)
    .execute();
  return [...new Set(ids([...moved, ...makeUps, ...trials]))];
}

async function sessionScope(query: Query, userId: string) {
  const own = await classScope(query, userId);
  const today = todayVn();
  const given = await query
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId'])
    .where('hlvId', '=', userId)
    .where('ngay', '>=', addDays(today, -SUBSTITUTE_WINDOW_DAYS))
    .where('ngay', '<=', addDays(today, SUBSTITUTE_WINDOW_DAYS))
    .execute();
  // An assistant or co-teacher (D3-01b) opens the same sessions in the same window, and nothing else of the class.
  const assisting = await query
    .selectFrom('eduBuoiHocGiaoVien')
    .select(['buoiHocId', 'lopId'])
    .where('userId', '=', userId)
    .where('ngay', '>=', addDays(today, -SUBSTITUTE_WINDOW_DAYS))
    .where('ngay', '<=', addDays(today, SUBSTITUTE_WINDOW_DAYS))
    .execute();
  const visitorRegisters = await registersWithVisitors(
    query,
    own,
    addDays(today, -OWN_REGISTER_DAYS),
  );
  return {
    ...own,
    visitorRegisters,
    buoiHocIds: [...new Set([...ids(given), ...ids(assisting, 'buoiHocId')])],
    givenLopIds: [
      ...new Set([...ids(given, 'lopId'), ...ids(assisting, 'lopId')]),
    ],
  };
}

async function parentIds(
  query: Query,
  hocVienIds: readonly number[],
): Promise<number[]> {
  if (!hocVienIds.length) return [];
  const links = await query
    .selectFrom('eduHocVienPhuHuynh')
    .select('phuHuynhId')
    .where('hocVienId', 'in', hocVienIds)
    .execute();
  return ids(links, 'phuHuynhId');
}

export function registerEduRecordAccess(
  authz: AppAuthorization,
  database: DatabaseManager,
): void {
  const resolve = async (
    mode: 'branches' | 'classes',
    userId: string,
    collection: string,
  ) => {
    const query = database.connection().query;
    const scope =
      mode === 'branches'
        ? await branchScope(query, userId)
        : await classScope(query, userId);
    switch (collection) {
      case 'eduCoSo':
        return scope.coSoIds.length ? anyOf('id', scope.coSoIds) : false;
      case 'eduCoSoQuanLy':
        // Only a branch manager scope can see who manages the branch; a coach has no business there.
        return mode === 'branches' && scope.coSoIds.length
          ? anyOf('coSoId', scope.coSoIds)
          : false;
      case 'eduQuy':
      case 'eduSoQuy':
        // The cash book: only a branch manager sees it, and only the funds and entries of their branch (a shared fund
        // has no branch, so only an administrator or accountant with all records sees it). A coach never sees money.
        return mode === 'branches' && scope.coSoIds.length
          ? anyOf('coSoId', scope.coSoIds)
          : false;
      case 'eduHocVienTrangThai':
      case 'eduDeNghiThu':
      case 'eduBaoLuu':
      case 'eduChoXepLop':
      case 'eduPhanAnh':
      case 'eduTuongTac':
      case 'eduLienHe':
      case 'eduViec':
        // Admissions and the care log belong to a branch (a column of the row itself, so a row made in this request is
        // in scope); a coach (class scope) has no business with a family that has not enrolled. So does a task of the
        // to-do list (E-01): a coach reads only their own tasks, by author or assignee, which the routes check without a
        // scope, and a task of the whole club (no branch) is in no branch scope.
        return mode === 'branches' && scope.coSoIds.length
          ? anyOf('coSoId', scope.coSoIds)
          : false;
      case 'eduLop':
        // Structural filters (a column of the row itself) so a row created in this request is already in scope.
        return mode === 'branches'
          ? scope.coSoIds.length
            ? anyOf('coSoId', scope.coSoIds)
            : false
          : scope.lopIds.length
            ? anyOf('id', scope.lopIds)
            : false;
      case 'eduLopLich':
      case 'eduLopNhom':
      case 'eduBuoiHocKyNang':
      case 'eduBuoiHoc':
      case 'eduNhanXetThang':
        return scope.lopIds.length ? anyOf('lopId', scope.lopIds) : false;
      case 'eduChienDich':
        // A branch manager sees the campaigns of their branches and those of the whole club (no branch).
        return mode === 'branches' && scope.coSoIds.length
          ? buildFilter((f) =>
              f.or([
                anyOfNode(f, 'coSoId', scope.coSoIds),
                f.number('coSoId').empty(),
              ]),
            )
          : false;
      case 'eduSuKien':
      case 'eduSuKienDangKy':
        // An event belongs to a branch: its manager, and the coaches who teach there (they check people in).
        return scope.coSoIds.length ? anyOf('coSoId', scope.coSoIds) : false;
      case 'eduHocThu':
      case 'eduBaiKiemTra':
        // A trial lesson and a test name their own branch and class: structural filters on the row, so a test made in this request is in scope.
        return mode === 'branches'
          ? scope.coSoIds.length
            ? anyOf('coSoId', scope.coSoIds)
            : false
          : scope.lopIds.length
            ? anyOf('lopId', scope.lopIds)
            : false;
      case 'eduHocVien':
        if (mode === 'branches')
          return scope.coSoIds.length ? anyOf('coSoId', scope.coSoIds) : false;
        if (!scope.lopIds.length) return false;
        return scope.extraIds?.length
          ? buildFilter((f) =>
              f.or([
                anyOfNode(f, 'lopId', scope.lopIds),
                anyOfNode(f, 'id', scope.extraIds ?? []),
              ]),
            )
          : anyOf('lopId', scope.lopIds);
      case 'eduPhuHuynh': {
        const parents = await parentIds(query, scope.hocVienIds);
        return parents.length ? anyOf('id', parents) : false;
      }
      case 'eduYeuCauGiaHan':
        // A renewal request follows the student: the manager of the branch the child is at now answers it. The row's
        // `coSoId` only records where the child was when the parent asked.
        return mode === 'branches' && scope.hocVienIds.length
          ? anyOf('hocVienId', scope.hocVienIds)
          : false;
      case 'eduLinkPhuHuynh': {
        // The portal link of a parent (D4-01a): only a branch manager scope, over the parents of their branches.
        if (mode !== 'branches') return false;
        const parents = await parentIds(query, scope.hocVienIds);
        return parents.length ? anyOf('phuHuynhId', parents) : false;
      }
      case 'eduThanhToan':
      case 'eduPhatSach':
      case 'eduSachHoc':
      case 'eduGoiHoc':
      case 'eduSoDuNhatKy':
      case 'eduDiemDanh':
      case 'eduDongY':
      case 'eduHocVienLenCap':
      case 'eduChungNhan':
      case 'eduHocVienChuyenNhom':
      case 'eduHocVienKyNang':
      case 'eduKetQuaKiemTra':
      case 'eduHocVienPhuHuynh':
        return scope.hocVienIds.length
          ? anyOf('hocVienId', scope.hocVienIds)
          : false;
      default:
        return false;
    }
  };

  authz.recordAccess.define(
    defineRecordAccess(MY_BRANCHES, (access) =>
      access
        .title('Cơ sở của tôi')
        .collections(...SCOPED_COLLECTIONS)
        .resolver(({ principal, collection }) =>
          principal.type === 'user'
            ? resolve('branches', principal.id, collection)
            : false,
        ),
    ),
  );
  authz.recordAccess.define(
    defineRecordAccess(MY_CLASSES, (access) =>
      access
        .title('Lớp tôi dạy')
        .collections(...SCOPED_COLLECTIONS)
        .resolver(({ principal, collection }) =>
          principal.type === 'user'
            ? resolve('classes', principal.id, collection)
            : false,
        ),
    ),
  );
  authz.recordAccess.define(
    defineRecordAccess(MY_SESSIONS, (access) =>
      access
        .title('Lớp và buổi tôi dạy')
        .collections(...SESSION_COLLECTIONS)
        .resolver(async ({ principal, collection }) => {
          if (principal.type !== 'user') return false;
          const scope = await sessionScope(
            database.connection().query,
            principal.id,
          );
          const orOf = (
            parts: readonly {
              field: string;
              values: readonly number[];
            }[],
          ) => {
            const used = parts.filter((part) => part.values.length > 0);
            if (!used.length) return false;
            return buildFilter((f) =>
              f.or(used.map((part) => anyOfNode(f, part.field, part.values))),
            );
          };
          switch (collection) {
            case 'eduBuoiHoc':
              // Structural columns of the row: a session made in this request is in scope.
              return orOf([
                { field: 'lopId', values: scope.lopIds },
                { field: 'id', values: scope.buoiHocIds },
              ]);
            case 'eduDiemDanh':
              return orOf([
                { field: 'hocVienId', values: scope.hocVienIds },
                {
                  field: 'buoiHocId',
                  values: [
                    ...new Set([
                      ...scope.buoiHocIds,
                      ...scope.visitorRegisters,
                    ]),
                  ],
                },
              ]);
            case 'eduHocVien': {
              const lopIds = [
                ...new Set([...scope.lopIds, ...scope.givenLopIds]),
              ];
              return orOf([
                { field: 'lopId', values: lopIds },
                { field: 'id', values: scope.extraIds ?? [] },
              ]);
            }
            default:
              return false;
          }
        }),
    ),
  );
}
