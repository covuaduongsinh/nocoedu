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
import {
  databaseManagerToken,
  isUniqueConstraintViolation,
} from '@nocobase/db';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  CERT_REASON_MAX,
  formatCertificateCode,
  type CertificateSettings,
  type CertificateStatus,
} from '../../shared/edu-chung-nhan.js';
import {
  certificateUrl,
  certPageOn,
  newCertificateCode,
  passedLevelTests,
  publicCertificate,
  verifyUrl,
} from '../edu/chung-nhan.js';
import { portalLacksTrustedProxies } from '../edu/cong-phu-huynh.js';
import { asText } from '../edu/names.js';
import {
  chunksOf,
  readAllRows,
  readRowsByIds,
  type Row,
} from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Level-up certificates, the staff's side (D4-06). It works whether or not the public lookup is open.
 *
 * Every route has `auth.required()` and the composite action `edu.chungNhan`: `view` (administrator, branch manager of
 * their branches, coach of their classes) reads and prints, `manage` (administrator, branch manager) issues, `revoke`
 * (administrator) takes a certificate back. What is outside the caller's scope is "not found".
 *
 * Confirming a level-up issues nothing: a certificate is issued here, on purpose, once per level-up.
 */
const Id = z.coerce.number().int().positive();
const Paging = {
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(100).default(25),
};
const PendingInput = z.strictObject({ ...Paging });
const ListInput = z.strictObject({ ...Paging, hocVienId: Id.optional() });
const IssueInput = z.strictObject({
  lenCapId: Id,
  /** Issue only when a closed level-up test of the level left was passed. */
  yeuCauBaiDat: z.boolean().default(false),
});
const OneInput = z.strictObject({ id: Id });
const RevokeInput = z.strictObject({
  id: Id,
  lyDo: z.string().trim().min(1).max(CERT_REASON_MAX),
});
/** Level-ups one list reads; a club stays far below it. */
const MAX_LEVEL_UPS = 10_000;

const PATHS = [
  '/chungNhan/choCap',
  '/chungNhan/danhSach',
  '/chungNhan/cap',
  '/chungNhan/xem',
  '/chungNhan/thuHoi',
];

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

const notFound = () =>
  eduError('NOT_FOUND', 'EDU_CERT_NOT_FOUND', 'Certificate not found.');
