import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { OFTEN_ABSENT_DAYS } from './cham-soc-queue.js';
import { asText } from './names.js';
import { chunksOf, readAllRows, type Row } from './read-all.js';
import { computeRisk, type RiskReason, type RiskLevel } from './risk-score.js';
import { ABSENT_STATUSES, addDays, todayVn } from './so-du.js';

/**
 * The risk score of many families at once (D2-12), for the column and the "needs attention" tab of the parents list.
 * The same rule as the 360° file (`computeRisk`), read through the same policies of the caller; nothing is stored.
 */
const READ_MAX = 20_000;
const OPEN_COMPLAINT = ['moi', 'dang_xu_ly'];
const num = (value: unknown): number => Number(value);

export interface FamilyRisk {
  readonly phuHuynhId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly diem: number;
  readonly muc: RiskLevel;
  readonly lyDo: readonly RiskReason[];
}

export interface RiskPolicies {
  readonly parent: RepositoryPolicy;
  readonly link?: RepositoryPolicy;
  readonly student?: RepositoryPolicy;
  readonly complaint?: RepositoryPolicy;
}

export async function familyRisks(
  database: DatabaseManager,
  policies: RiskPolicies,
  /** Only these parents; every parent the caller reads when absent. */
  ids?: readonly number[],
): Promise<FamilyRisk[]> {
  const today = todayVn();
  const q = database.connection().query;
  const read = (collection: string, policy: RepositoryPolicy): Promise<Row[]> =>
    readAllRows(database, collection, policy, undefined, READ_MAX);

  const wanted = ids ? new Set(ids) : null;
  if (wanted?.size === 0) return [];
  // A merged parent (D2-05) is only a tombstone of the merge.
  const parents = (await read('eduPhuHuynh', policies.parent)).filter(
    (row) => row.gopVaoId == null && (!wanted || wanted.has(num(row.id))),
  );
  if (parents.length === 0) return [];
  const parentIds = new Set(parents.map((row) => num(row.id)));

  const childrenOf = new Map<number, Row[]>();
  if (policies.link && policies.student) {
    const students = new Map(
      (await read('eduHocVien', policies.student)).map((row) => [
        num(row.id),
        row,
      ]),
    );
    for (const link of await read('eduHocVienPhuHuynh', policies.link)) {
      const parentId = num(link.phuHuynhId);
      const student = students.get(num(link.hocVienId));
      if (!student || !parentIds.has(parentId)) continue;
      const list = childrenOf.get(parentId) ?? [];
      list.push(student);
      childrenOf.set(parentId, list);
    }
  }
  const studentIds = [
    ...new Set([...childrenOf.values()].flat().map((row) => num(row.id))),
  ];

  const absences = new Map<number, number>();
  const callOfStudent = new Map<number, string>();
  const callOfParent = new Map<number, string>();
  const keepLatest = (
    map: Map<number, string>,
    key: number,
    day: string,
  ): void => {
    if (day > (map.get(key) ?? '')) map.set(key, day);
  };
  for (const part of chunksOf(studentIds, 400)) {
    const marks = await q
      .selectFrom('eduDiemDanh')
      .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
      .select('eduDiemDanh.hocVienId as hocVienId')
      .where('eduDiemDanh.hocVienId', 'in', part)
      .where('eduBuoiHoc.ngay', '>=', addDays(today, -(OFTEN_ABSENT_DAYS - 1)))
      .where('eduBuoiHoc.ngay', '<=', today)
      .where('eduDiemDanh.trangThai', 'in', [...ABSENT_STATUSES])
      .execute();
    for (const row of marks) {
      const id = num(row.hocVienId);
      absences.set(id, (absences.get(id) ?? 0) + 1);
    }
    const calls = await q
      .selectFrom('eduTuongTac')
      .select(['hocVienId', 'ngay'])
      .where('chieu', '=', 'di')
      .where('hocVienId', 'in', part)
      .execute();
    for (const call of calls)
      keepLatest(callOfStudent, num(call.hocVienId), asText(call.ngay));
  }
  for (const part of chunksOf([...parentIds], 400)) {
    const calls = await q
      .selectFrom('eduTuongTac')
      .select(['phuHuynhId', 'ngay'])
      .where('chieu', '=', 'di')
      .where('phuHuynhId', 'in', part)
      .execute();
    for (const call of calls)
      keepLatest(callOfParent, num(call.phuHuynhId), asText(call.ngay));
  }

  const open = policies.complaint
    ? (await read('eduPhanAnh', policies.complaint)).filter((row) =>
        OPEN_COMPLAINT.includes(asText(row.trangThai)),
      )
    : [];

  return parents.map((parent) => {
    const id = num(parent.id);
    const children = childrenOf.get(id) ?? [];
    const own = new Set(children.map((row) => num(row.id)));
    const lastCallDay =
      [callOfParent.get(id), ...[...own].map((c) => callOfStudent.get(c))]
        .filter((day): day is string => Boolean(day))
        .sort()
        .at(-1) ?? null;
    const openComplaints = open.filter(
      (row) =>
        (row.phuHuynhId != null && num(row.phuHuynhId) === id) ||
        (row.hocVienId != null && own.has(num(row.hocVienId))),
    ).length;
    const risk = computeRisk(
      {
        children: children.map((row) => ({
          trangThai: asText(row.trangThai),
          soBuoiConLai: num(row.soBuoiConLai ?? 0),
          vang: absences.get(num(row.id)) ?? 0,
        })),
        lastCallDay,
        openComplaints,
      },
      today,
    );
    return {
      phuHuynhId: id,
      ma: asText(parent.ma),
      hoTen: asText(parent.hoTen),
      diem: risk.diem,
      muc: risk.muc,
      lyDo: risk.lyDo.map((line) => line.ma),
    };
  });
}
