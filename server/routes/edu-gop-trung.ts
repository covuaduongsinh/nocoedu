import { describeAudit } from '@nocobase/audit';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import {
  databaseManagerToken,
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
  type RepositoryPolicy,
} from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  chainMembers,
  duplicateGroups,
  MERGE_LOCK,
  mergeFingerprint,
  mergeKey,
  mergeOn,
  notDuplicateKey,
  PARENT_REFERENCES,
  planLinks,
  type LinkRow,
  type MergeState,
  type ParentRow,
  type ReferenceTable,
} from '../edu/gop-trung.js';
import { revokeAccess, withPortalLock } from '../edu/cong-phu-huynh.js';
import { anyOf } from '../edu/filters.js';
import { asText } from '../edu/names.js';
import { chunksOf, readAllRows, type Row } from '../edu/read-all.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Merging duplicate parents (D2-05 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`), the
 * administrator's alone (decision 12; composite `edu.gopTrung`). The list proposes parents that share a phone or Zalo
 * number; a preview says what a merge would move and returns a fingerprint; the merge runs under `MERGE_LOCK` in one
 * transaction, refuses a fingerprint that no longer matches (409 `EDU_MERGE_STALE`) and a parent merged already (409
 * `EDU_ALREADY_MERGED`). The merged parent is kept as a tombstone (`gopVaoId`); its consents stay as they are.
 * Merging and "not duplicate" are off until `EDU_PARENT_MERGE` is set (`mergeOn`), after the last Lark import.
 */
const Id = z.coerce.number().int().positive();
const Pair = z
  .object({ giuId: Id, boId: Id })
  .refine((pair) => pair.giuId !== pair.boId, {
    message: 'Two different parents are needed.',
    path: ['boId'],
  });

/** At most this many parents are read to look for duplicates; the club has a few thousand. */
const MAX_PARENTS = 20_000;
/** Groups returned by one list. */
const MAX_GROUPS = 100;
/** Decisions shown as the recent history. */
const HISTORY = 20;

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

const toParent = (row: Row): ParentRow => ({
  id: Number(row.id),
  ma: asText(row.ma),
  hoTen: asText(row.hoTen),
  soDienThoai: asText(row.soDienThoai),
  zalo: row.zalo == null || row.zalo === '' ? null : asText(row.zalo),
  gopVaoId: row.gopVaoId == null ? null : Number(row.gopVaoId),
});

/** Merging stays off until the deployment turns it on, after the last Lark import (`mergeOn`). */
const refuseWhenOff = (): void => {
  if (!mergeOn()) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_MERGE_DISABLED',
      'Merging parents is turned off (EDU_PARENT_MERGE) until the last Lark import.',
    );
  }
};

const idempotencyKey = (header: string | undefined): string => {
  if (!header)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_IDEMPOTENCY_KEY_REQUIRED',
      'An Idempotency-Key is required.',
    );
  return header;
};

const idAndCode = (parent: ParentRow) => ({ id: parent.id, ma: parent.ma });

const isTrue = (value: unknown): boolean =>
  value === true || value === 1 || value === 'true';

/** Raw reads and writes of one connection (the database manager's or a transaction's). */
type Db = Pick<ReturnType<DatabaseManager['connection']>, 'query'>;

