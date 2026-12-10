import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { toCsv } from '../edu/csv.js';
import { buildStudentFile } from '../edu/ho-so.js';
import { asText } from '../edu/names.js';
import { asBoolean } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The student file ("Hồ sơ 360°"): everything the page `/hoc-vien/:id` shows about one student that is worked out
 * rather than read from one record API, in one answer (`POST /hocVien/hoSo360`).
 *
 * The student must be one the caller sees (`edu.hocVien` `view`); anything else is "not found". Each section is read
 * through the policies of the composite actions that own its data and is `null` when the caller does not hold them, so
 * a coach gets the sessions and no money, an accountant gets the money and the sessions, and nobody gets more than the
 * list pages would give them:
 *
 * - `buoiHoc` needs `edu.diemDanh` and `edu.buoiHoc` (`view`);
 * - `hocPhi` (the terms, the first-in-first-out allocation of the sessions to them, the money) needs `edu.goiHoc`,
 *   `edu.thanhToan` and `edu.soDu` (`view`): the allocation is computed from the balance ledger, so without it the page
 *   would show a guess;
 * - `sach` (books handed out and the book fund) needs `edu.phatSach` (`view`).
 *
 * The file itself is built by `server/edu/ho-so.ts`, which the parent portal shares; this route only says which
 * policies it is read through.
 *
 * The download of the sessions (`/hocVien/hoSo360/xuatCsv`) is an export: it needs `edu.baoCao` `export`, goes through
 * `csvCell` and writes one row of the export log (who, how many rows, never a name).
 */
const Id = z.coerce.number().int().positive();
const Input = z.object({ hocVienId: Id });

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu', 'HoSo360'],
    summary,
    operationId,
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/hocVien/hoSo360', '/hocVien/hoSo360/xuatCsv']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 64 * 1024 }),
      );
    }

    /** The file through the caller's own policies: the student must be one they see, each section needs its grants. */
    async function buildProfile(c: Context<EduEnv>, hocVienId: number) {
      const studentPolicy = await requiredPolicy(
        c,
        'edu.hocVien',
        'view',
        'eduHocVien',
      );
      const view = (resource: string, collection: string) =>
        optionalPolicy(c, resource, 'view', collection);
      const [
        eduLop,
        eduCoSo,
        eduLopNhom,
        eduDiemDanh,
        eduBuoiHoc,
        eduGoiHoc,
        eduThanhToan,
        eduSoDuNhatKy,
        eduPhatSach,
        eduSach,
        eduHocVienPhuHuynh,
        eduPhuHuynh,
        eduHocVienKyNang,
        eduBuoiHocKyNang,
        eduChuDe,
        eduKyNang,
      ] = await Promise.all([
        view('edu.lop', 'eduLop'),
        view('edu.coSo', 'eduCoSo'),
        view('edu.lopNhom', 'eduLopNhom'),
        view('edu.diemDanh', 'eduDiemDanh'),
        view('edu.buoiHoc', 'eduBuoiHoc'),
        view('edu.goiHoc', 'eduGoiHoc'),
        view('edu.thanhToan', 'eduThanhToan'),
        view('edu.soDu', 'eduSoDuNhatKy'),
        view('edu.phatSach', 'eduPhatSach'),
        view('edu.sach', 'eduSach'),
        view('edu.lienKet', 'eduHocVienPhuHuynh'),
        view('edu.phuHuynh', 'eduPhuHuynh'),
        view('edu.kienThuc', 'eduHocVienKyNang'),
        view('edu.kienThuc', 'eduBuoiHocKyNang'),
        view('edu.chuongTrinh', 'eduChuDe'),
        view('edu.chuongTrinh', 'eduKyNang'),
      ]);
      const file = await buildStudentFile(
        database,
        {
          kind: 'policy',
          policies: {
            eduHocVien: studentPolicy,
            eduLop,
            eduCoSo,
            eduLopNhom,
            eduDiemDanh,
            eduBuoiHoc,
            eduGoiHoc,
            eduThanhToan,
            eduSoDuNhatKy,
            eduPhatSach,
            eduSach,
            eduHocVienPhuHuynh,
            eduPhuHuynh,
            eduHocVienKyNang,
            eduBuoiHocKyNang,
            eduChuDe,
            eduKyNang,
          },
        },
        hocVienId,
      );
      if (!file) {
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      }
      return file;
    }

    router.post(
      '/hocVien/hoSo360',
      declare(
        'The student file: sessions, terms, tuition and books',
        'studentFile',
      ),
      needs('edu.hocVien', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const { hocVienId } = c.req.valid('json');
        return c.json({ data: await buildProfile(c, hocVienId) });
      },
    );

    router.post(
      '/hocVien/hoSo360/xuatCsv',
      declare(
        'Download the sessions of one student as a CSV file',
        'studentFileCsv',
      ),
      needs('edu.baoCao', 'export'),
      apiValidator('json', Input),
      async (c) => {
        const { hocVienId } = c.req.valid('json');
        const profile = await buildProfile(c, hocVienId);
        if (!profile.buoiHoc) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        }
        const rows = profile.buoiHoc.map((session) => [
          Number(session.stt),
          asText(session.ngay),
          asText(session.gioBatDau),
          asText(session.lopTen),
          asText(session.trangThai),
          asBoolean(session.daLamBtvn) ? 1 : 0,
          session.yThucDiem == null ? '' : Number(session.yThucDiem),
          asText(session.nhanXet),
          Number(session.soBuoiDaTru),
          session.kySo == null ? '' : Number(session.kySo),
        ]);
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId: currentUserId(c),
            loai: 'ho_so_buoi_hoc_csv',
            boLoc: { hocVienId },
            soDong: rows.length,
            createdAt: new Date(),
          })
          .execute();
        return new Response(
          toCsv(
            [
              'stt',
              'ngay',
              'gio',
              'lop',
              'trangThai',
              'btvn',
              'yThuc',
              'nhanXet',
              'truBuoi',
              'ky',
            ],
            rows,
          ),
          {
            headers: {
              'content-type': 'text/csv; charset=utf-8',
              'content-disposition': `attachment; filename="ho-so-${profile.hocVien.ma}.csv"`,
              'cache-control': 'no-store',
            },
          },
        );
      },
    );

    return new Hono().route('/', router);
  }),
];
