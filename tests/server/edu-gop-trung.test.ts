import { buildFilter } from '@nocobase/repository-input';
import { afterEach, describe, expect, it } from 'vitest';

import {
  chainMembers,
  duplicateGroups,
  mergeFingerprint,
  notDuplicateKey,
  planLinks,
  resolveChain,
  type MergeState,
  type ParentRow,
} from '../../server/edu/gop-trung.js';
import {
  adminSession,
  idByMa,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-05: merging duplicate parents, the administrator's alone.

const parent = (over: Partial<ParentRow> & { id: number }): ParentRow => ({
  ma: `PH-${over.id}`,
  hoTen: 'Phụ huynh Mẫu',
  soDienThoai: `09000000${String(over.id).padStart(2, '0')}`,
  zalo: null,
  gopVaoId: null,
  ...over,
});

describe('the rules of a merge', () => {
  it('groups parents by phone or Zalo, without merged ones or pairs marked as two families', () => {
    const parents = [
      parent({ id: 1, soDienThoai: '0900000001' }),
      parent({ id: 2, soDienThoai: '0900000001' }),
      // Same family through the Zalo number.
      parent({ id: 3, soDienThoai: '0900000003', zalo: '0900000001' }),
      parent({ id: 4, soDienThoai: '0900000004' }),
      parent({ id: 5, soDienThoai: '0900000004' }),
      // Merged already: never proposed again.
      parent({ id: 6, soDienThoai: '0900000001', gopVaoId: 1 }),
      parent({ id: 7 }),
    ];
    expect(duplicateGroups(parents, new Set())).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    expect(duplicateGroups(parents, new Set([notDuplicateKey(5, 4)]))).toEqual([
      [1, 2, 3],
    ]);
  });

  it('moves the links of a child the kept parent lacks and removes the others, keeping the main contact', () => {
    expect(
      planLinks(
        [
          { id: 10, hocVienId: 1, lienHeChinh: false },
          { id: 11, hocVienId: 2, lienHeChinh: true },
        ],
        [
          { id: 20, hocVienId: 1, lienHeChinh: true },
          { id: 21, hocVienId: 2, lienHeChinh: false },
          { id: 22, hocVienId: 3, lienHeChinh: true },
        ],
      ),
    ).toEqual({ move: [22], drop: [20, 21], makeMain: [10] });
  });

  it('fingerprints both parents and every row that names them', () => {
    const empty = { giu: [], bo: [] };
    const state: MergeState = {
      giu: parent({ id: 1 }),
      bo: parent({ id: 2 }),
      rows: {
        eduHocVienPhuHuynh: { giu: ['5:1:1'], bo: [] },
        eduDongY: empty,
        eduTuongTac: empty,
        eduPhanAnh: empty,
        eduYeuCauGiaHan: empty,
        eduLienHe: empty,
        eduLinkPhuHuynh: empty,
      },
    };
    const first = mergeFingerprint(state);
    expect(mergeFingerprint({ ...state })).toBe(first);
    expect(
      mergeFingerprint({
        ...state,
        rows: { ...state.rows, eduTuongTac: { giu: [], bo: ['9'] } },
      }),
    ).not.toBe(first);
    expect(
      mergeFingerprint({ ...state, bo: { ...state.bo, hoTen: 'Khác' } }),
    ).not.toBe(first);
    // A hash: no phone number in it.
    expect(first).not.toContain('0900');
  });

  it('follows the chain to the parent kept and refuses a broken one', () => {
    const into = new Map<number, number | null>([
      [3, 2],
      [2, 1],
      [1, null],
    ]);
    expect(resolveChain(3, (id) => into.get(id))).toBe(1);
    expect(resolveChain(1, (id) => into.get(id))).toBe(1);
    expect(resolveChain(9, (id) => into.get(id))).toBeUndefined();
    const loop = new Map([
      [1, 2],
      [2, 1],
    ]);
    expect(resolveChain(1, (id) => loop.get(id))).toBeUndefined();
    expect(
      chainMembers(1, [
        { id: 2, gopVaoId: 1 },
        { id: 3, gopVaoId: 2 },
        { id: 4, gopVaoId: 9 },
      ]),
    ).toEqual([1, 2, 3]);
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const reasonOf = async (response: Response): Promise<string | undefined> =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

// Merging is off by default; a test that turns it on never leaks the switch into the next one.
afterEach(() => {
  delete process.env.EDU_PARENT_MERGE;
});

async function insertParent(q: any, ma: string, phone: string) {
  await q
    .insertInto('eduPhuHuynh')
    .values({ ma, hoTen: 'Phụ huynh Mẫu', soDienThoai: phone })
    .execute();
}

test('the administrator merges two parents: links, care log, complaints and contacts move, consents stay', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const manager = await userWithRole(
    testApp,
    admin,
    'gt-ql',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'gt-kt', 'edu_ke_toan');
  const service = await userWithRole(testApp, admin, 'gt-api', 'edu_api_doc');
  const ids = await seedSchool(connection, {
    hlvA: 'none',
    hlvB: 'none',
    managerA: manager.id,
  });
  const q = connection.query;
  await insertParent(q, 'PH-GIU', '0900000101');
  await insertParent(q, 'PH-BO', '0900000101');
  const giuId = await idByMa(connection, 'eduPhuHuynh', 'PH-GIU');
  const boId = await idByMa(connection, 'eduPhuHuynh', 'PH-BO');
  // Both are linked to student A (the merged one is the main contact); only the merged one to student B.
  for (const [hocVienId, phuHuynhId, lienHeChinh] of [
    [ids.hocVienA, giuId, false],
    [ids.hocVienA, boId, true],
    [ids.hocVienB, boId, true],
  ] as const)
    await q
      .insertInto('eduHocVienPhuHuynh')
      .values({ hocVienId, phuHuynhId, quanHe: 'me', lienHeChinh })
      .execute();
  for (const [hocVienId, phuHuynhId] of [
    [ids.hocVienA, giuId],
    [ids.hocVienB, boId],
  ] as const)
    await q
      .insertInto('eduDongY')
      .values({
        hocVienId,
        phuHuynhId,
        mucDich: 'hoc_tap',
        dongY: true,
        treDongY: false,
        phienBanDieuKhoan: 'v1',
        thoiDiem: new Date('2027-01-02T01:00:00.000Z'),
        kenh: 'giay',
        nguoiGhiNhanId: 'u1',
      })
      .execute();
  const careLog = {
    coSoId: ids.coSoB,
    phuHuynhId: boId,
    kenh: 'goi',
    chieu: 'di',
    ketQua: 'lien_lac_duoc',
    loai: 'cham_soc',
    ngay: '2027-01-03',
    nguoiGhiId: 'u1',
    createdAt: new Date('2027-01-03T01:00:00.000Z'),
  };
  await q.insertInto('eduTuongTac').values(careLog).execute();
  await q
    .insertInto('eduPhanAnh')
    .values({
      ma: 'PA00001',
      coSoId: ids.coSoB,
      phuHuynhId: boId,
      kenh: 'goi',
      noiDung: 'Phản ánh mẫu.',
      mucDo: 'nhe',
      trangThai: 'moi',
      ngay: '2027-01-03',
      hanXuLy: new Date('2027-01-05T01:00:00.000Z'),
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduLienHe')
    .values({
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000101',
      coSoId: ids.coSoB,
      kenh: 'Facebook',
      trangThai: 'moi',
      ngayTao: '2027-01-01',
      phuHuynhId: boId,
    })
    .execute();

  // Off by default (EDU_PARENT_MERGE): the list and the preview work, merging and "not duplicate" are refused.
  delete process.env.EDU_PARENT_MERGE;
  expect(
    (await dataOf(await post(admin, '/gopTrung/danhSach', {}))).batGop,
  ).toBe(false);
  for (const path of ['/gopTrung/gop', '/gopTrung/khongTrung']) {
    const off = await post(admin, path, {
      giuId,
      boId,
      phienBan: 'x',
      xacNhanMa: 'PH-BO',
    });
    expect(off.status).toBe(400);
    expect(await reasonOf(off)).toBe('EDU_MERGE_DISABLED');
  }
  expect(await q.selectFrom('eduGopTrung').select('id').execute()).toEqual([]);
  process.env.EDU_PARENT_MERGE = '1';

  // Only the administrator: the branch manager and the accountant are refused.
  for (const session of [manager.session, accountant.session]) {
    expect((await post(session, '/gopTrung/danhSach', {})).status).toBe(403);
    expect(
      (await post(session, '/gopTrung/xemTruoc', { giuId, boId })).status,
    ).toBe(403);
  }

  const list = await dataOf(await post(admin, '/gopTrung/danhSach', {}));
  expect(list.batGop).toBe(true);
  expect(list.nhom.map((g: any) => g.phuHuynh.map((p: any) => p.ma))).toEqual([
    ['PH-GIU', 'PH-BO'],
  ]);

  const preview = await post(admin, '/gopTrung/xemTruoc', { giuId, boId });
  expect(preview.status).toBe(200);
  const first = await dataOf(preview);
  expect(first.thayDoi).toEqual({
    lienKetChuyen: 1,
    lienKetBoTrung: 1,
    dongYGiuNguyen: 1,
    tuongTac: 1,
    phanAnh: 1,
    lienHe: 1,
    dongYTheoChuoi: 1,
  });

  // Something changed after the preview: the merge is refused and nothing moves.
  await q.insertInto('eduTuongTac').values(careLog).execute();
  const stale = await post(admin, '/gopTrung/gop', {
    giuId,
    boId,
    phienBan: first.phienBan,
    xacNhanMa: 'PH-BO',
  });
  expect(stale.status).toBe(409);
  expect(await reasonOf(stale)).toBe('EDU_MERGE_STALE');

  const second = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId, boId }),
  );
  expect(second.thayDoi.tuongTac).toBe(2);
  // The second confirmation is the code of the parent that goes.
  const wrongCode = await post(admin, '/gopTrung/gop', {
    giuId,
    boId,
    phienBan: second.phienBan,
    xacNhanMa: 'PH-GIU',
  });
  expect(wrongCode.status).toBe(400);
  expect(await reasonOf(wrongCode)).toBe('EDU_MERGE_CONFIRM');
  expect(
    (
      await post(manager.session, '/gopTrung/gop', {
        giuId,
        boId,
        phienBan: second.phienBan,
        xacNhanMa: 'PH-BO',
      })
    ).status,
  ).toBe(403);

  const mergeBody = JSON.stringify({
    giuId,
    boId,
    phienBan: second.phienBan,
    xacNhanMa: 'ph-bo',
  });
  // A merge is a business write: it needs an Idempotency-Key.
  const { 'idempotency-key': _, ...noKey } = jsonHeaders();
  const keyless = await admin.fetch('/gopTrung/gop', {
    method: 'POST',
    headers: noKey,
    body: mergeBody,
  });
  expect(keyless.status).toBe(400);
  expect(await reasonOf(keyless)).toBe('EDU_IDEMPOTENCY_KEY_REQUIRED');
  // A backup taken before the merge, restored after it, must not bring back the link the merge removed.
  const backup = (await (
    await post(admin, '/heThong/backup/exportJson', {})
  ).json()) as { data: { phienBan: string; duLieu: Record<string, unknown> } };

  const headers = jsonHeaders();
  const send = () =>
    admin.fetch('/gopTrung/gop', { method: 'POST', headers, body: mergeBody });
  const merged = await send();
  expect(merged.status).toBe(200);
  const answer = await dataOf(merged);
  expect(answer).toMatchObject({
    giuId,
    boId,
    lienKetChuyen: 1,
    lienKetBoTrung: 1,
    tuongTac: 2,
  });
  // The same key again replays the answer; nothing is merged twice.
  const replay = await send();
  expect(replay.status).toBe(200);
  expect(replay.headers.get('idempotency-replayed')).toBe('true');
  expect(await dataOf(replay)).toEqual(answer);

  const restored = await post(admin, '/heThong/backup/importJson', {
    xacNhan: 'XAC_NHAN_KHOI_PHUC',
    phienBan: backup.data.phienBan,
    data: backup.data.duLieu,
  });
  expect(restored.status).toBe(200);

  const links = await q
    .selectFrom('eduHocVienPhuHuynh')
    .select(['hocVienId', 'phuHuynhId', 'lienHeChinh'])
    .orderBy('hocVienId')
    .execute();
  expect(
    links.map((l: any) => [
      Number(l.hocVienId),
      Number(l.phuHuynhId),
      l.lienHeChinh === true || l.lienHeChinh === 1,
    ]),
  ).toEqual([
    // Student A keeps one link, now the main contact (the removed one was).
    [ids.hocVienA, giuId, true],
    [ids.hocVienB, giuId, true],
  ]);
  const moved: Record<string, number[]> = {};
  for (const table of ['eduTuongTac', 'eduPhanAnh', 'eduLienHe'])
    moved[table] = (
      await q.selectFrom(table).select('phuHuynhId').execute()
    ).map((row: any) => Number(row.phuHuynhId));
  expect(moved).toEqual({
    eduTuongTac: [giuId, giuId],
    eduPhanAnh: [giuId],
    eduLienHe: [giuId],
  });
  // The consent is evidence: it keeps the parent who gave it, found through the chain of the parent kept.
  const consents = await q
    .selectFrom('eduDongY')
    .select(['hocVienId', 'phuHuynhId'])
    .where('hocVienId', '=', ids.hocVienB)
    .execute();
  expect(consents.map((row: any) => Number(row.phuHuynhId))).toEqual([boId]);
  const tombstone = await q
    .selectFrom('eduPhuHuynh')
    .select(['gopVaoId', 'gopLuc'])
    .where('id', '=', boId)
    .executeTakeFirstOrThrow();
  expect(Number(tombstone.gopVaoId)).toBe(giuId);
  expect(tombstone.gopLuc).not.toBeNull();
  const ledger = await q
    .selectFrom('eduGopTrung')
    .select(['loai', 'khoa', 'phuHuynhGiuId', 'phuHuynhBoId', 'anhChup'])
    .execute();
  // The snapshot keeps ids and codes; the name and phone stay on the tombstone only.
  expect(String(ledger[0]?.anhChup)).not.toContain('0900000101');
  expect(ledger.map(({ anhChup: _, ...row }: any) => row)).toEqual([
    {
      loai: 'gop',
      khoa: `gop:${boId}`,
      phuHuynhGiuId: giuId,
      phuHuynhBoId: boId,
    },
  ]);
  expect(
    chainMembers(giuId, [{ id: boId, gopVaoId: Number(tombstone.gopVaoId) }]),
  ).toEqual([giuId, boId]);

  // Twice is refused, and the merged parent is no longer proposed.
  const again = await post(admin, '/gopTrung/gop', {
    giuId,
    boId,
    phienBan: second.phienBan,
    xacNhanMa: 'PH-BO',
  });
  expect(again.status).toBe(409);
  expect(await reasonOf(again)).toBe('EDU_ALREADY_MERGED');
  expect(
    (await dataOf(await post(admin, '/gopTrung/danhSach', {}))).nhom,
  ).toEqual([]);
  // Nobody can merge another parent into the merged one.
  expect(
    await reasonOf(
      await post(admin, '/gopTrung/xemTruoc', { giuId: boId, boId: giuId }),
    ),
  ).toBe('EDU_MERGE_TARGET_MERGED');

  // A new parent with the same phone reuses the parent kept, never the merged one.
  await q
    .insertInto('eduHocVien')
    .values({
      ma: 'HS-C',
      hoTen: 'Học viên Mẫu C',
      namSinh: 2017,
      levelKey: 'tot',
      levelOrder: 1,
      lopId: ids.lopA,
      coSoId: ids.coSoA,
    })
    .execute();
  const reused = await post(admin, '/phuHuynh/taoMoi', {
    hocVienId: await idByMa(connection, 'eduHocVien', 'HS-C'),
    hoTen: 'Phụ huynh Mẫu',
    soDienThoai: '0900000101',
    quanHe: 'me',
  });
  expect(reused.status).toBe(201);
  expect((await dataOf(reused)).id).toBe(giuId);
  // The parents list leaves the merged one out.
  const listed = await dataOf(
    await post(admin, '/phuHuynh/findMany', {
      filter: buildFilter((f) => f.number('gopVaoId').empty()),
    }),
  );
  expect(listed.map((row: any) => row.ma)).toEqual(['PH-GIU']);

  // Another application asking for the old code gets the code kept; an unknown code is 404.
  const resolved = await service.session.fetch('/ext/phuHuynh/maGiu?ma=PH-BO', {
    method: 'GET',
  });
  expect(resolved.status).toBe(200);
  expect(await dataOf(resolved)).toEqual({ ma: 'PH-GIU' });
  expect(
    (
      await service.session.fetch('/ext/phuHuynh/maGiu?ma=PH-KHONG', {
        method: 'GET',
      })
    ).status,
  ).toBe(404);
  const extList = await dataOf(
    await service.session.fetch('/ext/phuHuynh', { method: 'GET' }),
  );
  expect(extList.map((row: any) => row.ma)).toEqual(['PH-GIU']);
});

test('two families are marked once; a merge that fails half way changes nothing', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const ids = await seedSchool(connection, {
    hlvA: 'none',
    hlvB: 'none',
    managerA: 'none',
  });
  const q = connection.query;
  await insertParent(q, 'PH-A', '0900000201');
  await insertParent(q, 'PH-B', '0900000201');
  await insertParent(q, 'PH-C', '0900000301');
  await insertParent(q, 'PH-D', '0900000301');
  const a = await idByMa(connection, 'eduPhuHuynh', 'PH-A');
  const b = await idByMa(connection, 'eduPhuHuynh', 'PH-B');
  const c = await idByMa(connection, 'eduPhuHuynh', 'PH-C');
  const d = await idByMa(connection, 'eduPhuHuynh', 'PH-D');
  process.env.EDU_PARENT_MERGE = 'true';

  const marked = await dataOf(
    await post(admin, '/gopTrung/khongTrung', { giuId: b, boId: a }),
  );
  expect(
    (
      await dataOf(
        await post(admin, '/gopTrung/khongTrung', { giuId: a, boId: b }),
      )
    ).id,
  ).toBe(marked.id);
  const list = await dataOf(await post(admin, '/gopTrung/danhSach', {}));
  expect(list.nhom.map((g: any) => g.phuHuynh.map((p: any) => p.ma))).toEqual([
    ['PH-C', 'PH-D'],
  ]);
  expect(list.lichSu).toMatchObject([
    { loai: 'khong_trung', giu: { ma: 'PH-A' }, bo: { ma: 'PH-B' } },
  ]);

  // The last write of a merge is the ledger row: make it fail and check that the links did not move.
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: d,
      quanHe: 'bo',
      lienHeChinh: true,
    })
    .execute();
  await q
    .insertInto('eduGopTrung')
    .values({
      loai: 'gop',
      phuHuynhGiuId: c,
      phuHuynhBoId: d,
      khoa: `gop:${d}`,
      nguoiThucHienId: 'u1',
      createdAt: new Date(),
    })
    .execute();
  const preview = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId: c, boId: d }),
  );
  const failed = await post(admin, '/gopTrung/gop', {
    giuId: c,
    boId: d,
    phienBan: preview.phienBan,
    xacNhanMa: 'PH-D',
  });
  expect(failed.status).toBe(409);
  expect(await reasonOf(failed)).toBe('EDU_ALREADY_MERGED');
  const link = await q
    .selectFrom('eduHocVienPhuHuynh')
    .select('phuHuynhId')
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(link.phuHuynhId)).toBe(d);
  const row = await q
    .selectFrom('eduPhuHuynh')
    .select('gopVaoId')
    .where('id', '=', d)
    .executeTakeFirstOrThrow();
  expect(row.gopVaoId).toBeNull();
});

