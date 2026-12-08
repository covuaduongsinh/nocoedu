/**
 * The `--update` mode of `edu import-lark`: rows an earlier run imported are matched by the Lark record id they keep in
 * `externalId` and edited in place. Lark is the source of truth for the columns the import fills (until the coaches mark
 * attendance in NocoEdu); an empty Lark cell never clears a value, and nothing is ever deleted: a row that is gone from
 * Lark is only listed. New rows are written by `ghi.ts` before this runs, in the same transaction.
 */
import { statusWithClass } from '../../../shared/edu-hoc-vien-status.js';
import type { DatabaseManager } from '@nocobase/db';

import { levelOrder } from '../levels.js';
import { asText } from '../names.js';
import { asBoolean, sessionsToDeduct } from '../so-du.js';
import type { Plan } from './ke-hoach.js';
import type { BaoCaoHocPhi } from './nap-hoc-phi.js';
import type { LarkData } from './nguon.js';
import type { SachPlan } from './sach.js';
import type { ThanhToanPlan } from './thanh-toan.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];
type Row = Record<string, unknown>;

/** One row edited: the table, its Lark id and the names of the columns (never the values). */
export interface DongCapNhat {
  readonly table: string;
  readonly id: string;
  readonly fields: readonly string[];
}

/** One change Lark asks for that is not made, with its reason code. */
export interface DongBoQua {
  readonly table: string;
  readonly id: string;
  readonly code: string;
}

/** Attendance rows `chuyenDiemDanh` moved or re-keyed before the new rows were written. */
export interface DiemDanhDaChuyen {
  /** Lark id → the columns changed. */
  readonly rows: ReadonlyMap<string, readonly string[]>;
  /** The new Lark ids that took over a stored row: not to be inserted. */
  readonly adopted: ReadonlySet<string>;
}
export const KHONG_CHUYEN: DiemDanhDaChuyen = {
  rows: new Map(),
  adopted: new Set(),
};

export interface CapNhatKetQua {
  /** The tuition correction run at the end (see `nap-hoc-phi.ts`). */
  readonly hocPhi?: BaoCaoHocPhi;
  readonly rows: readonly DongCapNhat[];
  readonly skipped: readonly DongBoQua[];
  /** Lark handouts holding 0 because the book had no price then: listed for a decision, never filled in. */
  readonly phatSachChuaCoGia: readonly string[];
  /** Rows of NocoEdu whose Lark record is gone: listed only. */
  readonly missing: readonly { table: string; ids: readonly string[] }[];
  /** Students already in NocoEdu whose balance this run moves. */
  readonly balances: readonly {
    externalCode: string;
    truoc: number;
    sau: number;
  }[];
}

const same = (stored: unknown, next: unknown): boolean => {
  if (typeof next === 'boolean') return asBoolean(stored) === next;
  if (typeof next === 'number')
    return stored !== null && Number(stored) === next;
  if (next === null) return stored === null;
  return stored !== null && asText(stored) === next;
};

/** The columns of `next` that differ from the stored row. `undefined` means "Lark says nothing": left as it is. */
function diff(stored: Row, next: Row): Row {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([name, value]) => value !== undefined && !same(stored[name], value),
    ),
  );
}

async function byKey(q: Query, table: string): Promise<Map<string, Row>> {
  const rows = await q
    .selectFrom(table)
    .selectAll()
    .where('externalId', 'is not', null)
    .execute();
  return new Map(rows.map((row) => [asText(row.externalId), row]));
}

/**
 * Before new attendance is inserted: a row whose day or class changed on Lark moves to its session, and a row deleted
 * and typed again on Lark (the old id gone, a new id for the same student and session) keeps its stored row under the
 * new id, so the session is never counted twice. Moves are repeated while one frees the place another waits for.
 */
