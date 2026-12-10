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

import { OFTEN_ABSENT_DAYS } from '../edu/cham-soc-queue.js';
import { asText } from '../edu/names.js';
import { readAllRows, type Row } from '../edu/read-all.js';
import { familyRisks } from '../edu/risk-list.js';
import { computeRisk, type RiskChild } from '../edu/risk-score.js';
import { ABSENT_STATUSES, addDays, todayVn } from '../edu/so-du.js';
import {
  eduError,
  needs,
  optionalPolicy,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The 360° file of a family and its risk score (D2-12): `POST /phuHuynh/hoSo360`. Needs `edu.chamSoc` `view` and
 * `edu.phuHuynh` `view`; a coach holds neither. The parent and each child are read through the caller's own policies, so a
 * branch manager gets the children of their branches only. The complaints are read through `edu.phanAnh` `view`; a caller
 * without it gets the score without that part and `thieu` says so, never a lower number passed off as the whole one.
 * Nothing is stored and no name, phone or word of a complaint is returned beyond the parent and the children the caller
 * already reads.
 */
const Input = z.object({ phuHuynhId: z.coerce.number().int().positive() });
/** The parents of one page of the list, or none to ask for the families that need attention. */
const ListInput = z.object({
  phuHuynhIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
});
/** The "needs attention" tab shows the worst first, no more than this. */
const ATTENTION_MAX = 200;

const READ_MAX = 5000;
const num = (value: unknown): number => Number(value);
const OPEN_COMPLAINT = ['moi', 'dang_xu_ly'];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/phuHuynh/hoSo360', '/phuHuynh/ruiRo'])
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );

    router.post(
      '/phuHuynh/ruiRo',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'The risk score of the families asked for, or of those that need attention',
        operationId: 'familyRisks',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.chamSoc', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const { phuHuynhIds } = c.req.valid('json');
        policyOf(c, 'eduTuongTac');
        const parent = await requiredPolicy(
          c,
          'edu.phuHuynh',
          'view',
          'eduPhuHuynh',
        );
        const [link, student, complaint] = await Promise.all([
          optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
          optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
          optionalPolicy(c, 'edu.phanAnh', 'view', 'eduPhanAnh'),
        ]);
        const all = await familyRisks(
          database,
          { parent, link, student, complaint },
          phuHuynhIds,
        );
        const rows = phuHuynhIds
          ? all
          : all
              .filter((family) => family.muc !== 'thap')
              .sort(
                (a, b) =>
                  b.diem - a.diem || a.hoTen.localeCompare(b.hoTen, 'vi'),
              );
        return c.json({
          data: {
            rows: phuHuynhIds ? rows : rows.slice(0, ATTENTION_MAX),
            tong: rows.length,
            thieu: [
              ...(link && student ? [] : ['con']),
              ...(complaint ? [] : ['phan_anh']),
            ],
          },
        });
      },
    );

    router.post(
      '/phuHuynh/hoSo360',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The 360° file of a family with its risk score and reasons',
        operationId: 'familyFile',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.chamSoc', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const { phuHuynhId } = c.req.valid('json');
        const now = new Date();
        const today = todayVn(now);
        const q = database.connection().query;
        // The calls are read only by who may read the care log.
        policyOf(c, 'eduTuongTac');
        const parentPolicy = await requiredPolicy(
          c,
          'edu.phuHuynh',
          'view',
          'eduPhuHuynh',
        );
        const parent = await database
          .repository('eduPhuHuynh')
          .withPolicy(parentPolicy)
          .findOne({ filter: { id: phuHuynhId } });
        if (!parent) {
          throw eduError(
            'NOT_FOUND',
            'EDU_PARENT_NOT_FOUND',
            'Parent not found.',
          );
        }
        const [linkPolicy, studentPolicy, complaintPolicy] = await Promise.all([
          optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
          optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
          optionalPolicy(c, 'edu.phanAnh', 'view', 'eduPhanAnh'),
        ]);
        const thieu: string[] = [];

        const links =
          linkPolicy && studentPolicy
            ? await readAllRows(
                database,
                'eduHocVienPhuHuynh',
                linkPolicy,
                { phuHuynhId },
                READ_MAX,
              )
            : [];
        if (!linkPolicy || !studentPolicy) thieu.push('con');
        const students: Row[] = [];
        for (const link of links) {
          const rows = studentPolicy
            ? await readAllRows(
                database,
                'eduHocVien',
                studentPolicy,
                { id: num(link.hocVienId) },
                1,
              )
            : [];
          students.push(...rows);
        }
        const studentIds = students.map((s) => num(s.id));

        const absences = new Map<number, number>();
        if (studentIds.length > 0) {
          const marks = await q
            .selectFrom('eduDiemDanh')
            .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
            .select('eduDiemDanh.hocVienId as hocVienId')
            .where('eduDiemDanh.hocVienId', 'in', studentIds)
            .where(
              'eduBuoiHoc.ngay',
              '>=',
              addDays(today, -(OFTEN_ABSENT_DAYS - 1)),
            )
            .where('eduBuoiHoc.ngay', '<=', today)
            .where('eduDiemDanh.trangThai', 'in', [...ABSENT_STATUSES])
            .execute();
          for (const row of marks) {
            const id = num(row.hocVienId);
            absences.set(id, (absences.get(id) ?? 0) + 1);
          }
        }

        // The latest call to the family: about the parent or about one of the children.
        const calls = await q
          .selectFrom('eduTuongTac')
          .select(['phuHuynhId', 'hocVienId', 'ngay'])
          .where('chieu', '=', 'di')
          .where((eb) =>
            studentIds.length > 0
              ? eb.or([
                  eb('phuHuynhId', '=', phuHuynhId),
                  eb('hocVienId', 'in', studentIds),
                ])
              : eb('phuHuynhId', '=', phuHuynhId),
          )
          .orderBy('ngay', 'desc')
          .limit(1)
          .execute();
        const lastCallDay = calls.length > 0 ? asText(calls[0].ngay) : null;

        let openComplaints = 0;
        if (complaintPolicy) {
          const seen = new Set<number>();
          const filters: unknown[] = [
            { phuHuynhId },
            ...studentIds.map((hocVienId) => ({ hocVienId })),
          ];
          for (const filter of filters) {
            const rows = await readAllRows(
              database,
              'eduPhanAnh',
              complaintPolicy,
              filter,
              READ_MAX,
            );
            for (const row of rows) {
              if (OPEN_COMPLAINT.includes(asText(row.trangThai)))
                seen.add(num(row.id));
            }
          }
          openComplaints = seen.size;
        } else {
          thieu.push('phan_anh');
        }

        const children: RiskChild[] = students.map((s) => ({
          trangThai: asText(s.trangThai),
          soBuoiConLai: num(s.soBuoiConLai ?? 0),
          vang: absences.get(num(s.id)) ?? 0,
        }));
        const risk = computeRisk(
          { children, lastCallDay, openComplaints },
          today,
        );
        return c.json({
          data: {
            phuHuynh: {
              id: num(parent.id),
              ma: asText(parent.ma),
              hoTen: asText(parent.hoTen),
            },
            ...risk,
            con: students.map((s, index) => ({
              id: num(s.id),
              ma: asText(s.ma),
              hoTen: asText(s.hoTen),
              trangThai: children[index].trangThai,
              soBuoiConLai: children[index].soBuoiConLai,
              vang: children[index].vang,
            })),
            ngayGoiGanNhat: lastCallDay,
            phanAnhMo: complaintPolicy ? openComplaints : null,
            thieu,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
