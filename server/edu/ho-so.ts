import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';

import type { Profile, SessionRow } from '../../shared/edu-phieu-bao.js';
import { eduError } from '../routes/edu-support.js';
import { balanceBand, needsCollection } from './can-thu.js';
import { flagPackages } from './co-canh-bao-goi.js';
import { readStudentSummary } from './kien-thuc-doc.js';
import { asText } from './names.js';
import { loadAllocations, type StudentAllocation } from './phan-bo-doc.js';
import { chunksOf, readAllRows, readRowsByIds, type Row } from './read-all.js';
import {
  ATTENDANCE_STATUSES,
  asBoolean,
  sessionsToDeduct,
  type AttendanceStatus,
} from './so-du.js';
import { isActivePayment } from './thanh-toan.js';
import { waitingSessions } from './thu-dot.js';

/**
 * Builds the student file ("Hồ sơ 360°"): everything that is worked out about one student, in one answer. The staff
 * route (`POST /hocVien/hoSo360`) and the parent portal (D4-03b) both call `buildStudentFile`, so a term, a balance or
 * "sessions studied" is worked out in one place.
 *
 * Which rows are read is the choice of the caller (`StudentFileSource`, the reader of `loadAllocations`):
 *
 * - `policy`: through the policies of a member of staff. A section whose policies are missing is `null`.
 * - `checked`: raw reads for a student the caller has already checked to be one this request may see (a parent session
 *   has no policy). Only the tables named are opened; a section that needs another one is `null`. The knowledge section
 *   is read through the curriculum policies only, so it is always `null` here.
 *
 * The answer holds what staff see (money, a parent's phone number, remarks): a caller that shows it to anybody else
 * picks the fields it may show, one by one, and never passes the object on.
 *
 * Which term a session belongs to is the allocation of `phan-bo-goi.ts` (the same one `/goiHoc/chiTiet` answers with),
 * never a running total of its own. "Sessions studied" is the sum of `soBuoiDaTru`, the number the balance is made of,
 * and "need to pay" is `can-thu.ts`, the module of the audit page and the home warning.
 */

/** The tables of the file that either source can read. */
export type StudentFileTable =
  | 'eduLop'
  | 'eduCoSo'
  | 'eduLopNhom'
  | 'eduHocVienPhuHuynh'
  | 'eduPhuHuynh'
  | 'eduDiemDanh'
  | 'eduBuoiHoc'
  | 'eduGoiHoc'
  | 'eduThanhToan'
  | 'eduSoDuNhatKy'
  | 'eduPhatSach'
  | 'eduSach';

type KnowledgeTable =
  'eduHocVienKyNang' | 'eduBuoiHocKyNang' | 'eduChuDe' | 'eduKyNang';

export type StudentFileSource =
  | {
      readonly kind: 'policy';
      /** The student must be one `eduHocVien` lets through; every other table is optional. */
      readonly policies: Readonly<
        Partial<
          Record<
            StudentFileTable | KnowledgeTable,
            RepositoryPolicy | undefined
          >
        >
      > & { readonly eduHocVien: RepositoryPolicy };
    }
  | {
      readonly kind: 'checked';
      readonly tables: readonly StudentFileTable[];
    };

/** A student has a few hundred attendance rows at most in years; the cap keeps a runaway table from a long answer. */
const MAX_MARKS = 5000;

