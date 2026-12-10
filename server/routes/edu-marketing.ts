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
import { databaseManagerToken, type RepositoryPolicy } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { CHIEN_DICH_TRANG_THAI, utmKey } from '../../shared/edu-marketing.js';
import { toCsv } from '../edu/csv.js';
import {
  computePerformance,
  type MarketingLead,
  type MarketingRow,
} from '../edu/marketing.js';
import { asText } from '../edu/names.js';
import { readAllRows, type Row } from '../edu/read-all.js';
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
 * Marketing campaigns and what they brought (D2-09 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 * The report is counts only: no name or phone of a family leaves it. The contacts counted are those of the branches the
 * caller sees; the cost of a campaign of the whole club is shown only to who sees every branch, because dividing it by
 * one branch's contacts would be wrong.
 */
const Id = z.coerce.number().int().positive();

const SaveInput = z.object({
  id: Id.optional(),
  ten: z.string().trim().min(1).max(191),
  utmCampaign: z.string().trim().min(1).max(100),
  kenh: z.string().trim().max(64).nullish(),
  coSoId: Id.nullish(),
  batDau: z.iso.date(),
  ketThuc: z.iso.date().nullish(),
  trangThai: z.enum(CHIEN_DICH_TRANG_THAI).default('dang_chay'),
  chiPhiUocTinh: z.number().int().min(0).max(2_000_000_000).nullish(),
  maPhieuChi: z.string().trim().max(24).nullish(),
});

const WindowInput = z.object({
  soNgay: z.union([z.literal(30), z.literal(90), z.literal(180)]).default(90),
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

const optional = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : asText(value);

const present = (row: Row) => ({
  id: Number(row.id),
  ten: asText(row.ten),
  utmCampaign: asText(row.utmCampaign),
  kenh: optional(row.kenh),
  coSoId: row.coSoId == null ? null : Number(row.coSoId),
  batDau: asText(row.batDau),
  ketThuc: optional(row.ketThuc),
  trangThai: asText(row.trangThai),
  chiPhiUocTinh:
    row.chiPhiUocTinh == null ? null : Number(row.chiPhiUocTinh),
  maPhieuChi: optional(row.maPhieuChi),
});

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/marketing/chienDich',
      '/marketing/luu',
      '/marketing/hieuQua',
      '/marketing/xuatCsv',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    const campaignsOf = async (policy: RepositoryPolicy) =>
      (await readAllRows(database, 'eduChienDich', policy, undefined, 500))
        .map(present)
        .sort((a, b) => b.batDau.localeCompare(a.batDau) || b.id - a.id);

    router.post(
      '/marketing/chienDich',
      declare('List the marketing campaigns', 'listCampaigns'),
      needs('edu.marketing', 'view'),
      async (c) =>
        c.json({
          data: {
            chienDich: await campaignsOf(policyOf(c, 'eduChienDich')),
          },
        }),
    );

    router.post(
      '/marketing/luu',
      declare('Create or change a campaign', 'saveCampaign'),
      describeAudit({
        resource: 'eduChienDich',
        action: 'saveCampaign',
        resolveTargets: auditedTargets,
      }),
      needs('edu.marketing', 'manage'),
      apiValidator('json', SaveInput),
      async (c) => {
        const { id, ...input } = c.req.valid('json');
        const policy = policyOf(c, 'eduChienDich');
        const userId = currentUserId(c);
        if (input.ketThuc && input.ketThuc < input.batDau) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DATE_RANGE',
            'The end is before the start.',
            'ketThuc',
          );
        }
        const key = utmKey(input.utmCampaign);
        const values = {
          ten: input.ten,
          utmCampaign: key,
          kenh: input.kenh || null,
          coSoId: input.coSoId ?? null,
          batDau: input.batDau,
          ketThuc: input.ketThuc ?? null,
          trangThai: input.trangThai,
          chiPhiUocTinh: input.chiPhiUocTinh ?? null,
          maPhieuChi: input.maPhieuChi || null,
        };
        const saved = await database.transaction(async (connection) => {
          const q = connection.query;
          if (id) {
            const seen = await connection
              .repository('eduChienDich')
              .withPolicy(policy)
              .findOne({ filter: { id } });
            if (!seen) {
              throw eduError(
                'NOT_FOUND',
                'EDU_CAMPAIGN_NOT_FOUND',
                'Campaign not found.',
              );
            }
          }
          const taken = await q
            .selectFrom('eduChienDich')
            .select('id')
            .where('utmCampaign', '=', key)
            .executeTakeFirst();
          if (taken && Number(taken.id) !== id) {
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_CAMPAIGN_UTM_TAKEN',
              'Another campaign already uses this utm_campaign.',
              'utmCampaign',
            );
          }
          let campaignId = id;
          if (campaignId) {
            await q
              .updateTable('eduChienDich')
              .set(values)
              .where('id', '=', campaignId)
              .execute();
          } else {
            await q
              .insertInto('eduChienDich')
              .values({ ...values, nguoiTaoId: userId, createdAt: new Date() })
              .execute();
            const made = await q
              .selectFrom('eduChienDich')
              .select('id')
              .where('utmCampaign', '=', key)
              .executeTakeFirstOrThrow();
            campaignId = Number(made.id);
          }
          // Contacts that arrived before the campaign was written down are claimed now.
          const unclaimed = await q
            .selectFrom('eduLienHe')
            .select(['id', 'utmCampaign'])
            .where('chienDichId', 'is', null)
            .where('utmCampaign', 'is not', null)
            .execute();
          const ids = unclaimed
            .filter((row) => utmKey(asText(row.utmCampaign)) === key)
            .map((row) => Number(row.id));
          for (let at = 0; at < ids.length; at += 400) {
            await q
              .updateTable('eduLienHe')
              .set({ chienDichId: campaignId })
              .where('id', 'in', ids.slice(at, at + 400))
              .execute();
          }
          return campaignId;
        });
        noteAudit(c, 'eduChienDich', saved);
        return c.json({ data: { id: saved } });
      },
    );

    /** The rows of the report for this caller. */
    const performance = async (
      c: Context<EduEnv>,
      soNgay: number,
    ): Promise<MarketingRow[]> => {
      const campaigns = await campaignsOf(policyOf(c, 'eduChienDich'));
      const branchPolicy = await optionalPolicy(
        c,
        'edu.coSo',
        'view',
        'eduCoSo',
      );
      const cashPolicy = await optionalPolicy(
        c,
        'edu.soQuy',
        'view',
        'eduSoQuy',
      );
      const query = database.connection().query;
      const branches = branchPolicy
        ? (await readAllRows(database, 'eduCoSo', branchPolicy)).map((row) =>
            Number(row.id),
          )
        : [];
      const everyBranch = await query
        .selectFrom('eduCoSo')
        .select('id')
        .execute();
      const seesAll = branches.length === everyBranch.length;

      const spent = new Map<string, number>();
      const vouchers = campaigns.flatMap((item) =>
        item.maPhieuChi ? [item.maPhieuChi] : [],
      );
      if (cashPolicy && vouchers.length > 0) {
        const repository = database
          .repository('eduSoQuy')
          .withPolicy(cashPolicy) as unknown as {
          findOne(arg: unknown): Promise<Row | null | undefined>;
        };
        for (const code of new Set(vouchers)) {
          const entry = await repository.findOne({
            filter: { soChungTu: code },
          });
          if (
            entry &&
            asText(entry.loai) === 'chi' &&
            asText(entry.trangThai) === 'da_ghi'
          )
            spent.set(code, Number(entry.soTien));
        }
      }

      const leads: MarketingLead[] = [];
      if (branches.length > 0) {
        const rows = await query
          .selectFrom('eduLienHe')
          .select(['id', 'chienDichId', 'ngayTao', 'trangThai'])
          .where('coSoId', 'in', branches)
          .execute();
        const trials = await query
          .selectFrom('eduHocThu')
          .select('lienHeId')
          .where('trangThai', '!=', 'huy')
          .where('coSoId', 'in', branches)
          .execute();
        const tried = new Set(trials.map((row) => Number(row.lienHeId)));
        for (const row of rows) {
          leads.push({
            chienDichId:
              row.chienDichId == null ? null : Number(row.chienDichId),
            ngayTao: asText(row.ngayTao),
            hocThu: tried.has(Number(row.id)),
            dangKy: asText(row.trangThai) === 'da_chot',
          });
        }
      }

      return computePerformance(
        campaigns.map((item) => ({
          id: item.id,
          ten: item.ten,
          chiPhi:
            item.coSoId === null && !seesAll
              ? null
              : ((item.maPhieuChi
                  ? spent.get(item.maPhieuChi)
                  : undefined) ?? item.chiPhiUocTinh),
        })),
        leads,
        addDays(todayVn(), 1 - soNgay),
      );
    };

    router.post(
      '/marketing/hieuQua',
      declare('What each campaign brought', 'campaignPerformance'),
      needs('edu.marketing', 'view'),
      apiValidator('json', WindowInput),
      async (c) => {
        const { soNgay } = c.req.valid('json');
        return c.json({
          data: { soNgay, dong: await performance(c, soNgay) },
        });
      },
    );

    router.post(
      '/marketing/xuatCsv',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Export the campaign performance as CSV',
        operationId: 'exportCampaignPerformance',
        responses: {
          '200': { description: 'A CSV file' },
          ...apiErrorResponses,
        },
      }),
      needs('edu.marketing', 'view'),
      apiValidator('json', WindowInput),
      async (c) => {
        const { soNgay } = c.req.valid('json');
        const userId = currentUserId(c);
        const rows = await performance(c, soNgay);
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: 'marketing_csv',
            boLoc: { soNgay },
            soDong: rows.length,
            createdAt: new Date(),
          })
          .execute();
        return new Response(
          toCsv(
            [
              'chien_dich',
              'lead',
              'hoc_thu',
              'dang_ky',
              'chi_phi_uoc_tinh',
              'chi_phi_moi_lead',
              'chi_phi_moi_hoc_thu',
              'chi_phi_moi_dang_ky',
            ],
            rows.map((row) => [
              row.ten,
              row.lead,
              row.hocThu,
              row.dangKy,
              row.chiPhi,
              row.chiPhiMoiLead,
              row.chiPhiMoiHocThu,
              row.chiPhiMoiDangKy,
            ]),
          ),
          {
            headers: {
              'content-type': 'text/csv; charset=utf-8',
              'content-disposition': `attachment; filename="marketing-${soNgay}-ngay.csv"`,
              'cache-control': 'no-store',
            },
          },
        );
      },
    );

    return new Hono().route('/', router);
  }),
];
