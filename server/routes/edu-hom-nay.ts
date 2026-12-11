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
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { FREEZE_ACTIVE, freezeCounts } from '../edu/bao-luu.js';
import {
  OFTEN_ABSENT_COUNT,
  OFTEN_ABSENT_DAYS,
} from '../edu/cham-soc-queue.js';
import { missingData } from '../edu/du-lieu-thieu.js';
import { waitingForties } from '../edu/goi-40-cho.js';
import { covers, extraLessons } from '../edu/ca-them.js';
import { asText } from '../edu/names.js';
import {
  bookSalesWithoutReceipt,
  paymentsWithoutReceipt,
} from '../edu/so-quy.js';
import {
  ABSENT_STATUSES,
  LOW_BALANCE_THRESHOLD,
  todayVn,
} from '../edu/so-du.js';
import { readCurrentMarks } from '../edu/phieu-bao.js';
import { needs, optionalPolicy, policyOf, type EduEnv } from './edu-support.js';

/**
 * The "today" page (`POST /trangChu/homNay`): the register of today, students running out or often absent, those to
 * collect from, today's schedule and what a branch still has to set up. Everything is read through the caller's own
 * scope; the money part (`canThu`) is null without the tuition permissions.
 */
const Input = z.object({ coSoId: z.number().int().positive().optional() });
/** "Often absent": this many absences within this many days (the care queue uses the same numbers). */
const ABSENCES = OFTEN_ABSENT_COUNT;
const ABSENCE_DAYS = OFTEN_ABSENT_DAYS;
const LIMIT = 5000;

