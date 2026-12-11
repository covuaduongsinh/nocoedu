import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  CERT_CODE_ALPHABET,
  normalizeCertificateCode,
} from '../../shared/edu-chung-nhan.js';
import {
  certificateName,
  certificateUrl,
  DEFAULT_VERIFY_URL,
  newCertificateCode,
  verifyUrl,
} from '../../server/edu/chung-nhan.js';
import { resetCertificateLimits } from '../../server/routes/edu-chung-nhan-cong-khai.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D4-06: level-up certificates. The public lookup is switched on here; `edu-chung-nhan-tat.test.ts` covers it off.
// Every name is made up.
process.env.EDU_CERT_PUBLIC_PAGE = '1';
process.env.EDU_CERT_VERIFY_URL = 'https://example.test/xac-thuc';
afterAll(() => {
  delete process.env.EDU_CERT_PUBLIC_PAGE;
  delete process.env.EDU_CERT_VERIFY_URL;
});
beforeEach(() => {
  resetCertificateLimits();
});

type TestApp = Parameters<typeof adminSession>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;
type Request = (path: string, init?: RequestInit) => Promise<Response>;

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const errorOf = async (response: Response) => {
  const { requestId: _id, ...error } = (
    (await response.json()) as { error: Record<string, unknown> }
  ).error;
  return error;
};

const lookUp = (request: Request, ma: unknown) =>
  request('/chungNhan/traCuu', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ ma }),
  });

/** Two branches, one level-up in each, and the people of the club. */
async function arrange(testApp: TestApp, connection: unknown) {
  const q = (connection as { query: any }).query;
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cn-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'cn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: 'Nguyễn Minh An' })
    .where('id', '=', ids.hocVienA)
    .execute();
  const levelUp = async (hocVienId: number, ngay: string) => {
    await q
      .insertInto('eduHocVienLenCap')
      .values({
        hocVienId,
        tuLevelKey: 'tot',
        denLevelKey: 'ma',
        ngay,
        nguoiXacNhanId: hlvA.id,
      })
      .execute();
    return Number(
      (
        await q
          .selectFrom('eduHocVienLenCap')
          .select('id')
          .where('hocVienId', '=', hocVienId)
          .executeTakeFirstOrThrow()
      ).id,
    );
  };
  const lenCapA = await levelUp(ids.hocVienA, '2027-04-01');
  const lenCapB = await levelUp(ids.hocVienB, '2027-04-02');
  const pending = async (session: Session) =>
    dataOf(await post(session, '/chungNhan/choCap', {}));
  const issued = async (session: Session) =>
    dataOf(await post(session, '/chungNhan/danhSach', {}));
  const issue = (session: Session, lenCapId: number, extra: object = {}) =>
    post(session, '/chungNhan/cap', { lenCapId, ...extra });
  return {
    q,
    admin,
    hlvA,
    hlvB,
    managerA,
    accountant,
    ids,
    lenCapA,
    lenCapB,
    pending,
    issued,
    issue,
  };
}