interface Raw {
  raw: (sql: string) => Promise<unknown>;
}

/**
 * Makes the database keep the parent a contact names whatever an update says: the same as a row written for the parent
 * that goes after the merge read them. Returns the function that removes the trigger again.
 */
async function pinContactParent(connection: any): Promise<() => Promise<void>> {
  const client = (await connection.client()) as Raw;
  const physical = await connection.collections.getPhysical('eduLienHe');
  if (connection.dialect === 'postgres') {
    const table = `"${physical.schema}"."${physical.tableName}"`;
    const fn = `"${physical.schema}"."edu_test_pin_parent"`;
    await client.raw(
      `create function ${fn}() returns trigger language plpgsql as
       $$ begin new.phu_huynh_id := old.phu_huynh_id; return new; end $$`,
    );
    await client.raw(
      `create trigger edu_test_pin_parent before update on ${table}
       for each row execute function ${fn}()`,
    );
    return async () => {
      await client.raw(`drop trigger edu_test_pin_parent on ${table}`);
      await client.raw(`drop function ${fn}()`);
    };
  }
  await client.raw(
    `create trigger edu_test_pin_parent after update of phu_huynh_id on ${physical.tableName}
     begin update ${physical.tableName} set phu_huynh_id = old.phu_huynh_id where id = old.id; end`,
  );
  return async () => {
    await client.raw(`drop trigger edu_test_pin_parent`);
  };
}

