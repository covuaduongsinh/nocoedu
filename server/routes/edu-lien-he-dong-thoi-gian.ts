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
  TIMELINE_KINDS,
  mergeTimeline,
  momentOf,
  type TimelineEvent,
} from '../edu/dong-thoi-gian.js';
import { chunksOf } from '../edu/read-all.js';
import { asText } from '../edu/names.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/** Most rows read from each source for one contact: a contact has a handful, so this only stops a runaway table. */
const SOURCE_LIMIT = 500;

const Input = z.object({
  lienHeId: z.coerce.number().int().positive(),
  loai: z.enum(TIMELINE_KINDS).optional(),
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(50).default(20),
});

const textOrNull = (value: unknown): string | null =>
  value == null || value === '' ? null : asText(value);
const rowsOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? (value as Record<string, unknown>[]) : [];

/**
 * `POST /lienHe/dongThoiGian`: everything that happened to one admissions contact on one screen. It is read-only and
 * adds no permission: the contact comes through the admissions policy of the caller (`edu.tuyenSinh` `view`, out of
 * scope is 404) and each source is read only when the caller holds the action that owns it: the care log
 * (`edu.chamSoc` `view`), the trial lessons (`edu.hocThu` `view`), the tasks (their own, or `edu.viec` `view` over their
 * branch). The history of the status has no policy of its own: it is read by the id of a contact the caller already
 * sees. Answers carry codes and the free text the caller could already read in its own place, never a phone number.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    router.use(
      '/lienHe/dongThoiGian',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 1024 }),
    );

    async function staffNames(
      ids: readonly string[],
    ): Promise<Map<string, string>> {
      const names = new Map<string, string>();
      for (const part of chunksOf([...new Set(ids)], 200)) {
        const users = await query()
          .selectFrom('user')
          .select(['id', 'name'])
          .where('id', 'in', part)
          .execute();
        for (const user of users) names.set(asText(user.id), asText(user.name));
      }
      return names;
    }

    router.post(
      '/lienHe/dongThoiGian',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The timeline of an admissions contact',
        operationId: 'contactTimeline',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.tuyenSinh', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const contact = await database
          .repository('eduLienHe')
          .withPolicy(policyOf(c, 'eduLienHe'))
          .findOne({ filter: { id: input.lienHeId } });
        if (!contact) {
          throw eduError(
            'NOT_FOUND',
            'EDU_CONTACT_NOT_FOUND',
            'Contact not found.',
          );
        }

        const [carePolicy, trialPolicy, taskPolicy] = await Promise.all([
          optionalPolicy(c, 'edu.chamSoc', 'view', 'eduTuongTac'),
          optionalPolicy(c, 'edu.hocThu', 'view', 'eduHocThu'),
          optionalPolicy(c, 'edu.viec', 'view', 'eduViec'),
        ]);

        const care = carePolicy
          ? rowsOf(
              await database
                .repository('eduTuongTac')
                .withPolicy(carePolicy)
                .findMany({
                  filter: { lienHeId: input.lienHeId },
                  limit: SOURCE_LIMIT,
                }),
            )
          : [];
        const trials = trialPolicy
          ? await query()
              .selectFrom('eduHocThu')
              .select(['id', 'ngay', 'gio', 'trangThai', 'ketQua', 'createdAt'])
              .where('lienHeId', '=', input.lienHeId)
              .limit(SOURCE_LIMIT)
              .execute()
          : [];
        // A task shows to its author, its assignee, and whoever holds `view` of the tasks over its branch.
        const ownTasks = await query()
          .selectFrom('eduViec')
          .select([
            'id',
            'noiDung',
            'trangThai',
            'hanXuLy',
            'ngayTao',
            'createdAt',
          ])
          .where('lienHeId', '=', input.lienHeId)
          .where((eb) =>
            eb.or([
              eb('nguoiTaoId', '=', userId),
              eb('nguoiDuocGiaoId', '=', userId),
            ]),
          )
          .limit(SOURCE_LIMIT)
          .execute();
        const scopedTasks = taskPolicy
          ? rowsOf(
              await database
                .repository('eduViec')
                .withPolicy(taskPolicy)
                .findMany({
                  filter: { lienHeId: input.lienHeId },
                  limit: SOURCE_LIMIT,
                }),
            )
          : [];
        const tasks = new Map<number, Record<string, unknown>>();
        for (const row of [...ownTasks, ...scopedTasks])
          tasks.set(Number(row.id), row);
        const history = await query()
          .selectFrom('eduLienHeLichSu')
          .select([
            'id',
            'tuTrangThai',
            'denTrangThai',
            'lyDoKhongChot',
            'nguon',
            'nguoiThucHienId',
            'ngay',
            'createdAt',
          ])
          .where('lienHeId', '=', input.lienHeId)
          .limit(SOURCE_LIMIT)
          .execute();

        const names = await staffNames(
          [
            ...care.map((row) => textOrNull(row.nguoiGhiId)),
            ...history.map((row) => textOrNull(row.nguoiThucHienId)),
          ].filter((id): id is string => id != null),
        );
        const nameOf = (id: unknown): string | null => {
          const key = textOrNull(id);
          return key == null ? null : (names.get(key) ?? '');
        };

        const sources: TimelineEvent[][] = [
          [
            {
              khoa: `tao:${input.lienHeId}`,
              loai: 'tao',
              ngay: asText(contact.ngayTao),
              gio: null,
              thuTu: 0,
              chiTiet: { nguon: textOrNull(contact.nguon) },
            },
          ],
          care.map((row) => ({
            khoa: `cham_soc:${Number(row.id)}`,
            loai: 'cham_soc' as const,
            ngay: asText(row.ngay),
            gio: textOrNull(row.gio),
            thuTu: momentOf(row.createdAt),
            chiTiet: {
              kenh: asText(row.kenh),
              chieu: asText(row.chieu),
              ketQua: asText(row.ketQua),
              loaiTuongTac: asText(row.loai),
              noiDung: textOrNull(row.noiDung),
              henLai: textOrNull(row.henLai),
              nguoi: nameOf(row.nguoiGhiId),
            },
          })),
          trials.map((row) => ({
            khoa: `hoc_thu:${Number(row.id)}`,
            loai: 'hoc_thu' as const,
            ngay: asText(row.ngay),
            gio: textOrNull(row.gio),
            thuTu: momentOf(row.createdAt),
            chiTiet: {
              trangThai: asText(row.trangThai),
              ketQua: textOrNull(row.ketQua),
            },
          })),
          [...tasks.values()].map((row) => ({
            khoa: `viec:${Number(row.id)}`,
            loai: 'viec' as const,
            ngay: asText(row.ngayTao),
            gio: null,
            thuTu: momentOf(row.createdAt),
            chiTiet: {
              noiDung: asText(row.noiDung),
              trangThai: asText(row.trangThai),
              hanXuLy: textOrNull(row.hanXuLy),
            },
          })),
          history.map((row) => ({
            khoa: `trang_thai:${Number(row.id)}`,
            loai: 'trang_thai' as const,
            ngay: asText(row.ngay),
            gio: null,
            thuTu: momentOf(row.createdAt),
            chiTiet: {
              tu: textOrNull(row.tuTrangThai),
              den: asText(row.denTrangThai),
              lyDo: textOrNull(row.lyDoKhongChot),
              nguon: asText(row.nguon),
              nguoi: nameOf(row.nguoiThucHienId),
            },
          })),
        ];
        const { events, counts } = mergeTimeline(sources, input.loai);
        return c.json({
          data: {
            tong: events.length,
            dem: counts,
            rows: events.slice(
              (input.trang - 1) * input.limit,
              input.trang * input.limit,
            ),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