export async function chuyenDiemDanh(
  q: Query,
  plan: Plan,
  data: LarkData,
  sessionIds: ReadonlyMap<string, number>,
  studentIds: ReadonlyMap<string, number>,
): Promise<DiemDanhDaChuyen> {
  const rows = new Map<string, string[]>();
  const adopted = new Set<string>();
  const stored = await q.selectFrom('eduDiemDanh').selectAll().execute();
  const pairOf = (buoi: number, hocVien: number) => `${buoi}|${hocVien}`;
  const holder = new Map(
    stored.map((row) => [
      pairOf(Number(row.buoiHocId), Number(row.hocVienId)),
      row,
    ]),
  );
  const byExternal = new Map(
    stored
      .filter((row) => row.externalId !== null)
      .map((row) => [asText(row.externalId), row]),
  );
  let waiting = plan.diemDanh.filter((row) => row.action === 'trung');
  for (let moved = true; moved;) {
    moved = false;
    const next: typeof waiting = [];
    for (const row of waiting) {
      const old = byExternal.get(row.externalId);
      const target = sessionIds.get(row.buoiKey);
      const hocVienId = studentIds.get(row.hocVienKey);
      if (!old || target === undefined || Number(old.hocVienId) !== hocVienId)
        continue;
      const from = Number(old.buoiHocId);
      if (from === target) continue;
      if (holder.has(pairOf(target, hocVienId))) {
        next.push(row);
        continue;
      }
      await q
        .updateTable('eduDiemDanh')
        .set({ buoiHocId: target })
        .where('id', '=', Number(old.id))
        .execute();
      holder.delete(pairOf(from, hocVienId));
      holder.set(pairOf(target, hocVienId), { ...old, buoiHocId: target });
      rows.set(row.externalId, ['buoiHocId']);
      moved = true;
    }
    waiting = next;
  }
  const onLark = new Set(data.nhanXet.map((record) => record.recordId));
  for (const row of plan.diemDanh) {
    if (row.action !== 'tao') continue;
    const target = sessionIds.get(row.buoiKey);
    const hocVienId = studentIds.get(row.hocVienKey);
    if (target === undefined || hocVienId === undefined) continue;
    const old = holder.get(pairOf(target, hocVienId));
    const oldKey = old?.externalId == null ? '' : asText(old.externalId);
    if (!old || !oldKey || oldKey.startsWith('lark:') || onLark.has(oldKey))
      continue;
    await q
      .updateTable('eduDiemDanh')
      .set({ externalId: row.externalId })
      .where('id', '=', Number(old.id))
      .execute();
    rows.set(row.externalId, ['externalId']);
    adopted.add(row.externalId);
  }
  return { rows, adopted };
}

