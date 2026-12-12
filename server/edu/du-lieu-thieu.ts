import type { RepositoryPolicy } from '@nocobase/db';

import { isZeroPriced } from './co-canh-bao-goi.js';
import { asText } from './names.js';
import { readAllRows, chunksOf, type Row } from './read-all.js';

/**
 * The "data to complete" report (D1-12 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): what the
 * import from Lark left incomplete, found before a parent portal, a bulk message or a coach relies on it. Nothing is
 * stored. Every group is read through the policy of the table it counts, so a person sees only the groups and the
 * records their own permissions reach; a group whose source the person may not read is absent, not zero.
 *
 * The result carries counts and at most `SAMPLE` rows per group. A row is a label and an id to open the right screen,
 * never a full phone number (the shared-phone group shows its last three digits).
 */
export const SAMPLE = 50;
const READ_MAX = 20_000;

export const GROUPS = [
  'thieuPhuHuynhSdt',
  'choXepLop',
  'goiGiaBang0',
  'thanhToanKhongGoi',
  'soDuAmChuaBao',
  'sdtDungChung',
  'khongLienHeChinh',
  'phuHuynhChuaLienKet',
] as const;
export type Group = (typeof GROUPS)[number];

export interface Sample {
  /** The screen the row opens: a student, a parent, a package (opens its student) or a payment (opens its student). */
  readonly loai: 'hocVien' | 'phuHuynh';
  readonly id: number;
  readonly nhan: string;
}

export interface GroupResult {
  readonly nhom: Group;
  readonly soLuong: number;
  readonly mau: readonly Sample[];
}

export interface Sources {
  readonly students?: RepositoryPolicy | undefined;
  readonly parents?: RepositoryPolicy | undefined;
  readonly links?: RepositoryPolicy | undefined;
  readonly packages?: RepositoryPolicy | undefined;
  readonly payments?: RepositoryPolicy | undefined;
}

interface Reader {
  repository(name: string): { withPolicy(policy: RepositoryPolicy): unknown };
  query: {
    selectFrom(table: 'eduPhieuBao'): {
      select(column: 'hocVienId'): {
        where(
          column: 'hocVienId',
          op: 'in',
          value: readonly number[],
        ): { execute(): Promise<{ hocVienId: unknown }[]> };
      };
    };
  };
}

const num = (value: unknown): number => Number(value);
const isTrue = (value: unknown): boolean =>
  value === true || value === 1 || value === 'true';
const digits = (value: unknown): string => asText(value).replace(/\D/gu, '');
const sampleOf = (items: readonly Sample[]): Sample[] => items.slice(0, SAMPLE);
const student = (row: Row): Sample => ({
  loai: 'hocVien',
  id: num(row.id),
  nhan: `${asText(row.ma)} · ${asText(row.hoTen)}`,
});

