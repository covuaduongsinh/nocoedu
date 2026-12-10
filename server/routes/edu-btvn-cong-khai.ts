import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  TOKEN_PATTERN,
  btvnOn,
  hashToken,
  judgeStudentMove,
  linkState,
  publicExercise,
  readFrozen,
  readTries,
  remainingSolution,
  type FrozenExercise,
  type Work,
  type WorkState,
} from '../edu/btvn.js';
import { createRateLimiter, envInt } from '../edu/gioi-han.js';
import { asText } from '../edu/names.js';
import type { Row } from '../edu/read-all.js';
import { asBoolean } from '../edu/so-du.js';
import { UNKNOWN_CLIENT } from '../edu/tiep-nhan.js';
import { closedWhenOff } from './edu-btvn.js';

/**
 * Homework by link, the student's side (D3-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). No
 * session: a child opens `/bt#<token>` and the page sends the token in the body of these requests (never in an address,
 * so no access log or proxy holds it).
 *
 * - **Off by default**: until `EDU_BTVN_PUBLIC_PAGE` is on, nothing is registered; switched off while running, every
 *   path answers the router's own 404, the same as a path that does not exist.
 * - The token is the boundary: 256 random bits, looked up by its SHA-256. A wrong, expired or revoked link and a closed
 *   homework answer the same 404 `EDU_BTVN_LINK_UNAVAILABLE`.
 * - Nothing about the child leaves the server: no name, class or branch. The solution never does either, except the
 *   rest of one exercise when the homework allows it and the student asks after a wrong try.
 * - Moves are judged here, at the step the server recorded; every move tried is kept; two moves sent at once record one.
 * - Limits per client address, per link and for wrong links; the address is only counted in memory, never stored, and
 *   these requests are left out of the audit log.
 */
const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(envInt('EDU_BTVN_RATE_IP', 600), WINDOW_MS);
const perLink = createRateLimiter(envInt('EDU_BTVN_RATE_LINK', 300), WINDOW_MS);
const misses = createRateLimiter(envInt('EDU_BTVN_RATE_MISS', 20), WINDOW_MS);

/** Forgets every count (tests). */
export function resetHomeworkLimits(): void {
  perClient.reset();
  perLink.reset();
  misses.reset();
}

const Token = z.string().regex(TOKEN_PATTERN);
const OpenInput = z.strictObject({ token: Token });
const MoveInput = z.strictObject({
  token: Token,
  bai: z.number().int().min(0).max(200),
  buoc: z.number().int().min(0).max(40),
  nuoc: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/u),
});
const RevealInput = z.strictObject({
  token: Token,
  bai: z.number().int().min(0).max(200),
});

const PATHS = [
  '/btvnCongKhai/mo',
  '/btvnCongKhai/nuoc',
  '/btvnCongKhai/xemLoiGiai',
];

const unavailable = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'EDU_BTVN_LINK_UNAVAILABLE',
    domain: 'edu',
    message: 'This link does not exist or is no longer available.',
  });
const tooMany = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'EDU_BTVN_RATE_LIMITED',
    domain: 'edu',
    message: 'Too many requests; try again later.',
  });
const refused = (
  status: 'FAILED_PRECONDITION' | 'ABORTED' | 'PERMISSION_DENIED',
  reason: string,
  message: string,
  metadata?: Record<string, unknown>,
) =>
  new ApiError({
    status,
    reason,
    domain: 'edu',
    message,
    ...(metadata ? { metadata } : {}),
  });

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    description:
      'Public (no session), and only when EDU_BTVN_PUBLIC_PAGE is on. The link token travels in the body.',
    security: [],
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

const num = (value: unknown): number => Number(value);

