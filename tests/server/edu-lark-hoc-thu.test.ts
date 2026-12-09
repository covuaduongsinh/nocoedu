import { expect } from 'vitest';

import { chayNhap, inBaoCao } from '../../server/edu/lark/nhap.js';
import { test } from '../helpers/edu.js';
import {
  buildFixture,
  fixtureSource,
  IDS,
  ms,
  withDealStudents,
  type FixtureTables,
} from '../helpers/lark-fixture.js';

// Every name, number and code here is made up (see the fixture).

const SESSION = 'recNhanXet2025s6a';

async function reset(connection: any): Promise<void> {
  for (const table of [
    'eduNhapLarkNhatKy',
    'eduNhanXetThang',
    'eduSoDuNhatKy',
    'eduThanhToan',
    'eduGoiHoc',
    'eduDiemDanh',
    'eduBuoiHoc',
    'eduDongY',
    'eduHocVienPhuHuynh',
    'eduPhuHuynh',
    'eduHocVienChuyenNhom',
    'eduHocVienLenCap',
    'eduHocVien',
    'eduLopLich',
    'eduLopNhom',
    'eduLop',
    'eduCoSoQuanLy',
    'eduCoSo',
  ])
    await connection.query.deleteFrom(table).allowAllRows().execute();
}

const options = async (connection: any, commit: boolean, update = true) => ({
  commit,
  userId: commit
    ? String(
        (
          await connection.query
            .selectFrom('user')
            .select('id')
            .executeTakeFirstOrThrow()
        ).id,
      )
    : null,
  delayMs: 0,
  ...(update ? { update: true } : {}),
});

const state = async (connection: any) => {
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['id', 'soBuoiConLai'])
    .where('externalId', '=', IDS.s6)
    .executeTakeFirstOrThrow();
  const session = await connection.query
    .selectFrom('eduDiemDanh')
    .select(['trangThai', 'soBuoiDaTru'])
    .where('externalId', '=', SESSION)
    .executeTakeFirstOrThrow();
  const ledger = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select('thayDoi')
    .where('hocVienId', '=', student.id)
    .execute();
  return {
    balance: Number(student.soBuoiConLai),
    ledger: ledger.reduce((sum: number, l: any) => sum + Number(l.thayDoi), 0),
    status: session.trangThai,
    deducted: Number(session.soBuoiDaTru),
  };
};

const base = (): FixtureTables => withDealStudents(buildFixture());

const s6Deals = (tables: FixtureTables) =>
  tables.dealHp.filter((deal) =>
    JSON.stringify(deal.fields['Học viên'] ?? null).includes(IDS.s6),
  );

/**
 * The made-up student s6 with a test day on his first session. He paid that same day and the course starts a week
 * later, so that session is the only one before his first paid course.
 */
function withTestDay(): FixtureTables {
  const tables = base();
  const day = tables.nhanXet2025.find((r) => r.recordId === SESSION)?.fields[
    'Ngày học - Day format'
  ];
  const [first, ...others] = s6Deals(tables);
  for (const deal of [first!, ...others])
    (deal.fields as any)['Ngày học test'] = day;
  (first!.fields as any)['Ngày nộp HP'] = day;
  (first!.fields as any)['Ngày bắt đầu'] = ms('2025-03-10');
  return tables;
}

test('the test-day session before the first payment is a trial session: nothing deducted, listed by code', async ({
  database,
  connection,
}) => {
  await reset(connection);
  await chayNhap(
    database,
    fixtureSource(base()),
    await options(connection, true),
  );
  const charged = await state(connection);
  expect(charged).toMatchObject({ status: 'co_mat', deducted: 1 });
  await reset(connection);

  const report = await chayNhap(
    database,
    fixtureSource(withTestDay()),
    await options(connection, true),
  );
  expect(await state(connection)).toEqual({
    balance: charged.balance + 1,
    ledger: charged.balance + 1,
    status: 'hoc_thu',
    deducted: 0,
  });
  expect(inBaoCao(report).join('\n')).toMatch(
    /Buổi học test không trừ.*: 1\b[\s\S]*HV-20240101-006/u,
  );
});

test('--update turns the already imported session into a trial one and gives it back, once', async ({
  database,
  connection,
}) => {
  await reset(connection);
  await chayNhap(
    database,
    fixtureSource(base()),
    await options(connection, true),
  );
  const charged = await state(connection);

  // Without --update the written row is left alone, and the dry run does not pretend otherwise.
  const plain = await chayNhap(
    database,
    fixtureSource(withTestDay()),
    await options(connection, false, false),
  );
  expect(plain.balance.rows.find((r) => r.hocVienKey === IDS.s6)).toMatchObject(
    { recomputed: charged.balance },
  );

  await chayNhap(
    database,
    fixtureSource(withTestDay()),
    await options(connection, true),
  );
  const after = await state(connection);
  expect(after).toEqual({
    balance: charged.balance + 1,
    ledger: charged.balance + 1,
    status: 'hoc_thu',
    deducted: 0,
  });
  const again = await chayNhap(
    database,
    fixtureSource(withTestDay()),
    await options(connection, true),
  );
  expect(again.capNhat?.rows).toEqual([]);
  expect(again.warnings.map((w) => w.code)).not.toContain('DIEM_DANH_DA_DOI');
  expect(await state(connection)).toEqual(after);
});

const NOT_EXEMPT: [string, (tables: FixtureTables) => void][] = [
  [
    'the course already started on the test day',
    (tables: FixtureTables) => {
      const [first] = s6Deals(tables);
      (first!.fields as any)['Ngày bắt đầu'] = (first!.fields as any)[
        'Ngày học test'
      ];
    },
  ],
  [
    'Lark ticked the session into a payment',
    (tables: FixtureTables) => {
      const [first] = s6Deals(tables);
      (first!.fields as any)['2025 Tkê ngày học'] = {
        link_record_ids: [SESSION],
      };
    },
  ],
  [
    'there are two sessions before the first course',
    (tables: FixtureTables) => {
      const [first] = s6Deals(tables);
      (first!.fields as any)['Ngày bắt đầu'] = ms('2025-04-01');
    },
  ],
];

for (const [reason, change] of NOT_EXEMPT)
  test(`nothing is exempt when ${reason}`, async ({ database, connection }) => {
    await reset(connection);
    const tables = withTestDay();
    change(tables);
    await chayNhap(
      database,
      fixtureSource(tables),
      await options(connection, true),
    );
    expect(await state(connection)).toMatchObject({
      status: 'co_mat',
      deducted: 1,
    });
  });