export async function ghiCapNhat(
  q: Query,
  plan: Plan,
  options: {
    userId: string;
    thanhToan?: ThanhToanPlan;
    sach?: SachPlan;
    replaced?: DiemDanhDaChuyen;
  },
): Promise<{ rows: DongCapNhat[]; skipped: DongBoQua[] }> {
  const rows: DongCapNhat[] = [];
  const skipped: DongBoQua[] = [];

  const replaced = options.replaced ?? KHONG_CHUYEN;
  /** Writes the columns that differ and records their names. */
  const apply = async (
    table: string,
    dbTable: string,
    key: string,
    stored: Row,
    next: Row,
    derived: Row = {},
  ): Promise<boolean> => {
    const changed = diff(stored, next);
    const fields = Object.keys(changed);
    if (fields.length === 0) return false;
    await q
      .updateTable(dbTable)
      .set({ ...changed, ...derived })
      .where('id', '=', Number(stored.id))
      .execute();
    rows.push({ table, id: key, fields });
    return true;
  };

  const branches = await byKey(q, 'eduCoSo');
  const branchId = (key: string): number | undefined => {
    const row = branches.get(key);
    return row ? Number(row.id) : undefined;
  };

  // Classes (not the two fallback classes the import makes itself) and their timetable.
  const classes = await byKey(q, 'eduLop');
  for (const row of plan.lop) {
    const stored = classes.get(row.externalId);
    if (row.action !== 'trung' || !stored || row.externalId.startsWith('lark:'))
      continue;
    await apply('lop', 'eduLop', row.externalId, stored, {
      ten: row.ten,
      coSoId: branchId(row.coSoKey),
      hlvId: row.hlvId ?? undefined,
    });
  }
  const timetable = await byKey(q, 'eduLopLich');
  for (const row of plan.lopLich) {
    const stored = timetable.get(row.externalId);
    if (row.action !== 'trung' || !stored || row.externalId.startsWith('lark:'))
      continue;
    await apply('lopLich', 'eduLopLich', row.externalId, stored, {
      thu: row.thu,
      gioBatDau: row.gioBatDau,
      gioKetThuc: row.gioKetThuc,
    });
  }

  // Parents. The phone number is unique: a number another parent holds is not taken.
  const parents = await byKey(q, 'eduPhuHuynh');
  const phoneHolder = new Map(
    (
      await q.selectFrom('eduPhuHuynh').select(['id', 'soDienThoai']).execute()
    ).map((row) => [asText(row.soDienThoai), Number(row.id)]),
  );
  for (const row of plan.phuHuynh) {
    const stored = parents.get(row.externalId);
    if (row.action !== 'trung' || !stored) continue;
    const holder = phoneHolder.get(row.soDienThoai);
    const taken = holder !== undefined && holder !== Number(stored.id);
    if (taken)
      skipped.push({
        table: 'phuHuynh',
        id: row.externalId,
        code: 'SDT_DA_CO',
      });
    const changed = await apply(
      'phuHuynh',
      'eduPhuHuynh',
      row.externalId,
      stored,
      {
        hoTen: row.hoTen,
        soDienThoai: taken ? undefined : row.soDienThoai,
        email: row.email ?? undefined,
        zalo: row.zalo ?? undefined,
      },
    );
    if (changed && !taken) {
      phoneHolder.delete(asText(stored.soDienThoai));
      phoneHolder.set(row.soDienThoai, Number(stored.id));
    }
  }

  // Students, and the relation of the parent links they already have.
  const students = await byKey(q, 'eduHocVien');
  const defaultLevel = new Set(
    plan.warnings
      .filter((w) => w.table === 'hocVien' && w.code === 'CAP_MAC_DINH')
      .map((w) => w.id),
  );
  const links = await q.selectFrom('eduHocVienPhuHuynh').selectAll().execute();
  const parentsNow = await byKey(q, 'eduPhuHuynh');
  const classesNow = await byKey(q, 'eduLop');
  for (const row of plan.hocVien) {
    const stored = students.get(row.externalId);
    if (row.action !== 'trung' || !stored) continue;
    // A class the import made up for an empty `Lớp` cell never takes a student out of the class he is in.
    const klass =
      row.lopKey &&
      !(row.lopKey.startsWith('lark:lop:') && stored.lopId != null)
        ? classesNow.get(row.lopKey)
        : undefined;
    const lopId = klass ? Number(klass.id) : undefined;
    const level =
      row.levelTrong || defaultLevel.has(row.externalId)
        ? undefined
        : row.levelKey;
    const moved = lopId !== undefined && !same(stored.lopId, lopId);
    await apply(
      'hocVien',
      'eduHocVien',
      row.externalId,
      stored,
      {
        hoTen: row.hoTen,
        // Without a birth date on Lark the year is a default: never written over a stored one.
        namSinh: row.ngaySinh === null ? undefined : row.namSinh,
        ngaySinh: row.ngaySinh ?? undefined,
        externalCode: row.externalCode ?? undefined,
        coSoId: branchId(row.coSoKey),
        lopId,
        levelKey: level,
        trangThai: statusWithClass(
          row.trangThai,
          lopId ?? (stored.lopId as number | null),
        ),
      },
      {
        ...(level ? { levelOrder: levelOrder(level) ?? 1 } : {}),
        // A group belongs to one class.
        ...(moved ? { nhomId: null } : {}),
      },
    );
    for (const parent of row.parents) {
      const stored2 = parentsNow.get(parent.key);
      if (!stored2 || parent.quanHe === 'khac') continue;
      const link = links.find(
        (l) =>
          Number(l.hocVienId) === Number(stored.id) &&
          Number(l.phuHuynhId) === Number(stored2.id),
      );
      if (link)
        await apply(
          'hocVienPhuHuynh',
          'eduHocVienPhuHuynh',
          `${row.externalId}+${parent.key}`,
          link,
          { quanHe: parent.quanHe },
        );
    }
  }

  // Packages, and what each change does to the balance.
  const moves = new Map<
    number,
    { thayDoi: number; lyDo: string; extra: Row }[]
  >();
  const move = (
    hocVienId: number,
    thayDoi: number,
    lyDo: string,
    extra: Row,
  ) => {
    if (thayDoi === 0) return;
    moves.set(hocVienId, [
      ...(moves.get(hocVienId) ?? []),
      { thayDoi, lyDo, extra },
    ]);
  };
  const packages = await byKey(q, 'eduGoiHoc');
  for (const row of plan.goiHoc) {
    const stored = packages.get(row.externalId);
    if (row.action !== 'trung' || !stored) continue;
    const next = { soBuoi: row.soBuoi, ngayMua: row.ngayChot };
    if (Object.keys(diff(stored, next)).length === 0) continue;
    if (asText(stored.trangThai) !== 'hieu_luc') {
      skipped.push({
        table: 'goiHoc',
        id: row.externalId,
        code: 'GOI_DA_DONG',
      });
      continue;
    }
    await apply('goiHoc', 'eduGoiHoc', row.externalId, stored, next);
    move(
      Number(stored.hocVienId),
      row.soBuoi - Number(stored.soBuoi),
      'chuyen_tu_lark',
      { goiHocId: Number(stored.id) },
    );
  }

  // Sessions: only what was taught. Their hour and their deduction rule stay as written.
  const sessions = await byKey(q, 'eduBuoiHoc');
  for (const row of plan.buoiHoc) {
    const stored = sessions.get(row.externalId);
    if (row.action !== 'trung' || !stored) continue;
    await apply('buoiHoc', 'eduBuoiHoc', row.externalId, stored, {
      keHoachDay: row.keHoachDay ?? undefined,
      kienThucMoi: row.kienThucMoi ?? undefined,
      giaoBtvn: row.giaoBtvn ?? undefined,
      keHoachBuoiSau: row.keHoachBuoiSau ?? undefined,
    });
  }

  // Attendance. Only a student whose opening package is in the plan has a cut-off day that can move; for the others
  // "counted or history" stays as written.
  const recount = new Set(
    plan.goiHoc
      .filter((row) => row.loai === 'chuyen_so_du')
      .map((row) => row.hocVienKey),
  );
  const attendance = await byKey(q, 'eduDiemDanh');
  const pairs = new Set(
    (
      await q
        .selectFrom('eduDiemDanh')
        .select(['buoiHocId', 'hocVienId'])
        .execute()
    ).map((row) => `${Number(row.buoiHocId)}|${Number(row.hocVienId)}`),
  );
  const sessionsById = new Map(
    [...sessions.values()].map((row) => [Number(row.id), row]),
  );
  for (const row of plan.diemDanh) {
    const stored = attendance.get(row.externalId);
    const done = replaced.rows.get(row.externalId);
    if (
      (row.action !== 'trung' && !replaced.adopted.has(row.externalId)) ||
      !stored
    )
      continue;
    const hocVienId = Number(stored.hocVienId);
    const student = students.get(row.hocVienKey);
    if (!student || Number(student.id) !== hocVienId) {
      skipped.push({
        table: 'diemDanh',
        id: row.externalId,
        code: 'DOI_HOC_VIEN',
      });
      continue;
    }
    const target = sessions.get(row.buoiKey);
    let buoiHocId = Number(stored.buoiHocId);
    if (target && Number(target.id) !== buoiHocId) {
      const pair = `${Number(target.id)}|${hocVienId}`;
      if (pairs.has(pair))
        skipped.push({
          table: 'diemDanh',
          id: row.externalId,
          code: 'DA_CO_DIEM_DANH_BUOI_NAY',
        });
      else {
        pairs.delete(`${buoiHocId}|${hocVienId}`);
        pairs.add(pair);
        buoiHocId = Number(target.id);
      }
    }
    const session = sessionsById.get(buoiHocId);
    const wasCounted = asBoolean(stored.tinhVaoSoDu);
    const counted = recount.has(row.hocVienKey) ? row.tinhVaoSoDu : wasCounted;
    const deducted = !counted
      ? 0
      : wasCounted && asText(stored.trangThai) === row.trangThai
        ? Number(stored.soBuoiDaTru)
        : sessionsToDeduct(
            row.trangThai,
            asBoolean(session?.truVangCoPhep),
            asBoolean(session?.truVangKhongPhep),
          );
    const edited = await apply(
      'diemDanh',
      'eduDiemDanh',
      row.externalId,
      stored,
      {
        buoiHocId,
        trangThai: row.trangThai,
        daLamBtvn: row.daLamBtvnTrong ? undefined : row.daLamBtvn,
        nhanXet: row.nhanXet ?? undefined,
        yThucDiem: row.yThucDiem ?? undefined,
        tinhVaoSoDu: counted,
        soBuoiDaTru: deducted,
      },
    );
    if (done) {
      // One line per row in the report, with what the earlier step changed too.
      const last = edited ? rows.pop() : undefined;
      rows.push({
        table: 'diemDanh',
        id: row.externalId,
        fields: [...done, ...(last?.fields ?? [])],
      });
    }
    const change = Number(stored.soBuoiDaTru) - deducted;
    move(hocVienId, change, change < 0 ? 'diem_danh' : 'diem_danh_sua', {
      diemDanhId: Number(stored.id),
    });
  }

  // A stored row Lark no longer gives (deleted or unreadable) on or before the new cut-off day is inside the new
  // opening balance: it stops counting.
  const planned = new Set(plan.diemDanh.map((row) => row.externalId));
  const dayOf = new Map(
    (await q.selectFrom('eduBuoiHoc').select(['id', 'ngay']).execute()).map(
      (row) => [Number(row.id), asText(row.ngay)],
    ),
  );
  for (const pack of plan.goiHoc) {
    if (pack.loai !== 'chuyen_so_du') continue;
    const student = students.get(pack.hocVienKey);
    if (!student) continue;
    for (const [key, stored] of attendance) {
      if (
        key.startsWith('lark:') ||
        planned.has(key) ||
        Number(stored.hocVienId) !== Number(student.id) ||
        !asBoolean(stored.tinhVaoSoDu) ||
        (dayOf.get(Number(stored.buoiHocId)) ?? '9999') > pack.ngayChot
      )
        continue;
      await apply('diemDanh', 'eduDiemDanh', key, stored, {
        tinhVaoSoDu: false,
        soBuoiDaTru: 0,
      });
      move(Number(student.id), Number(stored.soBuoiDaTru), 'diem_danh_sua', {
        diemDanhId: Number(stored.id),
      });
    }
  }

  // The balance moves with one ledger row per change, guarded by the balance it started from.
  for (const [hocVienId, entries] of moves) {
    const current = await q
      .selectFrom('eduHocVien')
      .select('soBuoiConLai')
      .where('id', '=', hocVienId)
      .executeTakeFirstOrThrow();
    const before = Number(current.soBuoiConLai);
    let balance = before;
    const ledger = entries.map(({ thayDoi, lyDo, extra }) => {
      balance += thayDoi;
      return {
        hocVienId,
        thayDoi,
        soDuSau: balance,
        lyDo,
        nguoiThucHienId: options.userId,
        createdAt: new Date(),
        ...extra,
      };
    });
    for (const entry of ledger)
      await q.insertInto('eduSoDuNhatKy').values(entry).execute();
    if (balance === before) continue;
    const updated = await q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai: balance })
      .where('id', '=', hocVienId)
      .where('soBuoiConLai', '=', before)
      .execute();
    if (updated.updatedCount !== 1)
      throw new Error(
        'EDU_BALANCE_CONFLICT: a balance changed during the import.',
      );
  }

  // Money and books: amounts and days. The package a payment points to is never changed.
  const holders = await byKey(q, 'eduHocVien');
  /** True (and reported) when Lark now gives the money to another student than the one it is written for. */
  const movedMoney = (
    table: string,
    id: string,
    stored: Row,
    hocVienKey: string,
  ): boolean => {
    const student = holders.get(hocVienKey);
    if (!student || Number(student.id) === Number(stored.hocVienId))
      return false;
    skipped.push({ table, id, code: 'TONG_DEAL_DOI_HOC_VIEN' });
    return true;
  };
  const payments = await byKey(q, 'eduThanhToan');
  for (const row of options.thanhToan?.rows ?? []) {
    const stored = payments.get(row.externalId);
    if (
      stored &&
      !movedMoney('thanhToan', row.externalId, stored, row.hocVienKey)
    )
      await apply('thanhToan', 'eduThanhToan', row.externalId, stored, {
        soTien: row.soTien,
        ngay: row.ngay,
        thang: row.ngay.slice(0, 7),
      });
  }
  const books = await byKey(q, 'eduSach');
  const symbols = new Set(
    (await q.selectFrom('eduSach').select('kyHieu').execute()).map((row) =>
      asText(row.kyHieu).toLowerCase(),
    ),
  );
  for (const row of options.sach?.rows ?? []) {
    const stored = books.get(row.externalId);
    if (!stored) continue;
    const renamed =
      asText(stored.kyHieu).toLowerCase() !== row.kyHieu.toLowerCase();
    const taken = renamed && symbols.has(row.kyHieu.toLowerCase());
    if (taken)
      skipped.push({
        table: 'sach',
        id: row.externalId,
        code: 'KY_HIEU_DA_CO',
      });
    await apply('sach', 'eduSach', row.externalId, stored, {
      kyHieu: taken ? undefined : row.kyHieu,
      ten: row.tenTrong ? undefined : row.ten,
      giaBia: row.giaBiaTrong ? undefined : row.giaBia,
      giaBan: row.giaBanTrong ? undefined : row.giaBan,
    });
  }
  const handouts = await byKey(q, 'eduPhatSach');
  for (const row of options.sach?.phat ?? []) {
    const stored = handouts.get(row.externalId);
    if (!stored) continue;
    // The price is the one of the day the book was handed out: only a new discount changes the amount.
    const price = Number(stored.tienSach) + Number(stored.uuDai);
    const uuDai = row.uuDaiTrong ? Number(stored.uuDai) : row.uuDai;
    const tooMuch = uuDai > price;
    if (tooMuch)
      skipped.push({
        table: 'phatSach',
        id: row.externalId,
        code: 'PHAT_SACH_UU_DAI_SAI',
      });
    await apply('phatSach', 'eduPhatSach', row.externalId, stored, {
      ngay: row.ngay,
      ...(tooMuch ? {} : { uuDai, tienSach: price - uuDai }),
    });
  }
  const bookMoney = await byKey(q, 'eduNopSach');
  for (const row of options.sach?.nop ?? []) {
    const stored = bookMoney.get(row.externalId);
    if (
      stored &&
      !movedMoney('nopSach', row.externalId, stored, row.hocVienKey)
    )
      await apply('nopSach', 'eduNopSach', row.externalId, stored, {
        ngay: row.ngay,
        soTien: row.soTien,
      });
  }
  const learning = await byKey(q, 'eduSachHoc');
  for (const row of options.sach?.hoc ?? []) {
    const stored = learning.get(row.externalId);
    if (stored)
      await apply('sachHoc', 'eduSachHoc', row.externalId, stored, {
        trangThai: row.trangThai,
      });
  }

  return { rows, skipped };
}