function workOf(row: Row): Work & { id: number } {
  return {
    id: num(row.id),
    trangThai: asText(row.trangThai) as WorkState,
    buoc: num(row.buoc),
    soLanSai: num(row.soLanSai),
    soLanThu: num(row.soLanThu),
    fen: asText(row.fen),
    nuocThu: readTries(row.nuocThu),
  };
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    // Off at start: nothing is registered, so the paths do not exist (nor appear in the API document).
    if (!btvnOn()) return new Hono();
    const auth = app.container.resolve(authenticationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono();
    const callerAddress = (c: Parameters<typeof getClientAddress>[0]): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;

    for (const path of PATHS) {
      router.use(
        path,
        closedWhenOff,
        async (c, next) => {
          // A homework page and its progress are never cached, indexed or sent on as a referrer.
          await next();
          c.header('cache-control', 'no-store');
          c.header('x-robots-tag', 'noindex');
          c.header('referrer-policy', 'no-referrer');
        },
        bodyLimit({ maxSize: 1024 }),
      );
    }

    /** The live link of a token with its homework, or the one 404 for every reason it is not usable. */
    async function open(
      c: Parameters<typeof getClientAddress>[0],
      token: string,
    ) {
      const address = callerAddress(c);
      if (!perClient.hit(address)) throw tooMany();
      const tokenHash = hashToken(token);
      const query = database.connection().query;
      const link = await query
        .selectFrom('eduBtvnLink')
        .selectAll()
        .where('tokenHash', '=', tokenHash)
        .executeTakeFirst();
      const homework = link
        ? await query
            .selectFrom('eduBtvn')
            .selectAll()
            .where('id', '=', num(link.btvnId))
            .executeTakeFirst()
        : undefined;
      if (
        !link ||
        !homework ||
        linkState(link) !== 'hoat_dong' ||
        asText(homework.trangThai) !== 'mo'
      ) {
        // A guess costs: wrong links are counted apart, and far fewer are allowed.
        if (!misses.hit(address)) throw tooMany();
        throw unavailable();
      }
      if (!perLink.hit(tokenHash)) throw tooMany();
      return {
        btvnId: num(link.btvnId),
        hocVienId: num(link.hocVienId),
        homework,
        exercises: readFrozen(homework.baiTap),
      };
    }

    async function worksOf(btvnId: number, hocVienId: number) {
      return (
        await database
          .connection()
          .query.selectFrom('eduBtvnLuotLam')
          .selectAll()
          .where('btvnId', '=', btvnId)
          .where('hocVienId', '=', hocVienId)
          .execute()
      ).map((row) => ({ baiSo: num(row.baiSo), ...workOf(row) }));
    }

    function exerciseAt(
      exercises: readonly FrozenExercise[],
      index: number,
    ): FrozenExercise {
      const exercise = exercises[index];
      if (!exercise)
        throw refused(
          'FAILED_PRECONDITION',
          'EDU_BTVN_NO_SUCH_EXERCISE',
          'The homework has no such exercise.',
        );
      return exercise;
    }

    router.post(
      '/btvnCongKhai/mo',
      declare('Open a homework by its link', 'openHomework'),
      describeAudit(false),
      apiValidator('json', OpenInput),
      async (c) => {
        const { token } = c.req.valid('json');
        const opened = await open(c, token);
        const works = await worksOf(opened.btvnId, opened.hocVienId);
        return c.json({
          data: {
            ten: asText(opened.homework.ten),
            hanNop:
              opened.homework.hanNop == null
                ? null
                : asText(opened.homework.hanNop),
            choXemLoiGiai: asBoolean(opened.homework.choXemLoiGiai),
            baiTap: opened.exercises.map((exercise, index) =>
              publicExercise(
                exercise,
                index,
                works.find((work) => work.baiSo === index),
              ),
            ),
          },
        });
      },
    );

    router.post(
      '/btvnCongKhai/nuoc',
      declare('Play one move of a homework exercise', 'playHomeworkMove'),
      describeAudit(false),
      apiValidator('json', MoveInput),
      async (c) => {
        const input = c.req.valid('json');
        const opened = await open(c, input.token);
        const exercise = exerciseAt(opened.exercises, input.bai);
        const work = (await worksOf(opened.btvnId, opened.hocVienId)).find(
          (item) => item.baiSo === input.bai,
        );
        if (!work) throw unavailable();
        const outcome = judgeStudentMove(exercise, work, input);
        if (outcome.kind === 'closed')
          throw refused(
            'FAILED_PRECONDITION',
            'EDU_BTVN_EXERCISE_DONE',
            'This exercise is finished.',
          );
        if (outcome.kind === 'step')
          throw refused(
            'ABORTED',
            'EDU_BTVN_STEP_MISMATCH',
            'The exercise is at another step.',
            { buoc: outcome.buoc },
          );
        if (outcome.kind === 'tooMany') throw tooMany();
        const { next, verdict } = outcome;
        // Guarded by the count of moves tried: of two moves sent at once, one is written and the other refused.
        const updated = await database
          .connection()
          .query.updateTable('eduBtvnLuotLam')
          .set({
            trangThai: next.trangThai,
            buoc: next.buoc,
            soLanSai: next.soLanSai,
            soLanThu: next.soLanThu,
            fen: next.fen,
            nuocThu: JSON.stringify(next.nuocThu),
            capNhatLuc: new Date(),
          })
          .where('id', '=', work.id)
          .where('soLanThu', '=', work.soLanThu)
          .execute();
        if (updated.updatedCount !== 1)
          throw refused(
            'ABORTED',
            'EDU_BTVN_BUSY',
            'Another move was recorded at the same time.',
          );
        return c.json({
          data:
            verdict.verdict === 'wrong'
              ? {
                  ketQua: 'sai',
                  buoc: next.buoc,
                  soLanSai: next.soLanSai,
                  // `xem_loi_giai` after too many wrong moves at one step: the exercise is closed, not solved.
                  trangThai: next.trangThai,
                  fen: work.fen,
                }
              : {
                  ketQua: 'dung',
                  buoc: next.buoc,
                  soLanSai: next.soLanSai,
                  xong: verdict.done,
                  fenSauNuoc: verdict.fen,
                  traLoi: verdict.reply
                    ? {
                        from: verdict.reply.from,
                        to: verdict.reply.to,
                        ...(verdict.reply.promotion
                          ? { promotion: verdict.reply.promotion }
                          : {}),
                      }
                    : null,
                  fen: next.fen,
                },
        });
      },
    );

    router.post(
      '/btvnCongKhai/xemLoiGiai',
      declare(
        'Show the rest of the solution of one exercise, when the homework allows it',
        'revealHomeworkSolution',
      ),
      describeAudit(false),
      apiValidator('json', RevealInput),
      async (c) => {
        const input = c.req.valid('json');
        const opened = await open(c, input.token);
        if (!asBoolean(opened.homework.choXemLoiGiai))
          throw refused(
            'PERMISSION_DENIED',
            'EDU_BTVN_REVEAL_OFF',
            'This homework does not show solutions.',
          );
        const exercise = exerciseAt(opened.exercises, input.bai);
        const work = (await worksOf(opened.btvnId, opened.hocVienId)).find(
          (item) => item.baiSo === input.bai,
        );
        if (!work) throw unavailable();
        if (work.trangThai === 'dang_lam') {
          // Try first: the answer is shown only after at least one wrong move.
          if (work.soLanSai < 1)
            throw refused(
              'FAILED_PRECONDITION',
              'EDU_BTVN_TRY_FIRST',
              'Try a move before asking for the solution.',
            );
          const updated = await database
            .connection()
            .query.updateTable('eduBtvnLuotLam')
            .set({
              trangThai: 'xem_loi_giai',
              soLanThu: work.soLanThu + 1,
              capNhatLuc: new Date(),
            })
            .where('id', '=', work.id)
            .where('soLanThu', '=', work.soLanThu)
            .execute();
          if (updated.updatedCount !== 1)
            throw refused(
              'ABORTED',
              'EDU_BTVN_BUSY',
              'Another move was recorded at the same time.',
            );
        }
        return c.json({
          data: {
            trangThai:
              work.trangThai === 'dang_lam' ? 'xem_loi_giai' : work.trangThai,
            // A solved exercise shows the whole solution; otherwise the rest from where the student stopped.
            nuoc: remainingSolution(
              exercise,
              work.trangThai === 'dung' ? 0 : work.buoc,
            ),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