/** The reads the file is made of, answered by one source. */
function readerOf(
  database: DatabaseManager,
  source: StudentFileSource,
  hocVienId: number,
) {
  const opens = (table: StudentFileTable): boolean =>
    source.kind === 'policy'
      ? Boolean(source.policies[table])
      : source.tables.includes(table);
  const query = database.connection().query;
  return {
    opens,

    async student(): Promise<Row | null> {
      if (source.kind === 'policy')
        return (
          (await database
            .repository('eduHocVien')
            .withPolicy(source.policies.eduHocVien)
            .findOne({ filter: { id: hocVienId } })) ?? null
        );
      return (
        (await query
          .selectFrom('eduHocVien')
          .selectAll()
          .where('id', '=', hocVienId)
          .executeTakeFirst()) ?? null
      );
    },

    /** The rows with these ids, by id; none when the table is closed. */
    async byIds(
      table: StudentFileTable,
      ids: readonly number[],
    ): Promise<Map<number, Row>> {
      if (source.kind === 'policy')
        return readRowsByIds(database, table, source.policies[table], ids);
      const rows = new Map<number, Row>();
      if (!opens(table)) return rows;
      for (const part of chunksOf([...new Set(ids)], 200))
        for (const row of await query
          .selectFrom(table)
          .selectAll()
          .where('id', 'in', part)
          .execute())
          rows.set(Number(row.id), row);
      return rows;
    },

    /** The student's rows of a table that is open, in id order; more than `max` is refused. */
    async ofStudent(table: StudentFileTable, max: number): Promise<Row[]> {
      if (!opens(table)) return [];
      if (source.kind === 'policy')
        return readAllRows(
          database,
          table,
          source.policies[table] as RepositoryPolicy,
          buildFilter((f) => f.number('hocVienId').eq(hocVienId)),
          max,
        );
      const rows: Row[] = await query
        .selectFrom(table)
        .selectAll()
        .where('hocVienId', '=', hocVienId)
        .orderBy('id')
        .execute();
      if (rows.length > max)
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_EXPORT_TOO_LARGE',
          `More than ${max} records: narrow the request to one branch, class or month.`,
        );
      return rows;
    },

    async allocation(): Promise<StudentAllocation> {
      const all = await loadAllocations(
        database,
        [hocVienId],
        source.kind === 'policy'
          ? {
              kind: 'policy',
              packages: source.policies.eduGoiHoc as RepositoryPolicy,
              ledger: source.policies.eduSoDuNhatKy as RepositoryPolicy,
            }
          : { kind: 'checked' },
      );
      return all.get(hocVienId) as StudentAllocation;
    },

    /**
     * The curriculum policies, when the caller holds everything the knowledge summary is worked out from (`edu.kienThuc`,
     * the curriculum, and the register and sessions that gaps come from).
     */
    knowledge() {
      if (source.kind !== 'policy') return null;
      const p = source.policies;
      return p.eduHocVienKyNang &&
        p.eduBuoiHocKyNang &&
        p.eduChuDe &&
        p.eduKyNang &&
        p.eduDiemDanh &&
        p.eduBuoiHoc
        ? { chuDe: p.eduChuDe, kyNang: p.eduKyNang }
        : null;
    },
  };
}