/** Both parents and every row that names them, read in a handful of queries. */
async function readState(
  db: Db,
  giuId: number,
  boId: number,
): Promise<{ state: MergeState; links: Record<'giu' | 'bo', LinkRow[]> }> {
  const parents = await db.query
    .selectFrom('eduPhuHuynh')
    .select(['id', 'ma', 'hoTen', 'soDienThoai', 'zalo', 'gopVaoId'])
    .where('id', 'in', [giuId, boId])
    .execute();
  const byId = new Map(
    (parents as Row[]).map((row) => [Number(row.id), toParent(row)]),
  );
  const giu = byId.get(giuId);
  const bo = byId.get(boId);
  if (!giu || !bo) {
    throw eduError('NOT_FOUND', 'EDU_PARENT_NOT_FOUND', 'Parent not found.');
  }
  const rows = {} as Record<ReferenceTable, { giu: string[]; bo: string[] }>;
  const links: Record<'giu' | 'bo', LinkRow[]> = { giu: [], bo: [] };
  for (const { table, column } of PARENT_REFERENCES) {
    const isLink = table === 'eduHocVienPhuHuynh';
    const found = await db.query
      .selectFrom(table)
      .select(
        isLink ? ['id', column, 'hocVienId', 'lienHeChinh'] : ['id', column],
      )
      .where(column, 'in', [giuId, boId])
      .execute();
    // One table may name a parent in two columns: both add to the same lists.
    rows[table] ??= { giu: [], bo: [] };
    for (const row of found) {
      const side = Number(row[column]) === giuId ? 'giu' : 'bo';
      const main = isTrue(row.lienHeChinh);
      rows[table][side].push(
        isLink
          ? `${Number(row.id)}:${Number(row.hocVienId)}:${main ? 1 : 0}`
          : String(Number(row.id)),
      );
      if (isLink)
        links[side].push({
          id: Number(row.id),
          hocVienId: Number(row.hocVienId),
          lienHeChinh: main,
        });
    }
  }
  return { state: { giu, bo, rows }, links };
}

/** What a merge of this state would do, as counts (the preview and the answer of the merge). */
function summary(
  state: MergeState,
  links: Record<'giu' | 'bo', LinkRow[]>,
): Record<string, number> {
  const plan = planLinks(links.giu, links.bo);
  return {
    lienKetChuyen: plan.move.length,
    lienKetBoTrung: plan.drop.length,
    dongYGiuNguyen: state.rows.eduDongY.bo.length,
    tuongTac: state.rows.eduTuongTac.bo.length,
    phanAnh: state.rows.eduPhanAnh.bo.length,
    lienHe: state.rows.eduLienHe.bo.length,
  };
}

