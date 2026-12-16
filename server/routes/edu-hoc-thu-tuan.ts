import { describeAudit } from '@nocobase/audit';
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
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  HOC_THU_CANCELLED,
  HOC_THU_DANH_SACH_MAX_DAYS,
  HOC_THU_KET_QUA,
  HOC_THU_NHAN_XET_MAX,
  LY_DO_KHONG_CHOT,
} from '../../shared/edu-hoc-thu.js';
import { anyOf } from '../edu/filters.js';
import { readArrivals } from '../edu/hoc-thu.js';
import { recordContactStatus } from '../edu/lien-he-lich-su.js';
import { asText } from '../edu/names.js';
import { addDays, todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * The week of trial lessons (D2-02b of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 * `/hocThu/danhSach` lists the lessons of a period the caller may see (a coach: only their classes) without any phone
 * number; `/hocThu/ketQua` writes what came of one: the note (`ghiNhanXet`, the coach too) and the outcome
 * (`manage`). Not enrolling asks for a reason and closes the contact; none of it moves a balance.
 */
const Id = z.coerce.number().int().positive();

const ListInput = z.object({
  tuNgay: z.iso.date(),
  denNgay: z.iso.date(),
  coSoId: Id.optional(),
  lopId: Id.optional(),
});

const OutcomeInput = z.object({
  id: Id,
  nhanXetNgan: z.string().trim().max(HOC_THU_NHAN_XET_MAX).optional(),
  ketQua: z.enum(HOC_THU_KET_QUA).optional(),
  lyDo: z.enum(LY_DO_KHONG_CHOT).optional(),
});

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

const denied = () =>
  eduError(
    'PERMISSION_DENIED',
    'EDU_PERMISSION_DENIED',
    'You may not write this.',
  );

type Row = Record<string, unknown>;
type Finder = { findMany(arg: unknown): Promise<Row[]> };

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/hocThu/danhSach', '/hocThu/ketQua']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/hocThu/danhSach',
      declare('List the trial lessons of a period', 'listTrialLessons'),
      needs('edu.hocThu', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        if (
          input.denNgay < input.tuNgay ||
          input.denNgay > addDays(input.tuNgay, HOC_THU_DANH_SACH_MAX_DAYS)
        ) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DATE_RANGE',
            'Choose a period of at most two months.',
            'denNgay',
          );
        }
        const trialPolicy = policyOf(c, 'eduHocThu');
        const manage = await optionalPolicy(
          c,
          'edu.hocThu',
          'manage',
          'eduHocThu',
        );
        const note = await optionalPolicy(
          c,
          'edu.hocThu',
          'ghiNhanXet',
          'eduHocThu',
        );
        const query = database.connection().query;
        let inRange = query
          .selectFrom('eduHocThu')
          .select('id')
          .where('ngay', '>=', input.tuNgay)
          .where('ngay', '<=', input.denNgay)
          .where('trangThai', '!=', HOC_THU_CANCELLED);
        if (input.coSoId) inRange = inRange.where('coSoId', '=', input.coSoId);
        if (input.lopId) inRange = inRange.where('lopId', '=', input.lopId);
        const ids = (await inRange.orderBy('ngay').limit(500).execute()).map(
          (row) => Number(row.id),
        );
        if (ids.length === 0) return c.json({ data: { hocThu: [] } });

        // Which of them the caller may see is the record scope of the trial table.
        const visible: number[] = [];
        const repository = database
          .repository('eduHocThu')
          .withPolicy(trialPolicy) as unknown as Finder;
        for (let at = 0; at < ids.length; at += 100) {
          const part = ids.slice(at, at + 100);
          const rows = await repository.findMany({
            filter: anyOf('id', part),
            limit: part.length,
          });
          visible.push(...rows.map((row) => Number(row.id)));
        }
        if (visible.length === 0) return c.json({ data: { hocThu: [] } });

        const rows = await query
          .selectFrom('eduHocThu as trial')
          .innerJoin('eduHocVien as student', 'student.id', 'trial.hocVienId')
          .innerJoin('eduLop as lop', 'lop.id', 'trial.lopId')
          .innerJoin('eduCoSo as branch', 'branch.id', 'trial.coSoId')
          .select([
            'trial.id as id',
            'trial.hocVienId as hocVienId',
            'trial.lienHeId as lienHeId',
            'trial.lopId as lopId',
            'trial.coSoId as coSoId',
            'trial.ngay as ngay',
            'trial.gio as gio',
            'trial.ketQua as ketQua',
            'trial.nhanXetNgan as nhanXetNgan',
            'student.ma as ma',
            'student.hoTen as hoTen',
            'student.namSinh as namSinh',
            'student.trangThai as trangThaiHocVien',
            'lop.ten as lopTen',
            'branch.ten as coSoTen',
          ])
          .where('trial.id', 'in', visible)
          .orderBy('trial.ngay')
          .orderBy('trial.gio')
          .orderBy('trial.id')
          .execute();
        const arrivals = await readArrivals(
          query,
          rows.map((row) => ({
            id: Number(row.id),
            hocVienId: Number(row.hocVienId),
            lopId: Number(row.lopId),
            ngay: asText(row.ngay),
          })),
        );
        return c.json({
          data: {
            coGhiKetQua: manage !== undefined,
            coGhiNhanXet: note !== undefined,
            // Never the phone nor the contact of the family: this list is the coach's too.
            hocThu: rows.map((row) => ({
              id: Number(row.id),
              hocVienId: Number(row.hocVienId),
              ma: asText(row.ma),
              hoTen: asText(row.hoTen),
              namSinh: Number(row.namSinh),
              dangHocThu: asText(row.trangThaiHocVien) === 'hoc_thu',
              lopId: Number(row.lopId),
              lopTen: asText(row.lopTen),
              coSoId: Number(row.coSoId),
              coSoTen: asText(row.coSoTen),
              ngay: asText(row.ngay),
              gio: row.gio ? asText(row.gio) : null,
              ketQua: row.ketQua ? asText(row.ketQua) : null,
              nhanXetNgan: row.nhanXetNgan ? asText(row.nhanXetNgan) : null,
              den: arrivals.get(Number(row.id)) ?? 'chua_diem_danh',
            })),
          },
        });
      },
    );

    router.post(
      '/hocThu/ketQua',
      declare('Write what came of a trial lesson', 'writeTrialOutcome'),
      describeAudit({
        resource: 'eduHocThu',
        action: 'writeTrialOutcome',
        redact: { fields: ['nhanXetNgan'] },
        resolveTargets: auditedTargets,
      }),
      apiValidator('json', OutcomeInput),
      async (c) => {
        const input = c.req.valid('json');
        const writesNote = input.nhanXetNgan !== undefined;
        const writesOutcome = input.ketQua !== undefined;
        if (!writesNote && !writesOutcome) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOTHING_TO_CHANGE',
            'Give the note or the outcome.',
          );
        }
        // Both are resolved before the transaction; each part needs its own action.
        const notePolicy = writesNote
          ? await optionalPolicy(c, 'edu.hocThu', 'ghiNhanXet', 'eduHocThu')
          : undefined;
        const managePolicy = writesOutcome
          ? await optionalPolicy(c, 'edu.hocThu', 'manage', 'eduHocThu')
          : undefined;
        if ((writesNote && !notePolicy) || (writesOutcome && !managePolicy))
          throw denied();
        if (input.ketQua === 'khong_dang_ky' && !input.lyDo) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_TRIAL_REASON_REQUIRED',
            'Say why the family did not enrol.',
            'lyDo',
          );
        }
        await database.transaction(async (connection) => {
          for (const policy of [notePolicy, managePolicy]) {
            if (!policy) continue;
            const seen = await connection
              .repository('eduHocThu')
              .withPolicy(policy)
              .findOne({ filter: { id: input.id } });
            if (!seen) {
              throw eduError(
                'NOT_FOUND',
                'EDU_TRIAL_NOT_FOUND',
                'Trial lesson not found.',
              );
            }
          }
          const trial = await connection.query
            .selectFrom('eduHocThu')
            .select(['lienHeId', 'ngay', 'trangThai'])
            .where('id', '=', input.id)
            .executeTakeFirstOrThrow();
          if (asText(trial.trangThai) === HOC_THU_CANCELLED) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_TRIAL_CANCELLED',
              'This trial lesson was cancelled.',
            );
          }
          if (asText(trial.ngay) > todayVn()) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_TRIAL_NOT_YET',
              'This trial lesson has not taken place yet.',
            );
          }
          await connection.query
            .updateTable('eduHocThu')
            .set({
              ...(writesNote ? { nhanXetNgan: input.nhanXetNgan || null } : {}),
              ...(writesOutcome ? { ketQua: input.ketQua } : {}),
            })
            .where('id', '=', input.id)
            .execute();
          if (!writesOutcome || trial.lienHeId == null) return;
          const lienHeId = Number(trial.lienHeId);
          const contact = await connection.query
            .selectFrom('eduLienHe')
            .select(['trangThai', 'lyDoKhongChot', 'coSoId'])
            .where('id', '=', lienHeId)
            .executeTakeFirst();
          // An enrolled contact stays enrolled: the outcome of a lesson never undoes it.
          if (!contact || asText(contact.trangThai) === 'da_chot') return;
          await recordContactStatus(connection.query, {
            lienHeId,
            coSoId: Number(contact.coSoId),
            tuTrangThai: asText(contact.trangThai),
            denTrangThai:
              input.ketQua === 'khong_dang_ky' ? 'khong_chot' : 'dang_cham_soc',
            lyDoKhongChot:
              input.ketQua === 'khong_dang_ky' ? (input.lyDo ?? null) : null,
            nguon: 'ket_qua_hoc_thu',
            nguoiThucHienId: currentUserId(c),
          });
          if (input.ketQua === 'khong_dang_ky') {
            await connection.query
              .updateTable('eduLienHe')
              .set({
                trangThai: 'khong_chot',
                lyDoKhongChot: input.lyDo,
                ngayNhac: null,
              })
              .where('id', '=', lienHeId)
              .execute();
          } else {
            // The lesson is over and the family has not said no: back to being looked after, to be called today.
            await connection.query
              .updateTable('eduLienHe')
              .set({
                trangThai: 'dang_cham_soc',
                lyDoKhongChot: null,
                ngayNhac: todayVn(),
              })
              .where('id', '=', lienHeId)
              .execute();
          }
        });
        noteAudit(c, 'eduHocThu', input.id);
        return c.json({ data: { id: input.id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