test('a row still naming the parent that goes after the moves stops the merge, and nothing is written', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const ids = await seedSchool(connection, {
    hlvA: 'none',
    hlvB: 'none',
    managerA: 'none',
  });
  const q = connection.query;
  await insertParent(q, 'PH-E', '0900000501');
  await insertParent(q, 'PH-F', '0900000501');
  const e = await idByMa(connection, 'eduPhuHuynh', 'PH-E');
  const f = await idByMa(connection, 'eduPhuHuynh', 'PH-F');
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: f,
      quanHe: 'me',
      lienHeChinh: true,
    })
    .execute();
  await q
    .insertInto('eduLienHe')
    .values({
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000501',
      coSoId: ids.coSoA,
      kenh: 'Facebook',
      trangThai: 'moi',
      ngayTao: '2027-01-01',
      phuHuynhId: f,
    })
    .execute();
  process.env.EDU_PARENT_MERGE = '1';
  const preview = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId: e, boId: f }),
  );
  const body = {
    giuId: e,
    boId: f,
    phienBan: preview.phienBan,
    xacNhanMa: 'PH-F',
  };

  // The fingerprint still matches, so only the check after the moves can see it.
  const unpin = await pinContactParent(connection);
  try {
    const stale = await post(admin, '/gopTrung/gop', body);
    expect(stale.status).toBe(409);
    expect(await reasonOf(stale)).toBe('EDU_MERGE_STALE');
  } finally {
    await unpin();
  }
  const link = await q
    .selectFrom('eduHocVienPhuHuynh')
    .select('phuHuynhId')
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(link.phuHuynhId)).toBe(f);
  expect(
    (
      await q
        .selectFrom('eduPhuHuynh')
        .select('gopVaoId')
        .where('id', '=', f)
        .executeTakeFirstOrThrow()
    ).gopVaoId,
  ).toBeNull();
  expect(await q.selectFrom('eduGopTrung').select('id').execute()).toEqual([]);

  // Without it, the very same preview merges.
  expect((await post(admin, '/gopTrung/gop', body)).status).toBe(200);
});

