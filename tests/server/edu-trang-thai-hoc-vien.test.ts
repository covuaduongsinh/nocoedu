import { expect } from 'vitest';

import { HOC_VIEN_STATUSES } from '../../shared/edu-hoc-vien-status.js';
import { adminSession, post, seedSchool, test } from '../helpers/edu.js';

type Bang = {
  data: { id: number; trangThai: string }[];
  meta: { total: number; summary: Record<string, number> };
};

test('the five student statuses are accepted everywhere and the tabs count them', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const ids = await seedSchool(connection, {
    hlvA: '',
    hlvB: '',
    managerA: '',
  });

  expect(HOC_VIEN_STATUSES).toEqual([
    'dang_hoc',
    'hoc_thu',
    'cho_xep_lop',
    'tam_nghi',
    'da_nghi',
  ]);

  const read = async (query = '') =>
    (await (
      await admin.fetch(`/hocVien/bang?pageSize=100${query}`)
    ).json()) as Bang;
  const before = (await read()).meta.summary;

  const created: Record<string, number> = {};
  for (const trangThai of HOC_VIEN_STATUSES) {
    const res = await post(admin, '/hocVien/taoMoi', {
      hoTen: `HV ${trangThai}`,
      namSinh: 2015,
      coSoId: ids.coSoA,
      trangThai,
    });
    expect({ trangThai, status: res.status }).toEqual({
      trangThai,
      status: 201,
    });
    created[trangThai] = (
      (await res.json()) as { data: { id: number } }
    ).data.id;

    const exported = await post(admin, '/hocVien/xuatCsv', { trangThai });
    expect({ trangThai, status: exported.status }).toEqual({
      trangThai,
      status: 200,
    });
    const filter = encodeURIComponent(
      JSON.stringify([{ field: 'trangThai', op: 'eq', value: trangThai }]),
    );
    const filtered = await admin.fetch(`/hocVien/bang?filter=${filter}`);
    expect({ trangThai, status: filtered.status }).toEqual({
      trangThai,
      status: 200,
    });
  }

  // None of the new students has a class: waiting = cho_xep_lop, plus studying and trial students without a class.
  // A student on break or gone is not waiting for a class.
  const after = (await read()).meta.summary;
  expect(after.choXepLop - before.choXepLop).toBe(3);
  expect(after.other - before.other).toBe(2);

  const waiting = (await read('&tab=cho_xep_lop')).data.map((r) => r.id);
  expect(waiting).toEqual(
    expect.arrayContaining([
      created.dang_hoc,
      created.hoc_thu,
      created.cho_xep_lop,
    ]),
  );
  expect(waiting).not.toContain(created.tam_nghi);
  expect(waiting).not.toContain(created.da_nghi);

  const other = (await read('&tab=other')).data.map((r) => r.id);
  expect(other).toEqual(
    expect.arrayContaining([created.tam_nghi, created.da_nghi]),
  );
  expect(other).not.toContain(created.hoc_thu);
});