describe('the rules of a certificate', () => {
  it('draws codes from an alphabet without 0, O, 1, I or L', () => {
    expect(CERT_CODE_ALPHABET).not.toMatch(/[0O1IL]/u);
    const codes = Array.from({ length: 500 }, newCertificateCode);
    for (const code of codes)
      expect(code).toMatch(new RegExp(`^[${CERT_CODE_ALPHABET}]{10}$`, 'u'));
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('reads a code however it was typed, and refuses what cannot be one', () => {
    expect(normalizeCertificateCode(' abcde-fgh23 ')).toBe('ABCDEFGH23');
    for (const wrong of ['', 'ABCDE', 'ABCDEFGH2O', 'ABCDEFGH234', "A' OR 1"])
      expect(normalizeCertificateCode(wrong)).toBeNull();
  });

  it('always abbreviates a name, even a name of one word', () => {
    expect(certificateName('Nguyễn Minh An')).toBe('N. M. An');
    expect(certificateName('  Trần   Bình ')).toBe('T. Bình');
    expect(certificateName('An')).toBe('A.');
    expect(certificateName('')).toBe('');
  });

  it('prints the configured address with the code after #, or the default one', () => {
    expect(certificateUrl('ABCDEFGH23')).toBe(
      'https://example.test/xac-thuc#ABCDE-FGH23',
    );
    try {
      for (const bad of ['', 'dsc.edu.vn/xac-thuc', 'javascript:alert(1)']) {
        process.env.EDU_CERT_VERIFY_URL = bad;
        expect(verifyUrl()).toEqual({
          url: DEFAULT_VERIFY_URL,
          configured: false,
        });
      }
    } finally {
      process.env.EDU_CERT_VERIFY_URL = 'https://example.test/xac-thuc';
    }
  });
});

test('each role sees its own level-ups; only the administrator and the branch manager issue', async ({
  testApp,
  connection,
  request,
}) => {
  const {
    admin,
    hlvA,
    managerA,
    accountant,
    ids,
    lenCapA,
    lenCapB,
    pending,
    issued,
    issue,
  } = await arrange(testApp, connection);

  expect((await pending(admin)).tong).toBe(2);
  for (const session of [managerA.session, hlvA.session]) {
    const list = await pending(session);
    expect(list.danhSach.map((row: any) => row.hocVienId)).toEqual([
      ids.hocVienA,
    ]);
  }
  expect((await post(accountant.session, '/chungNhan/choCap', {})).status).toBe(
    403,
  );
  // A coach only looks.
  expect((await issue(hlvA.session, lenCapA)).status).toBe(403);
  expect((await issue(accountant.session, lenCapA)).status).toBe(403);
  // Another branch does not exist for a manager.
  const other = await issue(managerA.session, lenCapB);
  expect(other.status).toBe(404);
  expect((await errorOf(other)).reason).toBe('EDU_CERT_LEVEL_UP_NOT_FOUND');
  expect((await issue(managerA.session, 987_654)).status).toBe(404);

  const made = await issue(managerA.session, lenCapA);
  expect(made.status).toBe(201);
  expect((await issue(admin, lenCapB)).status).toBe(201);
  expect((await pending(admin)).tong).toBe(0);

  expect((await issued(admin)).tong).toBe(2);
  const own = await issued(hlvA.session);
  expect(own.danhSach).toHaveLength(1);
  expect(own.danhSach[0]).toMatchObject({
    hocVienId: ids.hocVienA,
    tuCap: 'tot',
    denCap: 'ma',
    ngayLenCap: '2027-04-01',
    trangThai: 'hieu_luc',
  });
  expect(own.cauHinh).toEqual({
    urlTraCuu: 'https://example.test/xac-thuc',
    daCauHinhUrl: true,
    trangTraCuuMo: true,
  });

  for (const path of ['choCap', 'danhSach', 'cap', 'xem', 'thuHoi'])
    expect(
      (
        await request(`/chungNhan/${path}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost',
          },
          body: '{}',
        })
      ).status,
    ).toBe(401);
});

test('a level-up gets one certificate, also when asked twice at once', async ({
  testApp,
  connection,
}) => {
  const { q, admin, lenCapA, issue } = await arrange(testApp, connection);
  const answers = await Promise.all([
    issue(admin, lenCapA),
    issue(admin, lenCapA),
    issue(admin, lenCapA),
  ]);
  expect(answers.map((response) => response.status).sort()).toEqual([
    201, 409, 409,
  ]);
  const again = await issue(admin, lenCapA);
  expect(again.status).toBe(409);
  expect((await errorOf(again)).reason).toBe('EDU_CERT_ALREADY_ISSUED');
  const rows = await q.selectFrom('eduChungNhan').selectAll().execute();
  expect(rows).toHaveLength(1);
  // The row remembers no name.
  expect(JSON.stringify(rows)).not.toMatch(/Nguyễn|Minh/u);
});

test('a passed level-up test can be required', async ({
  testApp,
  connection,
}) => {
  const { q, admin, hlvA, ids, lenCapA, pending, issue } = await arrange(
    testApp,
    connection,
  );
  const idOf = async (table: string, column: string, value: string) =>
    Number(
      (
        await q
          .selectFrom(table)
          .select('id')
          .where(column, '=', value)
          .executeTakeFirstOrThrow()
      ).id,
    );
  const refused = await issue(admin, lenCapA, { yeuCauBaiDat: true });
  expect(refused.status).toBe(400);
  expect((await errorOf(refused)).reason).toBe('EDU_CERT_NO_PASSED_TEST');

  await q
    .insertInto('eduChuDe')
    .values({ levelKey: 'tot', ma: 'CD-CN', ten: 'Chủ đề Mẫu', thuTu: 1 })
    .execute();
  await q
    .insertInto('eduKyNang')
    .values({
      chuDeId: await idOf('eduChuDe', 'ma', 'CD-CN'),
      ma: 'KN-CN',
      ten: 'Kỹ năng Mẫu',
      thuTu: 1,
    })
    .execute();
  const kyNangId = await idOf('eduKyNang', 'ma', 'KN-CN');
  await q
    .insertInto('eduBaiKiemTra')
    .values({
      ten: 'Bài lên cấp Mẫu',
      loai: 'len_cap',
      levelKey: 'tot',
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      ngay: '2027-03-30',
      diemDat: 70,
      trangThai: 'nhap',
      nguoiTaoId: hlvA.id,
      createdAt: new Date('2027-03-30T03:00:00.000Z'),
    })
    .execute();
  const baiKiemTraId = await idOf('eduBaiKiemTra', 'ten', 'Bài lên cấp Mẫu');
  await q
    .insertInto('eduBaiKiemTraKyNang')
    .values({ baiKiemTraId, kyNangId, diemToiDa: 10 })
    .execute();
  await q
    .insertInto('eduKetQuaKiemTra')
    .values({
      baiKiemTraId,
      hocVienId: ids.hocVienA,
      kyNangId,
      diem: 8,
      nguoiNhapId: hlvA.id,
      capNhatLuc: new Date('2027-03-30T04:00:00.000Z'),
    })
    .execute();
  const flag = async () =>
    (await pending(admin)).danhSach.find((row: any) => row.lenCapId === lenCapA)
      .coBaiDat;
  // A test that is not closed does not count.
  expect(await flag()).toBe(false);
  expect((await issue(admin, lenCapA, { yeuCauBaiDat: true })).status).toBe(
    400,
  );

  await q
    .updateTable('eduBaiKiemTra')
    .set({ trangThai: 'da_chot' })
    .where('id', '=', baiKiemTraId)
    .execute();
  expect(await flag()).toBe(true);
  expect((await issue(admin, lenCapA, { yeuCauBaiDat: true })).status).toBe(
    201,
  );
});

test('the lookup answers the abbreviated name and nothing about who or where', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvA, managerA, lenCapA, lenCapB, issued, issue } =
    await arrange(testApp, connection);
  const { id } = await dataOf(await issue(admin, lenCapA));
  const { id: idB } = await dataOf(await issue(admin, lenCapB));
  const rowA = (await issued(admin)).danhSach.find((row: any) => row.id === id);

  const printed = await dataOf(
    await post(hlvA.session, '/chungNhan/xem', { id }),
  );
  expect(printed.urlTraCuu).toBe(
    `https://example.test/xac-thuc#${rowA.maChungNhan}`,
  );
  expect(printed.ten).toBe('N. M. An');
  expect(JSON.stringify(printed)).not.toContain('Nguyễn Minh An');
  // Another branch's certificate does not exist for a manager.
  expect(
    (await post(managerA.session, '/chungNhan/xem', { id: idB })).status,
  ).toBe(404);

  // Typed in small letters, without the dash.
  const response = await lookUp(
    request,
    rowA.maChungNhan.replace('-', '').toLowerCase(),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('x-robots-tag')).toBe('noindex');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  const found = await dataOf(response);
  expect(found).toEqual({
    ma: rowA.maChungNhan,
    ten: 'N. M. An',
    tuCap: 'tot',
    denCap: 'ma',
    ngayLenCap: '2027-04-01',
    ngayCap: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u),
    trangThai: 'hieu_luc',
  });

  // A malformed code and a code that does not exist are one answer.
  const unknown = await lookUp(request, 'ZZZZZ-ZZZZZ');
  const malformed = await lookUp(request, "'; drop table --");
  const empty = await lookUp(request, '');
  expect([unknown.status, malformed.status, empty.status]).toEqual([
    404, 404, 404,
  ]);
  const answer = await errorOf(unknown);
  expect(answer.reason).toBe('EDU_CERT_NOT_FOUND');
  expect(await errorOf(malformed)).toEqual(answer);
  expect(await errorOf(empty)).toEqual(answer);
});

test('only the administrator takes a certificate back, and the lookup says so', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, managerA, hlvA, lenCapA, issued, issue, pending } =
    await arrange(testApp, connection);
  const { id } = await dataOf(await issue(admin, lenCapA));
  const code = (await issued(admin)).danhSach[0].maChungNhan;
  const revoke = (session: Session, lyDo = 'Cấp nhầm') =>
    post(session, '/chungNhan/thuHoi', { id, lyDo });

  expect((await revoke(managerA.session)).status).toBe(403);
  expect((await revoke(hlvA.session)).status).toBe(403);
  expect((await revoke(admin, '  ')).status).toBe(400);
  expect((await revoke(admin)).status).toBe(200);
  const twice = await revoke(admin);
  expect(twice.status).toBe(400);
  expect((await errorOf(twice)).reason).toBe('EDU_CERT_REVOKED');

  const found = await dataOf(await lookUp(request, code));
  expect(found.trangThai).toBe('da_thu_hoi');
  expect(found.ten).toBe('N. M. An');
  expect(JSON.stringify(found)).not.toContain('Cấp nhầm');
  // It cannot be printed again, and the level-up does not wait for another one.
  expect((await post(admin, '/chungNhan/xem', { id })).status).toBe(400);
  expect(
    (await pending(admin)).danhSach.map((row: any) => row.lenCapId),
  ).not.toContain(lenCapA);
});

test('guessing is slowed down', async ({ testApp, connection, request }) => {
  await arrange(testApp, connection);
  const statuses: number[] = [];
  for (let i = 0; i < 21; i += 1)
    statuses.push((await lookUp(request, 'ZZZZZ-ZZZZZ')).status);
  expect(statuses.slice(0, 20)).toEqual(Array(20).fill(404));
  expect(statuses[20]).toBe(429);
});

test('switched off while running, the lookup is a path that does not exist', async ({
  request,
}) => {
  process.env.EDU_CERT_PUBLIC_PAGE = '0';
  try {
    const response = await lookUp(request, 'ABCDE-FGH23');
    expect(response.status).toBe(404);
    expect((await errorOf(response)).reason).toBe('ROUTE_NOT_FOUND');
    expect((await request('/chungNhan/traCuu')).status).toBe(404);
  } finally {
    process.env.EDU_CERT_PUBLIC_PAGE = '1';
  }
  expect((await request('/chungNhan/traCuu')).status).toBe(200);
});