/**
 * Another book on Lark is not applied to a handout (the amount was taken at the old book's price): say so. Runs after
 * the books of this run are written, and finds a book as the import does: by record id, else by symbol.
 */
export async function timPhatSachDoiSach(
  q: Query,
  plan: SachPlan,
): Promise<DongBoQua[]> {
  const byRecord = await byKey(q, 'eduSach');
  const bySymbol = new Map(
    (await q.selectFrom('eduSach').select(['id', 'kyHieu']).execute()).map(
      (row) => [asText(row.kyHieu).toLowerCase(), Number(row.id)],
    ),
  );
  const handouts = await byKey(q, 'eduPhatSach');
  return plan.phat.flatMap((row) => {
    const stored = handouts.get(row.externalId);
    const record = byRecord.get(`lark:sach:${row.sachKey}`);
    const book = record
      ? Number(record.id)
      : bySymbol.get(row.kyHieu.toLowerCase());
    return stored && book !== undefined && book !== Number(stored.sachId)
      ? [
          {
            table: 'phatSach',
            id: row.externalId,
            code: 'PHAT_SACH_DOI_SACH',
          },
        ]
      : [];
  });
}

/** Price at handout is `tienSach + uuDai`; 0 means the book had none. */
export async function timPhatSachChuaCoGia(q: Query): Promise<string[]> {
  return [...(await byKey(q, 'eduPhatSach'))]
    .filter(
      ([key, row]) =>
        key.startsWith('lark:phatsach:') &&
        Number(row.tienSach) + Number(row.uuDai) === 0,
    )
    .map(([key]) => key)
    .sort();
}