const alreadyIssued = () =>
  eduError(
    'ALREADY_EXISTS',
    'EDU_CERT_ALREADY_ISSUED',
    'This level-up already has a certificate.',
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;
    const settings = (): CertificateSettings => {
      const { url, configured } = verifyUrl();
      return {
        urlTraCuu: url,
        daCauHinhUrl: configured,
        trangTraCuuMo: certPageOn() && !portalLacksTrustedProxies(app),
      };
    };

    for (const path of PATHS) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    router.post(
      '/chungNhan/choCap',
      declare(
        'The level-ups that have no certificate yet, newest first',
        'listPendingCertificates',
      ),
      needs('edu.chungNhan', 'view'),
      apiValidator('json', PendingInput),
      async (c) => {
        const { trang, limit } = c.req.valid('json');
        const levelUps = await readAllRows(
          database,
          'eduHocVienLenCap',
          policyOf(c, 'eduHocVienLenCap'),
          undefined,
          MAX_LEVEL_UPS,
        );
        const issued = new Set<number>();
        for (const part of chunksOf(
          levelUps.map((row) => Number(row.id)),
          400,
        ))
          for (const row of await query()
            .selectFrom('eduChungNhan')
            .select('lenCapId')
            .where('lenCapId', 'in', part)
            .execute())
            issued.add(Number(row.lenCapId));
        const waiting = levelUps
          .filter((row) => !issued.has(Number(row.id)))
          .sort(
            (a, b) =>
              asText(b.ngay).localeCompare(asText(a.ngay)) ||
              Number(b.id) - Number(a.id),
          );
        const page = waiting.slice((trang - 1) * limit, trang * limit);
        const students = await readRowsByIds(
          database,
          'eduHocVien',
          policyOf(c, 'eduHocVien'),
          page.map((row) => Number(row.hocVienId)),
        );
        const shown = page.filter((row) => students.has(Number(row.hocVienId)));
        const passed = await passedLevelTests(
          query(),
          shown.map((row) => ({
            hocVienId: Number(row.hocVienId),
            levelKey: asText(row.tuLevelKey),
          })),
        );
        return c.json({
          data: {
            tong: waiting.length,
            danhSach: shown.map((row) => {
              const student = students.get(Number(row.hocVienId));
              return {
                lenCapId: Number(row.id),
                hocVienId: Number(row.hocVienId),
                ma: asText(student?.ma),
                hoTen: asText(student?.hoTen),
                tuCap: asText(row.tuLevelKey) || null,
                denCap: asText(row.denLevelKey),
                ngayLenCap: asText(row.ngay),
                coBaiDat: passed(Number(row.hocVienId), asText(row.tuLevelKey)),
              };
            }),
          },
        });
      },
    );

    router.post(
      '/chungNhan/danhSach',
      declare(
        'The certificates the caller sees, newest first',
        'listCertificates',
      ),
      needs('edu.chungNhan', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const { trang, limit, hocVienId } = c.req.valid('json');
        const certificates = database
          .repository('eduChungNhan')
          .withPolicy(policyOf(c, 'eduChungNhan')) as unknown as {
          findMany(input: unknown): Promise<Row[]>;
          count(input: unknown): Promise<number>;
        };
        const filter = hocVienId
          ? buildFilter((f) => f.number('hocVienId').eq(hocVienId))
          : undefined;
        const [rows, total] = await Promise.all([
          certificates.findMany({
            ...(filter ? { filter } : {}),
            sort: buildSort((s) => s.field('id').desc()),
            limit,
            offset: (trang - 1) * limit,
          }),
          certificates.count(filter ? { filter } : {}),
        ]);
        const students = await readRowsByIds(
          database,
          'eduHocVien',
          policyOf(c, 'eduHocVien'),
          rows.map((row) => Number(row.hocVienId)),
        );
        return c.json({
          data: {
            tong: Number(total) || 0,
            cauHinh: settings(),
            danhSach: rows.map((row) => {
              const student = students.get(Number(row.hocVienId));
              return {
                id: Number(row.id),
                hocVienId: Number(row.hocVienId),
                ma: asText(student?.ma),
                hoTen: asText(student?.hoTen),
                maChungNhan: formatCertificateCode(asText(row.ma)),
                tuCap: asText(row.tuLevelKey) || null,
                denCap: asText(row.denLevelKey),
                ngayLenCap: asText(row.ngayLenCap),
                ngayCap: asText(row.ngayCap),
                trangThai: asText(row.trangThai) as CertificateStatus,
                lyDoThuHoi: asText(row.lyDoThuHoi) || null,
              };
            }),
          },
        });
      },
    );

    router.post(
      '/chungNhan/cap',
      declare('Issue the certificate of one level-up', 'issueCertificate'),
      describeAudit({
        resource: 'eduChungNhan',
        action: 'issueCertificate',
        resolveTargets: auditedTargets,
      }),
      needs('edu.chungNhan', 'manage'),
      apiValidator('json', IssueInput),
      async (c) => {
        const { lenCapId, yeuCauBaiDat } = c.req.valid('json');
        const userId = currentUserId(c);
        const levelUpPolicy = policyOf(c, 'eduHocVienLenCap');
        const studentPolicy = policyOf(c, 'eduHocVien');
        let id: number;
        try {
          id = await database.transaction(async (connection) => {
            // Both are read through the caller's scope: an insert is not limited by it.
            const levelUp = (await connection
              .repository('eduHocVienLenCap')
              .withPolicy(levelUpPolicy)
              .findOne({ filter: { id: lenCapId } })) as Row | null;
            const student = levelUp
              ? ((await connection
                  .repository('eduHocVien')
                  .withPolicy(studentPolicy)
                  .findOne({
                    filter: { id: Number(levelUp.hocVienId) },
                  })) as Row | null)
              : null;
            if (!levelUp || !student)
              throw eduError(
                'NOT_FOUND',
                'EDU_CERT_LEVEL_UP_NOT_FOUND',
                'Level-up not found.',
              );
            const q = connection.query;
            const existing = await q
              .selectFrom('eduChungNhan')
              .select('id')
              .where('lenCapId', '=', lenCapId)
              .executeTakeFirst();
            if (existing) throw alreadyIssued();
            const hocVienId = Number(levelUp.hocVienId);
            const from = asText(levelUp.tuLevelKey);
            if (yeuCauBaiDat) {
              const passed = await passedLevelTests(q, [
                { hocVienId, levelKey: from },
              ]);
              if (!passed(hocVienId, from))
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_CERT_NO_PASSED_TEST',
                  'No closed level-up test of this level was passed.',
                );
            }
            // 31^10 codes: a clash is not expected, and the unique index refuses one.
            const ma = newCertificateCode();
            await q
              .insertInto('eduChungNhan')
              .values({
                ma,
                lenCapId,
                hocVienId,
                coSoId: Number(student.coSoId),
                tuLevelKey: from || null,
                denLevelKey: asText(levelUp.denLevelKey),
                ngayLenCap: asText(levelUp.ngay),
                ngayCap: todayVn(),
                nguoiCapId: userId,
                trangThai: 'hieu_luc',
                createdAt: new Date(),
              })
              .execute();
            const row = await q
              .selectFrom('eduChungNhan')
              .select('id')
              .where('ma', '=', ma)
              .executeTakeFirstOrThrow();
            return Number(row.id);
          });
        } catch (error) {
          // Two people issuing the same level-up at once: the unique index lets one through.
          if (isUniqueConstraintViolation(error)) throw alreadyIssued();
          throw error;
        }
        noteAudit(c, 'eduChungNhan', id);
        return c.json({ data: { id } }, 201);
      },
    );

    router.post(
      '/chungNhan/xem',
      declare(
        'What the sheet of one certificate is printed from',
        'readCertificate',
      ),
      needs('edu.chungNhan', 'view'),
      apiValidator('json', OneInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const row = (await database
          .repository('eduChungNhan')
          .withPolicy(policyOf(c, 'eduChungNhan'))
          .findOne({ filter: { id } })) as Row | null;
        if (!row) throw notFound();
        const students = await readRowsByIds(
          database,
          'eduHocVien',
          policyOf(c, 'eduHocVien'),
          [Number(row.hocVienId)],
        );
        const student = students.get(Number(row.hocVienId));
        if (!student) throw notFound();
        if (asText(row.trangThai) !== 'hieu_luc')
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_CERT_REVOKED',
            'This certificate was taken back and cannot be printed.',
          );
        return c.json({
          data: {
            ...publicCertificate(row, asText(student.hoTen)),
            urlTraCuu: certificateUrl(asText(row.ma)),
          },
        });
      },
    );

    router.post(
      '/chungNhan/thuHoi',
      declare(
        'Take a certificate back; it stays on record',
        'revokeCertificate',
      ),
      describeAudit({
        resource: 'eduChungNhan',
        action: 'revokeCertificate',
        // The reason is free text and may name a child.
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.chungNhan', 'revoke'),
      apiValidator('json', RevokeInput),
      async (c) => {
        const { id, lyDo } = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduChungNhan');
        await database.transaction(async (connection) => {
          const found = await connection
            .repository('eduChungNhan')
            .withPolicy(policy)
            .findOne({ filter: { id } });
          if (!found) throw notFound();
          const { updatedCount } = await connection.query
            .updateTable('eduChungNhan')
            .set({
              trangThai: 'da_thu_hoi',
              thuHoiLuc: new Date(),
              nguoiThuHoiId: userId,
              lyDoThuHoi: lyDo,
            })
            .where('id', '=', id)
            .where('trangThai', '=', 'hieu_luc')
            .execute();
          if (Number(updatedCount) !== 1)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_CERT_REVOKED',
              'This certificate was taken back already.',
            );
        });
        noteAudit(c, 'eduChungNhan', id);
        return c.json({ data: { id, trangThai: 'da_thu_hoi' } });
      },
    );

    return new Hono().route('/', router);
  }),
];