type Row = Record<string, unknown>;

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/trangChu/homNay',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/trangChu/homNay',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The today page of the signed-in role',
        operationId: 'homeToday',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.buoiHoc', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const { coSoId } = c.req.valid('json');
        const today = todayVn();
        const connection = database.connection();
        const q = connection.query;
        const sessionPolicy = policyOf(c, 'eduBuoiHoc');
        const [
          branchPolicy,
          studentPolicy,
          payPolicy,
          packagePolicy,
          manage,
          ledgerPolicy,
        ] = await Promise.all([
          optionalPolicy(c, 'edu.coSo', 'view', 'eduCoSo'),
          optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
          optionalPolicy(c, 'edu.thanhToan', 'view', 'eduThanhToan'),
          optionalPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
          optionalPolicy(c, 'edu.lop', 'manage', 'eduLop'),
          optionalPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy'),
        ]);
        const read = async (
          name: string,
          policy: RepositoryPolicy,
          filter?: Row,
        ) =>
          (await connection
            .repository(name)
            .withPolicy(policy)
            .findMany({ filter, limit: LIMIT } as never)) as Row[];

        const branches = (
          branchPolicy ? await read('eduCoSo', branchPolicy) : []
        )
          .map((row) => ({ id: Number(row.id), ten: asText(row.ten) }))
          .filter((row) => !coSoId || row.id === coSoId);
        const classes = (
          await q
            .selectFrom('eduLop')
            .select(['id', 'ten', 'coSoId', 'hlvId'])
            .execute()
        ).map((row) => ({
          id: Number(row.id),
          ten: asText(row.ten),
          coSoId: Number(row.coSoId),
          hlvId: row.hlvId,
        }));
        const classById = new Map(classes.map((row) => [row.id, row]));
        const inBranch = (value: unknown) =>
          !coSoId || Number(value) === coSoId;

        const sessions = (
          await read('eduBuoiHoc', sessionPolicy, { ngay: today })
        )
          .filter((row) => inBranch(classById.get(Number(row.lopId))?.coSoId))
          .sort((a, b) =>
            asText(a.gioBatDau).localeCompare(asText(b.gioBatDau)),
          );
        const students = (
          studentPolicy
            ? await read('eduHocVien', studentPolicy, {
                trangThai: 'dang_hoc',
              })
            : []
        ).filter((row) => inBranch(row.coSoId));

        const holidays = await q
          .selectFrom('eduNgayNghi')
          .select(['coSoId', 'lyDo'])
          .where('trangThai', '=', 'hieu_luc')
          .where('tuNgay', '<=', today)
          .where('denNgay', '>=', today)
          .execute();
        const sessionIds = sessions.map((row) => Number(row.id));
        const marks = sessionIds.length
          ? await q
              .selectFrom('eduDiemDanh')
              .select(['buoiHocId', 'hocVienId'])
              .where('buoiHocId', 'in', sessionIds)
              .execute()
          : [];

        // Those who come to a lesson besides their class (V-06), among the students the caller reads.
        const extrasToday = (
          await extraLessons(
            q,
            { lopIds: sessions.map((row) => Number(row.lopId)) },
            today,
          )
        ).filter((extra) =>
          students.some((student) => Number(student.id) === extra.hocVienId),
        );

        let marked = 0;
        let expected = 0;
        const lich = sessions.map((row) => {
          const id = Number(row.id);
          const lop = classById.get(Number(row.lopId));
          const siSo = new Set([
            ...students
              .filter((student) => Number(student.lopId) === Number(row.lopId))
              .map((student) => Number(student.id)),
            ...extrasToday
              .filter(
                (extra) =>
                  extra.lopId === Number(row.lopId) &&
                  covers(extra, today, asText(row.gioBatDau)),
              )
              .map((extra) => extra.hocVienId),
          ]).size;
          const holiday = holidays.find(
            (item) =>
              item.coSoId === null || Number(item.coSoId) === lop?.coSoId,
          );
          const stored = asText(row.trangThai);
          const calledOff = stored === 'hoan' || stored === 'huy';
          const trangThai = calledOff ? stored : holiday ? 'nghi_le' : stored;
          const daDiemDanh = marks.filter(
            (mark) => Number(mark.buoiHocId) === id,
          ).length;
          if (!calledOff && !holiday) {
            marked += daDiemDanh;
            // A visitor (make-up, trial) on the register counts too.
            expected += Math.max(siSo, daDiemDanh);
          }
          return {
            id,
            lopId: Number(row.lopId),
            lop: lop?.ten ?? '',
            gioBatDau: asText(row.gioBatDau),
            gioKetThuc: asText(row.gioKetThuc),
            siSo,
            daDiemDanh,
            trangThai,
            lyDo: calledOff
              ? asText(row.lyDoNghi)
              : holiday
                ? asText(holiday.lyDo)
                : '',
          };
        });

        const balances = students.map((row) => Number(row.soBuoiConLai));
        const vuotGoi = balances.filter((value) => value < 0).length;
        const conIt = balances.filter(
          (value) => value >= 0 && value <= LOW_BALANCE_THRESHOLD,
        ).length;

        const studentIds = students.map((row) => Number(row.id));
        const since = new Date(
          Date.parse(`${today}T00:00:00Z`) - (ABSENCE_DAYS - 1) * 86_400_000,
        )
          .toISOString()
          .slice(0, 10);
        const absences = studentIds.length
          ? await q
              .selectFrom('eduDiemDanh')
              .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
              .select('eduDiemDanh.hocVienId as hocVienId')
              .where('eduBuoiHoc.ngay', '>=', since)
              .where('eduBuoiHoc.ngay', '<=', today)
              .where('eduDiemDanh.trangThai', 'in', [...ABSENT_STATUSES])
              .execute()
          : [];
        const absent = new Map<number, number>();
        for (const row of absences) {
          const id = Number(row.hocVienId);
          absent.set(id, (absent.get(id) ?? 0) + 1);
        }
        const often = students
          .map((row) => ({
            id: Number(row.id),
            ma: asText(row.ma),
            hoTen: asText(row.hoTen),
            soBuoiVang: absent.get(Number(row.id)) ?? 0,
          }))
          .filter((row) => row.soBuoiVang >= ABSENCES)
          .sort((a, b) => b.soBuoiVang - a.soBuoiVang);

        let canThu: { tong: number; chuaBao: number } | null = null;
        if (payPolicy && packagePolicy) {
          const due = students
            .filter((row) => Number(row.soBuoiConLai) <= LOW_BALANCE_THRESHOLD)
            .map((row) => Number(row.id));
          const told = due.length
            ? await readCurrentMarks(connection, due)
            : new Map<number, unknown>();
          canThu = {
            tong: due.length,
            chuaBao: due.filter((id) => !told.get(id)).length,
          };
        }

        // The records the import left incomplete (D1-12): one number for the people who manage a branch; the groups and
        // the rows are on the report page. Each group counts through its own table's policy.
        let duLieuThieu: { tong: number } | null = null;
        if (manage) {
          const [parents, links] = await Promise.all([
            optionalPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh'),
            optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
          ]);
          const groups = await missingData(
            connection,
            {
              students: studentPolicy,
              parents,
              links,
              packages: packagePolicy,
              payments: payPolicy,
            },
            coSoId,
          );
          duLieuThieu = {
            tong: groups.reduce((sum, group) => sum + group.soLuong, 0),
          };
        }

        // The demands to pay still open and those past their deadline (D1-09a); null without the right to see them.
        let deNghiThu: { tong: number; quaHan: number } | null = null;
        const demandPolicy = await optionalPolicy(
          c,
          'edu.deNghiThu',
          'view',
          'eduDeNghiThu',
        );
        if (demandPolicy) {
          const open = (
            await read('eduDeNghiThu', demandPolicy, { trangThai: 'mo' })
          ).filter((row) => !coSoId || Number(row.coSoId) === coSoId);
          deNghiThu = {
            tong: open.length,
            quaHan: open.filter(
              (row) => asText(row.hanNop) !== '' && asText(row.hanNop) < today,
            ).length,
          };
        }

        // The freezes of sessions running, ending within 14 days and past their deadline (L4-1); null without the right.
        let baoLuu: {
          dangBaoLuu: number;
          sapHetHan: number;
          quaHan: number;
        } | null = null;
        const freezePolicy = await optionalPolicy(
          c,
          'edu.baoLuu',
          'view',
          'eduBaoLuu',
        );
        if (freezePolicy)
          baoLuu = freezeCounts(
            await read('eduBaoLuu', freezePolicy, {
              trangThai: FREEZE_ACTIVE,
            }),
            today,
            coSoId || undefined,
          );

        // The 40-session packages whose second instalment is due within two days or past due (L3-4); null without the
        // tuition rights. Counted for the students of the branch asked for, whatever their status.
        let goi40: { sapDenHan: number; quaHan: number } | null = null;
        if (payPolicy && packagePolicy) {
          const late = (
            await waitingForties(database, packagePolicy, today)
          ).filter((entry) => entry.quaHan || entry.sapDenHan);
          const ids = [
            ...new Set(late.map((entry) => Number(entry.pack.hocVienId))),
          ];
          const here = new Set(
            (ids.length
              ? await q
                  .selectFrom('eduHocVien')
                  .select(['id', 'coSoId'])
                  .where('id', 'in', ids)
                  .execute()
              : []
            )
              .filter((row) => inBranch(row.coSoId))
              .map((row) => Number(row.id)),
          );
          const shown = late.filter((entry) =>
            here.has(Number(entry.pack.hocVienId)),
          );
          goi40 = {
            sapDenHan: shown.filter((entry) => entry.sapDenHan).length,
            quaHan: shown.filter((entry) => entry.quaHan).length,
          };
        }

        // What a branch still lacks before it can run; worked out from the data, nothing is stored.
        const thietLap: { coSoId: number; ten: string; buoc: object }[] = [];
        if (manage && branches.length) {
          const slots = new Set(
            (await q.selectFrom('eduLopLich').select('lopId').execute()).map(
              (row) => Number(row.lopId),
            ),
          );
          const withSessions = new Set(
            (
              await q
                .selectFrom('eduBuoiHoc')
                .select('lopId')
                .distinct()
                .execute()
            ).map((row) => Number(row.lopId)),
          );
          const withStudents = new Set(
            students.map((row) => Number(row.coSoId)),
          );
          for (const branch of branches) {
            const own = classes.filter((row) => row.coSoId === branch.id);
            const buoc = {
              lop: own.length > 0,
              lich: own.some((row) => slots.has(row.id)),
              hlv: own.some((row) => Boolean(row.hlvId)),
              hocVien: withStudents.has(branch.id),
              buoiHoc: own.some((row) => withSessions.has(row.id)),
            };
            if (Object.values(buoc).includes(false)) {
              thietLap.push({ coSoId: branch.id, ten: branch.ten, buoc });
            }
          }
        }

        // Payments taken that are not in the cash book yet (V-03), for whoever may write them into it.
        const ledgerBranches = branches.map((branch) => branch.id);
        const phieuChoVaoQuy = ledgerPolicy
          ? (await paymentsWithoutReceipt(q, ledgerBranches, 1000)).length +
            (await bookSalesWithoutReceipt(q, ledgerBranches, 1000)).length
          : null;

        return c.json({
          data: {
            ngay: today,
            coSo: branches,
            lich,
            diemDanh: { daDiemDanh: marked, tong: expected },
            sapHet: {
              tong: conIt + vuotGoi,
              conIt,
              vuotGoi,
              nguong: LOW_BALANCE_THRESHOLD,
            },
            nghiNhieu: { tong: often.length, hocVien: often.slice(0, 50) },
            canThu,
            duLieuThieu,
            deNghiThu,
            baoLuu,
            goi40,
            phieuChoVaoQuy,
            thietLap,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
