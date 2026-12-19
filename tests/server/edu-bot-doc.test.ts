import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import { botTool, botWithKey, mcp } from '../helpers/edu-bot.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const TOOLS = ['edu_bot_tinh_hinh', 'edu_bot_viec', 'edu_bot_nguoi_nhan'];

/** A Vietnam day `days` away from today. */
const day = (days: number): string =>
  todayVn(new Date(Date.now() + days * 86_400_000));

test('the read tools count by branch and show the bot only its own tasks, with no names or phone numbers', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const bot = await botWithKey(testApp, admin);
  const manager = await userWithRole(
    testApp,
    admin,
    'quan-ly',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: 'a',
    hlvB: 'b',
    managerA: manager.id,
  });
  const q = connection.query;

  const contact = (hoTen: string, trangThai: string, ngayNhac: string) => ({
    hoTen,
    soDienThoai: '0900000011',
    coSoId: ids.coSoA,
    trangThai,
    ngayTao: day(-10),
    ngayNhac,
  });
  await q
    .insertInto('eduLienHe')
    .values([
      contact('Phụ huynh Mẫu A', 'moi', day(-1)),
      contact('Phụ huynh Mẫu B', 'moi', day(0)),
      contact('Phụ huynh Mẫu C', 'moi', day(3)),
      contact('Phụ huynh Mẫu D', 'khong_chot', day(-1)),
    ])
    .execute();
  const session = (trangThai: string, ngay: string) => ({
    lopId: ids.lopA,
    ngay,
    gioBatDau: '17:30',
    gioKetThuc: '19:00',
    trangThai,
  });
  await q
    .insertInto('eduBuoiHoc')
    .values([
      session('du_kien', day(-2)),
      session('da_diem_danh', day(-3)),
      session('du_kien', day(3)),
    ])
    .execute();

  for (const body of [
    { noiDung: 'Việc có học viên', hocVienId: ids.hocVienA },
    { noiDung: 'Việc không gắn ai' },
  ]) {
    const made = await post(admin, '/viec/tao', {
      ...body,
      nguoiDuocGiaoId: bot.id,
    });
    expect(made.status).toBeLessThan(300);
  }
  const task = (values: Record<string, unknown>) => ({
    coSoId: ids.coSoA,
    nguoiTaoId: manager.id,
    trangThai: 'mo',
    createdAt: new Date(),
    ...values,
  });
  await q
    .insertInto('eduViec')
    .values([
      task({
        noiDung: 'Việc cũ đã quá hạn',
        nguoiDuocGiaoId: bot.id,
        hanXuLy: day(-1),
        ngayTao: day(-40),
      }),
      task({
        noiDung: 'Việc của người khác',
        nguoiDuocGiaoId: manager.id,
        hanXuLy: null,
        ngayTao: day(0),
      }),
    ])
    .execute();

  const summary = await botTool(request, bot.secret, 'edu_bot_tinh_hinh');
  expect(summary.ok).toBe(true);
  const branches = summary.coSo as Record<string, unknown>[];
  expect(branches.find((row) => row.coSoId === ids.coSoA)).toMatchObject({
    lienHeDenHan: 2,
    buoiChuaDiemDanh: 1,
    viecQuaHan: 1,
  });

  const mine = await botTool(request, bot.secret, 'edu_bot_viec');
  const tasks = mine.viec as Record<string, unknown>[];
  expect(mine.tong).toBe(3);
  expect(tasks.map((t) => t.noiDung).sort()).toEqual(
    ['Việc có học viên', 'Việc cũ đã quá hạn', 'Việc không gắn ai'].sort(),
  );
  const student = await q
    .selectFrom('eduHocVien')
    .select('ma')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(tasks.find((t) => t.noiDung === 'Việc có học viên')).toMatchObject({
    maHocVien: student.ma,
    coLienHe: false,
  });
  expect(
    tasks.find((t) => t.noiDung === 'Việc không gắn ai')?.maHocVien,
  ).toBeNull();
  expect(Object.keys(tasks[0] ?? {}).sort()).toEqual(
    [
      'coLienHe',
      'coSoId',
      'hanXuLy',
      'id',
      'maHocVien',
      'ngayTao',
      'noiDung',
    ].sort(),
  );
  expect(
    (await botTool(request, bot.secret, 'edu_bot_viec', { limit: 1 }))
      .viec as unknown[],
  ).toHaveLength(1);
  expect(
    (await botTool(request, bot.secret, 'edu_bot_viec', { limit: 51 })).ok,
  ).toBe(false);

  const people = await botTool(request, bot.secret, 'edu_bot_nguoi_nhan');
  const list = people.nguoi as { id: string; ten: string }[];
  expect(list.map((p) => p.id)).toContain(manager.id);
  expect(list.map((p) => p.id)).not.toContain(bot.id);
  expect(Object.keys(list[0] ?? {}).sort()).toEqual(['id', 'ten']);

  // A field a tool does not know is refused, not dropped: the same as the write tools.
  for (const name of TOOLS) {
    const answer = await botTool(request, bot.secret, name, { coSoId: 1 });
    expect({ name, ok: answer.ok }).toEqual({ name, ok: false });
  }

  for (const answer of [summary, mine, people]) {
    expect(JSON.stringify(answer)).not.toMatch(
      /Học viên Mẫu|Phụ huynh Mẫu|0900000/u,
    );
  }
});

test('a key without edu.bot is refused by every read tool, the administrator’s key too', async ({
  testApp,
  request,
}) => {
  const admin = await adminSession(testApp);
  const gateOnly = [
    {
      resource: { type: 'settings', id: 'mcpServer.configuration' },
      actions: [{ action: 'use' }],
    },
  ];
  const bot = await botWithKey(testApp, admin, { grants: gateOnly });
  const created = await post(admin, '/apiKeys', {
    name: 'admin-gate-only',
    expiresInDays: 90,
    permissions: { grants: gateOnly },
  });
  expect(created.status).toBe(201);
  const adminKey = ((await created.json()) as { data: { secret: string } }).data
    .secret;

  for (const secret of [bot.secret, adminKey]) {
    expect((await mcp(request, secret, 'tools/list')).status).toBe(200);
    for (const name of TOOLS) {
      const answer = await botTool(request, secret, name);
      expect({ name, ok: answer.ok, code: answer.code }).toEqual({
        name,
        ok: false,
        code: 'PERMISSION_DENIED',
      });
    }
  }
});