/** The groups the sources reach, with their counts and samples. `coSoId` narrows by branch where a row has one. */
export async function missingData(
  database: Reader,
  sources: Sources,
  coSoId?: number,
): Promise<GroupResult[]> {
  const out: GroupResult[] = [];
  const add = (nhom: Group, items: readonly Sample[]) =>
    out.push({ nhom, soLuong: items.length, mau: sampleOf(items) });
  const read = (name: string, policy: RepositoryPolicy) =>
    readAllRows(database, name, policy, undefined, READ_MAX);

  const students = sources.students
    ? (await read('eduHocVien', sources.students)).filter(
        (row) => !coSoId || num(row.coSoId) === coSoId,
      )
    : undefined;
  const links = sources.links
    ? await read('eduHocVienPhuHuynh', sources.links)
    : undefined;
  const parents = sources.parents
    ? await read('eduPhuHuynh', sources.parents)
    : undefined;
  const studentIds = students ? new Set(students.map((s) => num(s.id))) : null;
  const inScope = (hocVienId: unknown): boolean =>
    !studentIds || studentIds.has(num(hocVienId));
  const active = students?.filter((s) => s.trangThai === 'dang_hoc');

  if (active && links && parents) {
    const phoneOf = new Map(
      parents.map((p) => [num(p.id), digits(p.soDienThoai)]),
    );
    const withPhone = new Set<number>();
    for (const link of links) {
      if (phoneOf.get(num(link.phuHuynhId))) withPhone.add(num(link.hocVienId));
    }
    add(
      'thieuPhuHuynhSdt',
      active.filter((s) => !withPhone.has(num(s.id))).map(student),
    );
  }

  if (students) {
    add(
      'choXepLop',
      students.filter((s) => s.trangThai === 'cho_xep_lop').map(student),
    );
  }

  if (sources.packages) {
    const packages = await read('eduGoiHoc', sources.packages);
    add(
      'goiGiaBang0',
      packages
        .filter(
          (p) =>
            p.trangThai === 'hieu_luc' &&
            // The same rule as the "package price" flag of the audit page (E-04).
            isZeroPriced({
              donGia: num(p.donGia),
              thanhTien: num(p.thanhTien),
            }) &&
            inScope(p.hocVienId),
        )
        .map((p) => ({
          loai: 'hocVien' as const,
          id: num(p.hocVienId),
          nhan: `Gói #${num(p.id)} · ${asText(p.ngayMua)}`,
        })),
    );
  }

  if (sources.payments) {
    const payments = await read('eduThanhToan', sources.payments);
    add(
      'thanhToanKhongGoi',
      payments
        .filter(
          (p) =>
            (p.goiHocId == null || p.goiHocId === '') &&
            (!coSoId || num(p.coSoId) === coSoId),
        )
        .map((p) => ({
          loai: 'hocVien' as const,
          id: num(p.hocVienId),
          nhan: `Khoản #${num(p.id)} · ${asText(p.ngay)}`,
        })),
    );
  }

  if (active) {
    const negative = active.filter((s) => num(s.soBuoiConLai) < 0);
    const told = new Set<number>();
    // `eduPhieuBao` has no permission of its own; only whether a notice exists is read, never its content.
    for (const part of chunksOf(
      negative.map((s) => num(s.id)),
      400,
    )) {
      const rows = await database.query
        .selectFrom('eduPhieuBao')
        .select('hocVienId')
        .where('hocVienId', 'in', part)
        .execute();
      for (const row of rows) told.add(num(row.hocVienId));
    }
    add(
      'soDuAmChuaBao',
      negative.filter((s) => !told.has(num(s.id))).map(student),
    );
  }

  if (links && parents) {
    const owners = new Map<
      string,
      { parents: Set<number>; students: Set<number> }
    >();
    const phoneOf = new Map(
      parents.map((p) => [num(p.id), digits(p.soDienThoai)]),
    );
    for (const link of links) {
      const phone = phoneOf.get(num(link.phuHuynhId));
      if (!phone || !inScope(link.hocVienId)) continue;
      const entry = owners.get(phone) ?? {
        parents: new Set<number>(),
        students: new Set<number>(),
      };
      entry.parents.add(num(link.phuHuynhId));
      entry.students.add(num(link.hocVienId));
      owners.set(phone, entry);
    }
    add(
      'sdtDungChung',
      [...owners.entries()]
        .filter(([, entry]) => entry.students.size > 1)
        .map(([phone, entry]) => ({
          loai: 'phuHuynh' as const,
          id: Math.min(...entry.parents),
          nhan: `***${phone.slice(-3)} · ${entry.students.size}`,
        })),
    );
  }

  if (active && links) {
    const main = new Set(
      links.filter((l) => isTrue(l.lienHeChinh)).map((l) => num(l.hocVienId)),
    );
    add(
      'khongLienHeChinh',
      active.filter((s) => !main.has(num(s.id))).map(student),
    );
  }

  if (parents && links) {
    const linked = new Set(links.map((l) => num(l.phuHuynhId)));
    // A parent has no branch of their own: a branch filter hides the ones with no student to place them.
    add(
      'phuHuynhChuaLienKet',
      coSoId
        ? []
        : parents
            // A merged parent (D2-05) has no link by design: it is a tombstone, not data to complete.
            .filter((p) => !linked.has(num(p.id)) && p.gopVaoId == null)
            .map((p) => ({
              loai: 'phuHuynh' as const,
              id: num(p.id),
              nhan: `${asText(p.ma)} · ${asText(p.hoTen)}`,
            })),
    );
  }

  return out;
}