/**
 * Rows of NocoEdu that came from a Lark record that is no longer there. Compared with every record Lark returns, not
 * only the accepted ones; a table the app cannot read is left out.
 */
export async function timDongMatTrenLark(
  q: Query,
  data: LarkData,
): Promise<{ table: string; ids: string[] }[]> {
  const checks = [
    ['lop', 'eduLop', '', data.lopHoc, true],
    ['phuHuynh', 'eduPhuHuynh', 'lark:contact:', data.contact, true],
    ['hocVien', 'eduHocVien', '', data.hocVien, true],
    ['goiHoc', 'eduGoiHoc', 'lark:deal:', data.dealHp, true],
    ['diemDanh', 'eduDiemDanh', '', data.nhanXet, true],
    [
      'thanhToan',
      'eduThanhToan',
      'lark:tongdeal:',
      data.tongDeal,
      data.tongDealDoc,
    ],
    ['sach', 'eduSach', 'lark:sach:', data.sach, data.sachDoc],
    [
      'phatSach',
      'eduPhatSach',
      'lark:phatsach:',
      data.phatSach,
      data.phatSachDoc,
    ],
    [
      'nopSach',
      'eduNopSach',
      'lark:tongdeal-sach:',
      data.tongDeal,
      data.tongDealDoc,
    ],
  ] as const;
  const out: { table: string; ids: string[] }[] = [];
  for (const [table, dbTable, prefix, records, readable] of checks) {
    if (!readable) continue;
    const present = new Set(records.map((r) => `${prefix}${r.recordId}`));
    const ids = [...(await byKey(q, dbTable)).keys()]
      .filter((key) =>
        // Without a prefix the key is the record id itself; the import's own `lark:…` keys are not records.
        prefix ? key.startsWith(prefix) : !key.startsWith('lark:'),
      )
      .filter((key) => !present.has(key))
      .sort();
    if (ids.length > 0) out.push({ table, ids });
  }
  return out;
}
