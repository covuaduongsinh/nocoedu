import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  LIEN_HE_OPEN_STATUSES,
  LIEN_HE_STATUSES,
  isLienHeStatus,
  isOpenLienHe,
} from '../../shared/edu-lien-he-status.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-00: one source for the states of an admissions contact, and the board counts the whole list on the server.

describe('the states of an admissions contact', () => {
  it('are one list, in the order of the pipeline, with the open ones apart', () => {
    expect([...LIEN_HE_STATUSES]).toEqual([
      'moi',
      'dang_cham_soc',
      'hen_hoc_thu',
      'da_chot',
      'khong_chot',
    ]);
    expect([...LIEN_HE_OPEN_STATUSES]).toEqual([
      'moi',
      'dang_cham_soc',
      'hen_hoc_thu',
    ]);
    expect(isLienHeStatus('da_chot')).toBe(true);
    expect(isLienHeStatus('la')).toBe(false);
    expect(isLienHeStatus(undefined)).toBe(false);
    expect(isOpenLienHe('dang_cham_soc')).toBe(true);
    expect(isOpenLienHe('da_chot')).toBe(false);
  });

  it('are listed nowhere else: a new state is a change to one file', () => {
    // Every file of the application that spells the first two states together would be a second list.
    const roots = ['server', 'client', 'shared'];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (
          /\.(ts|tsx)$/u.test(name) &&
          !path.endsWith('edu-lien-he-status.ts')
        ) {
          const source = readFileSync(path, 'utf8');
          if (/'moi',\s*'dang_cham_soc'/u.test(source)) offenders.push(path);
        }
      }
    };
    for (const root of roots) walk(join(process.cwd(), root));
    expect(offenders).toEqual([]);
  });
});

test('150 contacts over several pages are counted by state on the server, within the scope of the caller', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ds-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ds-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ds-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const plan: [string, number, number][] = [
    ['moi', 60, ids.coSoA],
    ['dang_cham_soc', 45, ids.coSoA],
    ['da_chot', 30, ids.coSoA],
    ['khong_chot', 15, ids.coSoA],
    // Another branch: out of the scope of the manager of A.
    ['moi', 7, ids.coSoB],
  ];
  let n = 0;
  for (const [trangThai, count, coSoId] of plan) {
    const rows = Array.from({ length: count }, () => ({
      hoTen: `Phụ huynh Mẫu ${++n}`,
      soDienThoai: `09${String(n).padStart(8, '0')}`,
      coSoId,
      trangThai,
      ngayTao: '2026-12-01',
    }));
    await q.insertInto('eduLienHe').values(rows).execute();
  }
  // The request the board sends: the same filter builder as the page.
  const { buildFilter } = await import('@nocobase/repository-input');
  const byStatus = async (session: typeof admin, trangThai: string) =>
    Number(
      (
        (await (
          await post(session, '/lienHe/count', {
            filter: buildFilter((f) => f.string('trangThai').eq(trangThai)),
          })
        ).json()) as { data: number }
      ).data,
    );
  for (const [status, expected] of [
    ['moi', 67],
    ['dang_cham_soc', 45],
    ['da_chot', 30],
    ['khong_chot', 15],
  ] as const)
    expect(await byStatus(admin, status)).toBe(expected);
  // The manager of A counts their own branch only.
  expect(await byStatus(managerA.session, 'moi')).toBe(60);
});