/** The file of one student; `null` when the source does not show that student. */
export async function buildStudentFile(
  database: DatabaseManager,
  source: StudentFileSource,
  hocVienId: number,
): Promise<Profile | null> {
  const read = readerOf(database, source, hocVienId);
  const student = await read.student();
  if (!student) return null;
  const query = database.connection().query;
  const lopId = student.lopId == null ? null : Number(student.lopId);
  const coSoId = student.coSoId == null ? null : Number(student.coSoId);

  const nhomId = student.nhomId == null ? null : Number(student.nhomId);
  const groups = await read.byIds('eduLopNhom', nhomId ? [nhomId] : []);
  const [classes, branches] = await Promise.all([
    read.byIds('eduLop', lopId ? [lopId] : []),
    read.byIds('eduCoSo', coSoId ? [coSoId] : []),
  ]);

  // The main contact: the parent flagged as such, else the first one the caller may see.
  let phuHuynhChinh: Profile['phuHuynhChinh'] = null;
  if (read.opens('eduHocVienPhuHuynh') && read.opens('eduPhuHuynh')) {
    const links = await read.ofStudent('eduHocVienPhuHuynh', 200);
    const parents = await read.byIds(
      'eduPhuHuynh',
      links.map((link) => Number(link.phuHuynhId)),
    );
    const ordered = [
      ...links.filter((link) => asBoolean(link.lienHeChinh)),
      ...links.filter((link) => !asBoolean(link.lienHeChinh)),
    ];
    for (const link of ordered) {
      const parent = parents.get(Number(link.phuHuynhId));
      if (!parent) continue;
      phuHuynhChinh = {
        id: Number(parent.id),
        hoTen: asText(parent.hoTen),
        soDienThoai: asText(parent.soDienThoai),
        quanHe: asText(link.quanHe),
      };
      break;
    }
  }

  // --- Tuition: terms, allocation, money --------------------------------------------------------------------
  let hocPhi: Profile['hocPhi'] = null;
  const termOfMark = new Map<number, number>();
  const packageOfMark = new Map<number, number | null>();
  const pinnedPackageOfMark = new Map<number, number>();
  const overBalance = new Set<number>();
  if (
    read.opens('eduGoiHoc') &&
    read.opens('eduThanhToan') &&
    read.opens('eduSoDuNhatKy')
  ) {
    const { packages, result } = await read.allocation();
    const payments = await read.ofStudent('eduThanhToan', 5000);
    const packageById = new Map(
      packages.map((pack) => [Number(pack.id), pack]),
    );
    const paidByPackage = new Map<number, number>();
    let unallocated = 0;
    let tongDaThanhToan = 0;
    // The book money inside a payment (L3-3a) is not tuition: `tienSach` is not a permission field, so it is read
    // for the payments the policy returned.
    const bookOf = new Map<number, number>();
    for (const part of chunksOf(
      payments.map((payment) => Number(payment.id)),
      200,
    ))
      for (const row of await query
        .selectFrom('eduThanhToan')
        .select(['id', 'tienSach'])
        .where('id', 'in', part)
        .execute())
        bookOf.set(Number(row.id), Number(row.tienSach || 0));
    for (const payment of payments) {
      // A voided payment is not money received (L3-2); it is still listed below, marked.
      if (!isActivePayment(payment)) continue;
      const amount =
        Number(payment.soTien || 0) - (bookOf.get(Number(payment.id)) ?? 0);
      tongDaThanhToan += amount;
      const goiHocId = payment.goiHocId == null ? 0 : Number(payment.goiHocId);
      if (goiHocId > 0)
        paidByPackage.set(
          goiHocId,
          (paidByPackage.get(goiHocId) ?? 0) + amount,
        );
      else unallocated += amount;
    }
    let tongSoBuoiDaMua = 0;
    let tongTienHocPhi = 0;
    // Which packages came from Lark: `ghiChu` is not a permission field, so it is read for the packages the policy
    // returned, the way the awareness score is read below.
    const fromLark = new Set<number>();
    const priorOf = new Map<number, number>();
    for (const part of chunksOf(
      packages.map((pack) => Number(pack.id)),
      200,
    ))
      for (const row of await query
        .selectFrom('eduGoiHoc')
        .select(['id', 'ghiChu', 'loai', 'daThuTruoc'])
        .where('id', 'in', part)
        .execute()) {
        // What a package collected before the ledger (L3-3b) is tuition paid, with no payment row.
        const prior = Number(row.daThuTruoc || 0);
        priorOf.set(Number(row.id), prior);
        if (
          prior > 0 &&
          asText(packageById.get(Number(row.id))?.trangThai) === 'hieu_luc'
        ) {
          paidByPackage.set(
            Number(row.id),
            (paidByPackage.get(Number(row.id)) ?? 0) + prior,
          );
          tongDaThanhToan += prior;
        }
        if (
          asText(row.ghiChu) === 'chuyen_tu_lark' &&
          asText(row.loai) === 'mua'
        )
          fromLark.add(Number(row.id));
      }
    // E-04: the warning flags of each package in effect, from the rows read above (`priorOf` is the tuition collected
    // before the ledger, read with the packages' `ghiChu`).
    const takeBacks = await query
      .selectFrom('eduSoDuNhatKy')
      .select(['goiHocId', 'thayDoi', 'lyDo'])
      .where('hocVienId', '=', hocVienId)
      .where('goiHocId', 'is not', null)
      .where('thayDoi', '<', 0)
      .execute();
    const flagsOfPackage = new Map(
      flagPackages({
        packages: packages.map((pack) => ({
          id: Number(pack.id),
          soBuoi: Number(pack.soBuoi || 0),
          donGia: Number(pack.donGia || 0),
          thanhTien: Number(pack.thanhTien || 0),
          trangThai: asText(pack.trangThai),
          daThuTruoc: priorOf.get(Number(pack.id)) ?? 0,
        })),
        payments: payments.map((payment) => ({
          goiHocId: payment.goiHocId == null ? null : Number(payment.goiHocId),
          soTien: Number(payment.soTien || 0),
          tienSach: bookOf.get(Number(payment.id)) ?? 0,
          trangThai: payment.trangThai,
        })),
        ledger: takeBacks.map((row) => ({
          goiHocId: row.goiHocId == null ? null : Number(row.goiHocId),
          thayDoi: Number(row.thayDoi || 0),
          lyDo: asText(row.lyDo),
        })),
      }).map((entry) => [entry.goiHocId, entry.flags] as const),
    );
    // A cancelled package (an opening balance replaced by the terms of Lark) is not a term of the student.
    const inEffect = (id: number | null) =>
      id === null || asText(packageById.get(id)?.trangThai) === 'hieu_luc';
    for (const pack of packages) {
      if (!inEffect(Number(pack.id))) continue;
      tongSoBuoiDaMua += Number(pack.soBuoi || 0);
      tongTienHocPhi += Number(pack.thanhTien || 0);
    }
    const cacKy = result.cacGoi
      .filter((entry) => inEffect(entry.goiHocId))
      .map((entry, index) => {
        const pack =
          entry.goiHocId === null ? undefined : packageById.get(entry.goiHocId);
        const thanhTien = Number(pack?.thanhTien || 0);
        let daThanhToan =
          entry.goiHocId === null
            ? 0
            : (paidByPackage.get(entry.goiHocId) ?? 0);
        // A payment that names no package covers the oldest term that is still open.
        if (pack && daThanhToan < thanhTien && unallocated > 0) {
          const part = Math.min(thanhTien - daThanhToan, unallocated);
          daThanhToan += part;
          unallocated -= part;
        }
        const conNo = Math.max(0, thanhTien - daThanhToan);
        let soBuoiGanTay = 0;
        for (const taken of entry.cacLanTru) {
          if (taken.ganTay === true) soBuoiGanTay += taken.soBuoi;
          if (taken.diemDanhId !== null && !termOfMark.has(taken.diemDanhId)) {
            termOfMark.set(taken.diemDanhId, index + 1);
            packageOfMark.set(taken.diemDanhId, entry.goiHocId);
            if (taken.ganTay === true && entry.goiHocId !== null)
              pinnedPackageOfMark.set(taken.diemDanhId, entry.goiHocId);
          }
        }
        return {
          kySo: index + 1,
          goiHocId: entry.goiHocId,
          loai: entry.loai,
          trangThaiGoi: pack ? asText(pack.trangThai) : 'hieu_luc',
          ngayMua: entry.ngayMua,
          soBuoi: entry.soBuoi,
          donGia: Number(pack?.donGia || 0),
          thanhTien,
          daThanhToan,
          conNo,
          // A term loaded from Lark whose payment was not found: its price is unknown, not zero, and nothing is owed.
          chuaRoTien:
            thanhTien === 0 &&
            entry.goiHocId !== null &&
            fromLark.has(entry.goiHocId),
          daDung: entry.daDung,
          conLai: entry.conLai,
          soBuoiGanTay,
          // Only present when a flag is raised, so a file with none is byte for byte what it was.
          // An object, not a list: a one-line list in the snapshot files is rewritten by Prettier and breaks the test.
          ...(entry.goiHocId !== null && flagsOfPackage.has(entry.goiHocId)
            ? {
                canhBao: Object.fromEntries(
                  (flagsOfPackage.get(entry.goiHocId) ?? []).map((flag) => [
                    flag,
                    true,
                  ]),
                ),
              }
            : {}),
          tienDo:
            entry.soBuoi > 0
              ? Math.round((entry.daDung / entry.soBuoi) * 100)
              : 0,
        };
      });
    let vuotSoDu = 0;
    for (const over of result.vuotSoDu) {
      vuotSoDu += over.soBuoi;
      if (over.diemDanhId !== null) overBalance.add(over.diemDanhId);
    }
    const kyOf = new Map(
      cacKy.flatMap((term) =>
        term.goiHocId === null ? [] : [[term.goiHocId, term.kySo] as const],
      ),
    );
    // Every payment of the student, newest first, with the term it pays for (none: "not linked to a term").
    const cacLanNop = payments
      .map((payment) => ({
        id: Number(payment.id),
        ngay: asText(payment.ngay),
        soTien: Number(payment.soTien || 0),
        soPhieu: payment.soPhieu ? asText(payment.soPhieu) : null,
        daHuy: !isActivePayment(payment),
        hinhThuc: asText(payment.hinhThuc),
        kySo:
          payment.goiHocId == null
            ? null
            : (kyOf.get(Number(payment.goiHocId)) ?? null),
      }))
      .sort((a, b) => b.ngay.localeCompare(a.ngay) || b.id - a.id);
    // Each time the parent was told about a term (`eduPhieuBao`), newest first. The table has no permission of its
    // own: it is read for the student the policy returned, inside the tuition section (`server/edu/phieu-bao.ts`).
    const marks = await query
      .selectFrom('eduPhieuBao')
      .select(['id', 'goiHocId', 'ngay', 'soBuoiConLai', 'nguoiBaoId'])
      .where('hocVienId', '=', hocVienId)
      .execute();
    const markerIds = [
      ...new Set(
        marks.flatMap((mark) =>
          mark.nguoiBaoId == null ? [] : [asText(mark.nguoiBaoId)],
        ),
      ),
    ];
    const markerNames = new Map<string, string>();
    if (markerIds.length > 0)
      for (const user of await query
        .selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', markerIds)
        .execute())
        markerNames.set(asText(user.id), asText(user.name));
    const cacLanBao = marks
      .map((mark) => ({
        id: Number(mark.id),
        goiHocId: mark.goiHocId == null ? null : Number(mark.goiHocId),
        ngay: asText(mark.ngay),
        soBuoiConLai: Number(mark.soBuoiConLai || 0),
        // The staff member who marked it: a name only.
        nguoiBao: markerNames.get(asText(mark.nguoiBaoId)) ?? '',
      }))
      .sort((a, b) => b.ngay.localeCompare(a.ngay) || b.id - a.id);
    hocPhi = {
      cacKy,
      cacLanNop,
      cacLanBao,
      vuotSoDu,
      tongSoBuoiDaMua,
      tongTienHocPhi,
      tongDaThanhToan,
      tongConNo: Math.max(0, tongTienHocPhi - tongDaThanhToan),
    };
  }

  // --- Sessions -----------------------------------------------------------------------------------------------
  let buoiHoc: SessionRow[] | null = null;
  let tongSoBuoiDaHoc: number | null = null;
  if (read.opens('eduDiemDanh') && read.opens('eduBuoiHoc')) {
    const marks = await read.ofStudent('eduDiemDanh', MAX_MARKS);
    const sessions = await read.byIds(
      'eduBuoiHoc',
      marks.map((mark) => Number(mark.buoiHocId)),
    );
    const sessionClasses = await read.byIds(
      'eduLop',
      [...sessions.values()].map((session) => Number(session.lopId)),
    );
    // The awareness score and `tinhVaoSoDu` are not permission fields: they are read for the attendance rows the
    // policy returned.
    const scores = new Map<number, number>();
    const uncountedMarkIds = new Set<number>();
    for (const part of chunksOf(
      marks.map((mark) => Number(mark.id)),
      200,
    )) {
      for (const row of await query
        .selectFrom('eduDiemDanh')
        .select(['id', 'yThucDiem', 'tinhVaoSoDu'])
        .where('id', 'in', part)
        .execute()) {
        if (row.yThucDiem != null)
          scores.set(Number(row.id), Number(row.yThucDiem));
        if (row.tinhVaoSoDu != null && !asBoolean(row.tinhVaoSoDu))
          uncountedMarkIds.add(Number(row.id));
      }
    }
    // Uncounted historical rows (`tinhVaoSoDu = false`, `soBuoiDaTru = 0`) whose status would deduct under the
    // session's rule can still be assigned to a tuition term (which turns on counting and writes the ledger row).
    const uncountedDeductible = new Set<number>();
    if (hocPhi !== null && uncountedMarkIds.size > 0) {
      const candidateMarks = marks.filter(
        (mark) =>
          uncountedMarkIds.has(Number(mark.id)) &&
          Math.max(0, Number(mark.soBuoiDaTru || 0)) === 0,
      );
      const ruleSessionIds = [
        ...new Set(candidateMarks.map((mark) => Number(mark.buoiHocId))),
      ];
      const sessionRules = new Map<
        number,
        { coPhep: boolean; khongPhep: boolean }
      >();
      for (const part of chunksOf(ruleSessionIds, 200)) {
        for (const row of await query
          .selectFrom('eduBuoiHoc')
          .select(['id', 'truVangCoPhep', 'truVangKhongPhep'])
          .where('id', 'in', part)
          .execute()) {
          sessionRules.set(Number(row.id), {
            coPhep: asBoolean(row.truVangCoPhep),
            khongPhep: asBoolean(row.truVangKhongPhep),
          });
        }
      }
      for (const mark of candidateMarks) {
        const status = asText(mark.trangThai);
        if (!(ATTENDANCE_STATUSES as readonly string[]).includes(status))
          continue;
        const rule = sessionRules.get(Number(mark.buoiHocId));
        if (
          sessionsToDeduct(
            status as AttendanceStatus,
            rule?.coPhep ?? false,
            rule?.khongPhep ?? false,
          ) > 0
        ) {
          uncountedDeductible.add(Number(mark.id));
        }
      }
    }
    const rows = marks
      .flatMap((mark) => {
        const session = sessions.get(Number(mark.buoiHocId));
        return session ? [{ mark, session }] : [];
      })
      .sort(
        (a, b) =>
          asText(a.session.ngay).localeCompare(asText(b.session.ngay)) ||
          asText(a.session.gioBatDau).localeCompare(
            asText(b.session.gioBatDau),
          ) ||
          Number(a.mark.id) - Number(b.mark.id),
      );
    let studied = 0;
    buoiHoc = rows.map(({ mark, session }, index) => {
      const markId = Number(mark.id);
      const deducted = Math.max(0, Number(mark.soBuoiDaTru || 0));
      studied += deducted;
      const lop = sessionClasses.get(Number(session.lopId));
      return {
        diemDanhId: markId,
        buoiHocId: Number(mark.buoiHocId),
        stt: index + 1,
        ngay: asText(session.ngay),
        gioBatDau: asText(session.gioBatDau),
        gioKetThuc: asText(session.gioKetThuc),
        lopId: session.lopId == null ? null : Number(session.lopId),
        lopTen: lop ? asText(lop.ten) : null,
        trangThai: asText(mark.trangThai),
        daLamBtvn: asBoolean(mark.daLamBtvn),
        yThucDiem: scores.get(markId) ?? null,
        nhanXet: mark.nhanXet ? asText(mark.nhanXet) : '',
        soBuoiDaTru: deducted,
        // `null` when the caller sees no tuition, or when the row deducted nothing (so it belongs to no term).
        kySo: termOfMark.get(markId) ?? null,
        goiHocId: packageOfMark.get(markId) ?? null,
        ganTayGoiHocId: pinnedPackageOfMark.get(markId) ?? null,
        ...(uncountedDeductible.has(markId) ? { chuaTinhSoDu: true } : {}),
        vuotSoDu: overBalance.has(markId),
      };
    });
    tongSoBuoiDaHoc = studied;
  }

  // --- Books handed out and the book fund -----------------------------------------------------------------
  let sach: Profile['sach'] = null;
  if (read.opens('eduPhatSach')) {
    // A cancelled handout was never given (V-23).
    const handouts = (await read.ofStudent('eduPhatSach', 5000)).filter(
      (handout) => handout.trangThai !== 'da_huy',
    );
    const catalog = await read.byIds(
      'eduSach',
      handouts.map((handout) => Number(handout.sachId)),
    );
    // `tienSach` is already net of the discount (`tienSach = giaBan - uuDai`, see `/phatSach/ghi`).
    let daPhat = 0;
    const cacLanPhat = handouts
      .sort(
        (a, b) =>
          asText(a.ngay).localeCompare(asText(b.ngay)) ||
          Number(a.id) - Number(b.id),
      )
      .map((handout) => {
        const book = catalog.get(Number(handout.sachId));
        const tienSach = Math.max(0, Number(handout.tienSach || 0));
        daPhat += tienSach;
        return {
          id: Number(handout.id),
          sachId: Number(handout.sachId),
          kyHieu: book ? asText(book.kyHieu) : '',
          tenSach: book ? asText(book.ten) : '',
          ngay: asText(handout.ngay),
          giaBia: book ? Number(book.giaBia || 0) : null,
          uuDai: Number(handout.uuDai || 0),
          tienSach,
          ghiChu: handout.ghiChu ? asText(handout.ghiChu) : '',
        };
      });
    // Book money paid is not a permission field: summed for the student the policy returned.
    const paid = await query
      .selectFrom('eduNopSach')
      .select(['soTien', 'trangThai'])
      .where('hocVienId', '=', hocVienId)
      .execute();
    const daNop = paid
      .filter((row) => row.trangThai !== 'da_huy')
      .reduce((sum, row) => sum + Number(row.soTien || 0), 0);
    sach = {
      cacLanPhat,
      daPhat,
      daNop,
      conLai: daNop - daPhat,
      congNo: Math.max(0, daPhat - daNop),
    };
  }

  // What the student has learned (GĐ 4): the share of the level and the gaps still open. `null` when the caller does
  // not hold what it takes to read them (`edu.kienThuc`, the curriculum, and the register and sessions that gaps
  // are worked out from).
  const knowledge = read.knowledge();
  const kienThuc = knowledge
    ? await readStudentSummary(database, knowledge, {
        id: hocVienId,
        lopId,
        nhomId,
        levelKey: asText(student.levelKey),
      })
    : null;

  const soBuoiConLai = Number(student.soBuoiConLai || 0);
  return {
    hocVien: {
      id: Number(student.id),
      ma: asText(student.ma),
      hoTen: asText(student.hoTen),
      levelKey: asText(student.levelKey),
      trangThai: asText(student.trangThai) || 'dang_hoc',
      lopId,
      lopTen: lopId
        ? classes.get(lopId)
          ? asText(classes.get(lopId)?.ten)
          : null
        : null,
      nhomId,
      nhomTen: nhomId
        ? groups.get(nhomId)
          ? asText(groups.get(nhomId)?.ten)
          : null
        : null,
      coSoId,
      coSoTen: coSoId
        ? branches.get(coSoId)
          ? asText(branches.get(coSoId)?.ten)
          : null
        : null,
    },
    phuHuynhChinh,
    tongHop: {
      soBuoiConLai,
      // Sessions paid in an instalment that is waiting for the balance to run out (L3-3a); tuition section only.
      soBuoiChoCong: hocPhi
        ? await waitingSessions({ query }, hocVienId)
        : null,
      dai: balanceBand(soBuoiConLai),
      canThu: needsCollection(student),
      tongSoBuoiDaMua: hocPhi?.tongSoBuoiDaMua ?? null,
      tongSoBuoiDaHoc,
      vuotSoDu: hocPhi?.vuotSoDu ?? null,
      tongTienHocPhi: hocPhi?.tongTienHocPhi ?? null,
      tongDaThanhToan: hocPhi?.tongDaThanhToan ?? null,
      tongConNoHocPhi: hocPhi?.tongConNo ?? null,
      tienSachDaPhat: sach?.daPhat ?? null,
      tienSachDaNop: sach?.daNop ?? null,
      quySach: sach?.conLai ?? null,
      congNoSach: sach?.congNo ?? null,
    },
    hocPhi,
    buoiHoc,
    sach,
    kienThuc,
  };
}