test('a phone only a merged parent has stands for the parent kept; nothing new is written on a merged parent', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const ids = await seedSchool(connection, {
    hlvA: 'none',
    hlvB: 'none',
    managerA: 'none',
  });
  const q = connection.query;
  // One family under two different numbers, merged by hand (the list proposes only shared numbers).
  await insertParent(q, 'PH-X', '0900000401');
  await insertParent(q, 'PH-Y', '0900000402');
  const x = await idByMa(connection, 'eduPhuHuynh', 'PH-X');
  const y = await idByMa(connection, 'eduPhuHuynh', 'PH-Y');
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: y,
      quanHe: 'me',
      lienHeChinh: true,
    })
    .execute();
  process.env.EDU_PARENT_MERGE = '1';
  const preview = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId: x, boId: y }),
  );
  expect(
    (
      await post(admin, '/gopTrung/gop', {
        giuId: x,
        boId: y,
        phienBan: preview.phienBan,
        xacNhanMa: 'PH-Y',
      })
    ).status,
  ).toBe(200);

  // The number of the merged parent finds the parent kept.
  const reused = await post(admin, '/phuHuynh/taoMoi', {
    hocVienId: ids.hocVienB,
    hoTen: 'Phụ huynh Mẫu',
    soDienThoai: '0900000402',
    quanHe: 'me',
  });
  expect(reused.status).toBe(201);
  expect((await dataOf(reused)).id).toBe(x);

  // A care log or a complaint on the merged parent is refused.
  const talk = await post(admin, '/tuongTac/ghi', {
    phuHuynhId: y,
    kenh: 'goi',
    ketQua: 'lien_lac_duoc',
  });
  expect(talk.status).toBe(400);
  expect(await reasonOf(talk)).toBe('EDU_PARENT_IS_MERGED');
  const complaint = await post(admin, '/phanAnh/tao', {
    coSoId: ids.coSoA,
    phuHuynhId: y,
    kenh: 'goi',
    noiDung: 'Phản ánh mẫu.',
  });
  expect(complaint.status).toBe(400);
  expect(await reasonOf(complaint)).toBe('EDU_PARENT_IS_MERGED');
  expect(
    (await q.selectFrom('eduTuongTac').select('id').execute()).length +
      (await q.selectFrom('eduPhanAnh').select('id').execute()).length,
  ).toBe(0);
});
