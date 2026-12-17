/**
 * Rewrites the literal permission-set data of `database/main/seeds/202611090002_edu_permission_sets.ts` from
 * `database/seed-data/edu-permission-sets.ts`. A seed is loaded on its own and cannot import application code, so
 * the grants are copied into it. Run `pnpm exec tsx scripts/generate-edu-permission-seed.mts` after changing the
 * declarations, then `pnpm exec prettier --write` the seed. `tests/server/edu-permission-sets.test.ts` fails when
 * the two differ. Edit the seed only before it has run anywhere; afterwards write a new seed or a data migration.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { EDU_PERMISSION_SETS } from '../database/seed-data/edu-permission-sets.ts';

const file = path.resolve(
  import.meta.dirname,
  '../database/main/seeds/202611090002_edu_permission_sets.ts',
);
// Written as a TypeScript literal (bare keys, single quotes) so it passes the project's lint rules unchanged.
// The CSV `import` and `export` actions of `edu.hocVien` were added after this seed had run on real databases, so they are granted by
// `202611110001_edu_hoc_vien_import_grant` and `202611110002_edu_hoc_vien_export_grant` instead. Leaving it out keeps this seed what it was when it first ran.
const withoutLaterActions = (grants: readonly unknown[]): unknown[] =>
  grants.map((grant) => {
    const g = grant as {
      resource: { type: string; id: string };
      actions: { action: string }[];
    };
    return g.resource.type === 'composite' && g.resource.id === 'edu.hocVien'
      ? {
          ...g,
          actions: g.actions.filter(
            (a) => !['import', 'export'].includes(a.action),
          ),
        }
      : g.resource.type === 'composite' && g.resource.id === 'edu.nhanXet'
        ? // `publish` came later: `202612110030_edu_nhan_xet_phat_hanh_grant`.
          { ...g, actions: g.actions.filter((a) => a.action !== 'publish') }
        : g.resource.type === 'composite' && g.resource.id === 'edu.buoiHoc'
          ? // `nghi` came later still: `202612080001_edu_buoi_nghi_grant`, the teacher changes with `202612100001_edu_my_sessions_grant`.
            {
              ...g,
              actions: g.actions.filter(
                (a) =>
                  !['nghi', 'assignTeacher', 'assignTeacherMarked'].includes(
                    a.action,
                  ),
              ),
            }
          : g;
  });
// The books page and the `edu.sach` grant were added later still: `202611130003_edu_sach_grant`.
const withoutSach = (grants: readonly unknown[]): unknown[] =>
  grants.filter((grant) => {
    const g = grant as { resource: { type: string; id: string } };
    return (
      g.resource.id !== 'edu.sach' &&
      g.resource.id !== 'edu.phatSach' &&
      g.resource.id !== 'edu.tuyenSinh' &&
      g.resource.id !== 'edu.hoSoGv' &&
      g.resource.id !== 'edu.sachHoc' &&
      g.resource.id !== 'edu.heThong' &&
      g.resource.id !== 'edu.lopNhom' &&
      g.resource.id !== 'edu.chuongTrinh' &&
      g.resource.id !== 'edu.kienThuc' &&
      g.resource.id !== 'edu.kiemTra' &&
      g.resource.id !== 'edu.soQuy' &&
      g.resource.id !== 'edu.bangGia' &&
      g.resource.id !== 'edu.chamSoc' &&
      g.resource.id !== 'edu.trangThaiHv' &&
      g.resource.id !== 'edu.phanAnh' &&
      g.resource.id !== 'edu.luatNhac' &&
      g.resource.id !== 'edu.thanhToanHuy' &&
      g.resource.id !== 'edu.thanhToanSuaNgay' &&
      g.resource.id !== 'edu.goiHocChuyen' &&
      g.resource.id !== 'edu.soDuDieuChinh' &&
      g.resource.id !== 'edu.goiHocHuy' &&
      g.resource.id !== 'edu.luong' &&
      g.resource.id !== 'edu.deNghiThu' &&
      g.resource.id !== 'edu.baoLuu' &&
      g.resource.id !== 'edu.choXepLop' &&
      g.resource.id !== 'edu.hocThu' &&
      g.resource.id !== 'edu.suKien' &&
      g.resource.id !== 'edu.marketing' &&
      g.resource.id !== 'edu.gopTrung' &&
      g.resource.id !== 'edu.baiTapCo' &&
      g.resource.id !== 'edu.btvn' &&
      g.resource.id !== 'edu.congPhuHuynh' &&
      g.resource.id !== 'edu.giaHan' &&
      g.resource.id !== 'edu.chungNhan' &&
      g.resource.id !== 'edu.viec'
    );
  });
// The coach set read sessions, attendance and the student list through `edu.mySessions` only from
// `202612100001_edu_my_sessions_grant`; this seed keeps `edu.myClasses` for them.
const withoutSessionScope = (grants: readonly unknown[]): unknown =>
  JSON.parse(
    JSON.stringify(grants).replaceAll('edu.mySessions', 'edu.myClasses'),
  );
const literal = JSON.stringify(
  // The bot sets have a seed of their own (`202612170001_edu_bot_grant`).
  EDU_PERMISSION_SETS.filter((set) => !set.key.startsWith('edu_bot')).map(
    ({ key, title, grants }) => ({
      key,
      title,
      grants: withoutSach(
        withoutLaterActions(withoutSessionScope(grants) as unknown[]),
      ),
    }),
  ),
  null,
  2,
)
  .replace(/"([A-Za-z_][A-Za-z0-9_]*)":/gu, '$1:')
  .replace(/"([^"\\]*)"/gu, "'$1'");
const source = readFileSync(file, 'utf8');
const marker = '}[] = ';
const begin = source.indexOf(marker) + marker.length;
const end = source.indexOf(';\n\nexport default');
if (begin < marker.length || end < 0) throw new Error('Seed markers not found');
writeFileSync(file, source.slice(0, begin) + literal + source.slice(end));