const publicParent = (parent: ParentRow, soCon: number) => ({
  id: parent.id,
  ma: parent.ma,
  hoTen: parent.hoTen,
  soDienThoai: parent.soDienThoai,
  zalo: parent.zalo,
  soCon,
});

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/gopTrung/danhSach',
      '/gopTrung/xemTruoc',
      '/gopTrung/gop',
      '/gopTrung/khongTrung',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    const locked = async <T>(run: () => Promise<T>): Promise<T> =>
      (
        await (await concurrency.getManager()).createSynchronous(MERGE_LOCK)
      ).run(run);

    /** Both parents must be ones the caller's `parents` scope lets through; otherwise "not found" (no probing). */
    const checkVisible = async (
      c: Context<EduEnv>,
      ids: readonly number[],
    ): Promise<void> => {
      const policy: RepositoryPolicy = policyOf(c, 'eduPhuHuynh');
      const seen = await readAllRows(
        database,
        'eduPhuHuynh',
        policy,
        anyOf('id', ids),
        ids.length,
      );
      if (seen.length !== new Set(ids).size) {
        throw eduError(
          'NOT_FOUND',
          'EDU_PARENT_NOT_FOUND',
          'Parent not found.',
        );
      }
    };

    const refuseMerged = (state: MergeState): void => {
      if (state.bo.gopVaoId !== null) {
        throw eduError(
          'ALREADY_EXISTS',
          'EDU_ALREADY_MERGED',
          'This parent was merged already.',
          'boId',
        );
      }
      if (state.giu.gopVaoId !== null) {
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_MERGE_TARGET_MERGED',
          'The parent to keep was merged into another one: keep that one instead.',
          'giuId',
        );
      }
    };

    router.post(
      '/gopTrung/danhSach',
      declare(
        'List the parents that look like duplicates',
        'listDuplicateParents',
      ),
      needs('edu.gopTrung', 'view'),
      async (c) => {
        const parents = (
          await readAllRows(
            database,
            'eduPhuHuynh',
            policyOf(c, 'eduPhuHuynh'),
            undefined,
            MAX_PARENTS,
          )
        ).map(toParent);
        const ledger = await readAllRows(
          database,
          'eduGopTrung',
          policyOf(c, 'eduGopTrung'),
          undefined,
          MAX_PARENTS,
        );
        const notDuplicate = new Set(
          ledger
            .filter((row) => row.loai === 'khong_trung')
            .map((row) => asText(row.khoa)),
        );
        const groups = duplicateGroups(parents, notDuplicate);
        const shown = groups.slice(0, MAX_GROUPS);
        const ids = shown.flat();
        const children = new Map<number, number>();
        const query = database.connection().query;
        for (const part of chunksOf(ids, 200)) {
          for (const row of await query
            .selectFrom('eduHocVienPhuHuynh')
            .select('phuHuynhId')
            .where('phuHuynhId', 'in', part)
            .execute()) {
            const id = Number(row.phuHuynhId);
            children.set(id, (children.get(id) ?? 0) + 1);
          }
        }
        const byId = new Map(parents.map((p) => [p.id, p]));
        const codeOf = (id: unknown) => byId.get(Number(id))?.ma ?? null;
        return c.json({
          data: {
            batGop: mergeOn(),
            tongNhom: groups.length,
            nhom: shown.map((group) => ({
              phuHuynh: group.map((id) =>
                publicParent(byId.get(id) as ParentRow, children.get(id) ?? 0),
              ),
            })),
            lichSu: [...ledger]
              .sort((a, b) => Number(b.id) - Number(a.id))
              .slice(0, HISTORY)
              .map((row) => ({
                id: Number(row.id),
                loai: asText(row.loai),
                giu: {
                  id: Number(row.phuHuynhGiuId),
                  ma: codeOf(row.phuHuynhGiuId),
                },
                bo: {
                  id: Number(row.phuHuynhBoId),
                  ma: codeOf(row.phuHuynhBoId),
                },
                createdAt: row.createdAt,
              })),
          },
        });
      },
    );

    router.post(
      '/gopTrung/xemTruoc',
      declare('Preview the merge of two parents', 'previewParentMerge'),
      needs('edu.gopTrung', 'view'),
      apiValidator('json', Pair),
      async (c) => {
        const { giuId, boId } = c.req.valid('json');
        await checkVisible(c, [giuId, boId]);
        const { state, links } = await readState(
          database.connection(),
          giuId,
          boId,
        );
        refuseMerged(state);
        // Consents of parents merged earlier into the one merged now stay with them too: counted through the chain.
        const merged = await database
          .connection()
          .query.selectFrom('eduPhuHuynh')
          .select(['id', 'gopVaoId'])
          .where('gopVaoId', 'is not', null)
          .execute();
        const chain = chainMembers(
          boId,
          merged.map((row) => ({
            id: Number(row.id),
            gopVaoId: Number(row.gopVaoId),
          })),
        );
        const consents = await database
          .connection()
          .query.selectFrom('eduDongY')
          .select('id')
          .where('phuHuynhId', 'in', chain)
          .execute();
        return c.json({
          data: {
            giu: publicParent(state.giu, links.giu.length),
            bo: publicParent(state.bo, links.bo.length),
            thayDoi: {
              ...summary(state, links),
              dongYTheoChuoi: consents.length,
            },
            phienBan: mergeFingerprint(state),
          },
        });
      },
    );

    router.post(
      '/gopTrung/gop',
      declare('Merge a duplicate parent into the one kept', 'mergeParents'),
      describeAudit({
        resource: 'eduPhuHuynh',
        action: 'mergeParents',
        resolveTargets: auditedTargets,
      }),
      needs('edu.gopTrung', 'merge'),
      apiValidator(
        'json',
        Pair.and(
          z.object({
            phienBan: z.string().trim().min(1).max(64),
            // The second confirmation: the code of the parent that goes, typed by the administrator.
            xacNhanMa: z.string().trim().min(1).max(32),
          }),
        ),
      ),
      async (c) => {
        refuseWhenOff();
        const input = c.req.valid('json');
        const { giuId, boId, phienBan, xacNhanMa } = input;
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const userId = currentUserId(c);
        await checkVisible(c, [giuId, boId]);
        const merge = async (connection: DatabaseConnection) => {
          const { state, links } = await readState(connection, giuId, boId);
          refuseMerged(state);
          if (xacNhanMa.toUpperCase() !== state.bo.ma.toUpperCase()) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_MERGE_CONFIRM',
              'Type the code of the parent that is merged to confirm.',
              'xacNhanMa',
            );
          }
          if (mergeFingerprint(state) !== phienBan) {
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_MERGE_STALE',
              'The parents changed after the preview. Preview again.',
              'phienBan',
            );
          }
          const q = connection.query;
          const plan = planLinks(links.giu, links.bo);
          const droppedLinks = plan.drop.length
            ? await q
                .selectFrom('eduHocVienPhuHuynh')
                .select(['id', 'hocVienId', 'quanHe', 'lienHeChinh'])
                .where('id', 'in', plan.drop)
                .execute()
            : [];
          if (plan.drop.length)
            await q
              .deleteFrom('eduHocVienPhuHuynh')
              .where('id', 'in', plan.drop)
              .execute();
          if (plan.makeMain.length)
            await q
              .updateTable('eduHocVienPhuHuynh')
              .set({ lienHeChinh: true })
              .where('id', 'in', plan.makeMain)
              .execute();
          if (plan.move.length)
            await q
              .updateTable('eduHocVienPhuHuynh')
              .set({ phuHuynhId: giuId })
              .where('id', 'in', plan.move)
              .execute();
          for (const { table, column, strategy } of PARENT_REFERENCES) {
            if (strategy !== 'chuyen') continue;
            await q
              .updateTable(table)
              .set({ [column]: giuId })
              .where(column, '=', boId)
              .execute();
          }
          // Both parents' portal links and sessions end with the merge: the merged one signs in nowhere any more, and
          // an open session of the one kept would now see the other's children, which a wrong merge must not allow.
          // Staff make a new link once the merge is checked.
          await revokeAccess(q, [giuId, boId]);
          // Nothing may still name the parent that goes, except its consents (evidence) and its revoked portal links:
          // a row written between the read above and these updates would otherwise stay on the tombstone.
          for (const { table, column, strategy } of PARENT_REFERENCES) {
            if (strategy === 'giu_nguyen' || strategy === 'thu_hoi') continue;
            const left = await q
              .selectFrom(table)
              .select('id')
              .where(column, '=', boId)
              .executeTakeFirst();
            if (left) {
              throw eduError(
                'ALREADY_EXISTS',
                'EDU_MERGE_STALE',
                'The parents changed after the preview. Preview again.',
                'phienBan',
              );
            }
          }
          const now = new Date();
          const marked = await q
            .updateTable('eduPhuHuynh')
            .set({ gopVaoId: giuId, gopLuc: now })
            .where('id', '=', boId)
            .where('gopVaoId', 'is', null)
            .execute();
          if (marked.updatedCount !== 1) {
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_ALREADY_MERGED',
              'This parent was merged already.',
              'boId',
            );
          }
          // Last: which rows moved, with the links removed in full so the merge can be read back. Ids and codes only:
          // the name and phone stay on the tombstone, never copied here.
          await q
            .insertInto('eduGopTrung')
            .values({
              loai: 'gop',
              phuHuynhGiuId: giuId,
              phuHuynhBoId: boId,
              khoa: mergeKey(boId),
              anhChup: JSON.stringify({
                giu: idAndCode(state.giu),
                bo: idAndCode(state.bo),
                lienKet: {
                  chuyen: plan.move,
                  lamChinh: plan.makeMain,
                  boTrung: droppedLinks.map((row) => ({
                    id: Number(row.id),
                    hocVienId: Number(row.hocVienId),
                    quanHe: asText(row.quanHe),
                    lienHeChinh: isTrue(row.lienHeChinh),
                  })),
                },
                dongY: state.rows.eduDongY.bo,
                tuongTac: state.rows.eduTuongTac.bo,
                phanAnh: state.rows.eduPhanAnh.bo,
                giaHan: state.rows.eduYeuCauGiaHan.bo,
                lienHe: state.rows.eduLienHe.bo,
              }),
              nguoiThucHienId: userId,
              createdAt: now,
            })
            .execute();
          return { giuId, boId, ...summary(state, links) };
        };
        let result: Awaited<ReturnType<typeof merge>>;
        let replayed: boolean;
        try {
          // The portal lock too: a link made while the merge runs would be written after it ended the old ones.
          ({ data: result, replayed } = await locked(() =>
            withPortalLock(concurrency, () =>
              executeIdempotentMutation({
                connection: database.connection(),
                key,
                principal: userId,
                operation: 'gopTrung/gop',
                input,
                authorize: async () => {
                  await requiredPolicy(
                    c,
                    'edu.gopTrung',
                    'merge',
                    'eduGopTrung',
                  );
                },
                // The answer of a merge is counts and the two ids, both already checked visible above.
                authorizeReplay: () => undefined,
                execute: merge,
              }),
            ),
          ));
        } catch (error) {
          // The ledger row (`gop:<id>`) is unique: a second merge of the same parent rolled back entirely.
          if (!isUniqueConstraintViolation(error)) throw error;
          throw eduError(
            'ALREADY_EXISTS',
            'EDU_ALREADY_MERGED',
            'This parent was merged already.',
            'boId',
          );
        }
        noteAudit(c, 'eduPhuHuynh', boId);
        c.header('Idempotency-Replayed', String(replayed));
        return c.json({ data: result });
      },
    );

    router.post(
      '/gopTrung/khongTrung',
      declare(
        'Mark two parents as different families',
        'markParentsNotDuplicate',
      ),
      describeAudit({
        resource: 'eduGopTrung',
        action: 'markParentsNotDuplicate',
        resolveTargets: auditedTargets,
      }),
      needs('edu.gopTrung', 'merge'),
      apiValidator('json', Pair),
      async (c) => {
        refuseWhenOff();
        const { giuId, boId } = c.req.valid('json');
        const userId = currentUserId(c);
        await checkVisible(c, [giuId, boId]);
        const khoa = notDuplicateKey(giuId, boId);
        const id = await locked(() =>
          database.transaction(async (connection) => {
            const q = connection.query;
            const known = await q
              .selectFrom('eduGopTrung')
              .select('id')
              .where('khoa', '=', khoa)
              .executeTakeFirst();
            // The same answer twice changes nothing.
            if (known) return Number(known.id);
            const { state } = await readState(connection, giuId, boId);
            refuseMerged(state);
            await q
              .insertInto('eduGopTrung')
              .values({
                loai: 'khong_trung',
                phuHuynhGiuId: Math.min(giuId, boId),
                phuHuynhBoId: Math.max(giuId, boId),
                khoa,
                anhChup: JSON.stringify({
                  giu: idAndCode(state.giu),
                  bo: idAndCode(state.bo),
                }),
                nguoiThucHienId: userId,
                createdAt: new Date(),
              })
              .execute();
            const row = await q
              .selectFrom('eduGopTrung')
              .select('id')
              .where('khoa', '=', khoa)
              .executeTakeFirstOrThrow();
            return Number(row.id);
          }),
        );
        noteAudit(c, 'eduGopTrung', id);
        return c.json({ data: { id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
