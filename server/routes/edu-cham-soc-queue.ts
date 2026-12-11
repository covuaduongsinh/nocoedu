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

import {
  OFTEN_ABSENT_DAYS,
  WIN_BACK_DAYS,
  computeCareQueue,
  countQueue,
  leadSlaWeek,
  type CareItem,
  type QueueContact,
  type QueueInput,
  type QueueStudent,
  type QueueTalk,
} from '../edu/cham-soc-queue.js';
import { LIEN_HE_OPEN_STATUSES } from '../../shared/edu-lien-he-status.js';
import { FREEZE_ACTIVE } from '../edu/bao-luu.js';
import { asText } from '../edu/names.js';
import { readCurrentMarks } from '../edu/phieu-bao.js';
import { readRenewalCycles } from '../edu/chu-ky-tai-tuc.js';
import { chunksOf, readAllRows, type Row } from '../edu/read-all.js';
import { INSTALMENT_WAITING } from '../edu/thu-dot.js';
import {
  ABSENT_STATUSES,
  LOW_BALANCE_THRESHOLD,
  addDays,
  todayVn,
} from '../edu/so-du.js';
import { readAttendance } from '../edu/vang-lien-tiep-doc.js';
import { needs, optionalPolicy, policyOf, type EduEnv } from './edu-support.js';

/**
 * The care queue (D2-04a): `POST /chamSoc/homNay` lists what to do first, `POST /chamSoc/dem` gives the counts and the
 * share of new prospects called within the SLA this week. Needs `edu.chamSoc` `view`; each source is read through the
 * policy of its own composite, so a branch manager sees their branches and an accountant only the sources they may
 * read. A phone number is returned only to a person who may read parents (`edu.phuHuynh` `view`).
 */
const Input = z.object({
  coSoId: z.number().int().positive().optional(),
  limit: z.number().int().min(1).max(200).default(100),
});

const READ_MAX = 20_000;
const num = (value: unknown): number => Number(value);
const rowsOf = async (
  database: Parameters<typeof readAllRows>[0],
  collection: string,
  policy: RepositoryPolicy | undefined,
  filter?: unknown,
): Promise<Row[]> =>
  policy ? readAllRows(database, collection, policy, filter, READ_MAX) : [];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/chamSoc/homNay', '/chamSoc/dem']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** Reads what the queue is made of, inside the caller's scope. */
    const build = async (
      c: Parameters<typeof policyOf>[0],
      coSoId: number | undefined,
      now: Date,
    ) => {
      const connection = database.connection();
      const q = connection.query;
      const today = todayVn(now);
      const [
        contactPolicy,
        studentPolicy,
        linkPolicy,
        parentPolicy,
        reviewPolicy,
        complaintPolicy,
        trialPolicy,
        freezePolicy,
      ] = await Promise.all([
        optionalPolicy(c, 'edu.tuyenSinh', 'view', 'eduLienHe'),
        optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
        optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
        optionalPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh'),
        optionalPolicy(c, 'edu.nhanXet', 'view', 'eduNhanXetThang'),
        optionalPolicy(c, 'edu.phanAnh', 'view', 'eduPhanAnh'),
        optionalPolicy(c, 'edu.hocThu', 'view', 'eduHocThu'),
        optionalPolicy(c, 'edu.baoLuu', 'view', 'eduBaoLuu'),
      ]);
      // The talks are read for the people this caller can already see, so they open nothing new.
      policyOf(c, 'eduTuongTac');
      const inBranch = (value: unknown): boolean =>
        !coSoId || num(value) === coSoId;

      const contactRows = (
        await Promise.all(
          LIEN_HE_OPEN_STATUSES.map((trangThai) =>
            rowsOf(database, 'eduLienHe', contactPolicy, { trangThai }),
          ),
        )
      )
        .flat()
        .filter((row) => inBranch(row.coSoId));
      const studentRows = (
        await Promise.all(
          ['dang_hoc', 'da_nghi', 'hoc_thu', 'tam_nghi'].map((trangThai) =>
            rowsOf(database, 'eduHocVien', studentPolicy, { trangThai }),
          ),
        )
      )
        .flat()
        .filter((row) => inBranch(row.coSoId));

      const contacts: QueueContact[] = contactRows.map((row) => ({
        id: num(row.id),
        coSoId: num(row.coSoId),
        trangThai: asText(row.trangThai),
        ngayTao: asText(row.ngayTao),
        ngayNhac: asText(row.ngayNhac) || null,
      }));
      const students: QueueStudent[] = studentRows.map((row) => ({
        id: num(row.id),
        coSoId: num(row.coSoId),
        trangThai: asText(row.trangThai),
        soBuoiConLai: num(row.soBuoiConLai ?? 0),
      }));
      const contactIds = new Set(contacts.map((x) => x.id));
      const studentIds = students.map((s) => s.id);
      const studentSet = new Set(studentIds);

      const links = (
        await rowsOf(database, 'eduHocVienPhuHuynh', linkPolicy)
      ).filter((row) => studentSet.has(num(row.hocVienId)));
      const parentsOf = new Map<number, number[]>();
      for (const link of links) {
        const list = parentsOf.get(num(link.hocVienId)) ?? [];
        list.push(num(link.phuHuynhId));
        parentsOf.set(num(link.hocVienId), list);
      }
      const parentIds = new Set(links.map((l) => num(l.phuHuynhId)));

      const talkRows = await q
        .selectFrom('eduTuongTac')
        .select([
          'lienHeId',
          'phuHuynhId',
          'hocVienId',
          'chieu',
          'ngay',
          'henLai',
          'id',
          'ketQua',
          'loai',
          'nguoiGhiId',
          'yDinh',
          'goiHocId',
        ])
        .where('ngay', '>=', addDays(today, -Math.max(WIN_BACK_DAYS, 120)))
        .execute();
      const talks: QueueTalk[] = talkRows
        .filter(
          (row) =>
            (row.lienHeId != null && contactIds.has(num(row.lienHeId))) ||
            (row.hocVienId != null && studentSet.has(num(row.hocVienId))) ||
            (row.phuHuynhId != null && parentIds.has(num(row.phuHuynhId))),
        )
        .map((row) => ({
          lienHeId: row.lienHeId == null ? null : num(row.lienHeId),
          phuHuynhId: row.phuHuynhId == null ? null : num(row.phuHuynhId),
          hocVienId: row.hocVienId == null ? null : num(row.hocVienId),
          chieu: asText(row.chieu),
          ngay: asText(row.ngay),
          henLai: asText(row.henLai) || null,
          id: num(row.id),
          ketQua: asText(row.ketQua),
          loai: asText(row.loai),
          nguoiGhiId: asText(row.nguoiGhiId),
          yDinh: asText(row.yDinh) || null,
          goiHocId: row.goiHocId == null ? null : num(row.goiHocId),
        }));

      const studying = studentIds.filter((id) =>
        students.some((s) => s.id === id && s.trangThai === 'dang_hoc'),
      );
      const since = addDays(today, -(OFTEN_ABSENT_DAYS - 1));
      const absences = new Map<number, number>();
      const firstDay = new Map<number, string>();
      const leftDay = new Map<number, string>();
      for (const part of chunksOf(studentIds, 400)) {
        const marks = await q
          .selectFrom('eduDiemDanh')
          .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
          .select('eduDiemDanh.hocVienId as hocVienId')
          .where('eduDiemDanh.hocVienId', 'in', part)
          .where('eduBuoiHoc.ngay', '>=', since)
          .where('eduBuoiHoc.ngay', '<=', today)
          .where('eduDiemDanh.trangThai', 'in', [...ABSENT_STATUSES])
          .execute();
        for (const row of marks) {
          const id = num(row.hocVienId);
          absences.set(id, (absences.get(id) ?? 0) + 1);
        }
        const history = await q
          .selectFrom('eduHocVienTrangThai')
          .select(['hocVienId', 'tuTrangThai', 'denTrangThai', 'ngay'])
          .where('hocVienId', 'in', part)
          .execute();
        for (const row of history) {
          const id = num(row.hocVienId);
          const day = asText(row.ngay);
          if (row.tuTrangThai == null) firstDay.set(id, day);
          if (row.denTrangThai === 'da_nghi' && day > (leftDay.get(id) ?? ''))
            leftDay.set(id, day);
        }
      }

      const told = new Map<number, string>();
      const collecting = students
        .filter(
          (s) =>
            s.trangThai === 'dang_hoc' &&
            s.soBuoiConLai <= LOW_BALANCE_THRESHOLD,
        )
        .map((s) => s.id);
      if (collecting.length > 0) {
        const marks = await readCurrentMarks(connection, collecting);
        for (const [id, mark] of marks) if (mark) told.set(id, mark.ngay);
      }
      const cycles = await readRenewalCycles(connection, collecting);

      const attendance = await readAttendance(
        q,
        studentRows
          .filter((row) => asText(row.trangThai) === 'dang_hoc')
          .map((row) => ({
            id: num(row.id),
            lopId: row.lopId == null ? null : num(row.lopId),
          })),
        today,
      );

      const reviews: { hocVienId: number; thang: string }[] = [];
      if (reviewPolicy) {
        for (const part of chunksOf(studying, 400)) {
          const rows = await q
            .selectFrom('eduNhanXetThang')
            .select(['hocVienId', 'thang', 'trangThai'])
            .where('hocVienId', 'in', part)
            .where('thang', '>=', addDays(today, -80).slice(0, 7))
            .execute();
          for (const row of rows) {
            if (asText(row.trangThai) === 'nhap') continue;
            reviews.push({
              hocVienId: num(row.hocVienId),
              thang: asText(row.thang),
            });
          }
        }
      }

      // Complaints the caller may read (D2-07): the open ones past their deadline become items of the queue.
      const complaintRows = complaintPolicy
        ? (await rowsOf(database, 'eduPhanAnh', complaintPolicy)).filter(
            (row) => inBranch(row.coSoId),
          )
        : [];
      const complaints = complaintRows.map((row) => ({
        id: num(row.id),
        coSoId: num(row.coSoId),
        trangThai: asText(row.trangThai),
        hanXuLy: new Date(asText(row.hanXuLy)),
      }));

      const trials = (
        await rowsOf(database, 'eduHocThu', trialPolicy, {
          trangThai: 'da_hen',
        })
      ).map((row) => ({
        hocVienId: num(row.hocVienId),
        ngay: asText(row.ngay),
        trangThai: asText(row.trangThai),
        ketQua: asText(row.ketQua) || null,
      }));

      // Sessions paid for and not yet credited (U1): such a student is not running out.
      const waiting = new Set<number>();
      for (const part of chunksOf(collecting, 400)) {
        const rows = await q
          .selectFrom('eduDotThu')
          .innerJoin('eduGoiHoc', 'eduGoiHoc.id', 'eduDotThu.goiHocId')
          .select(['eduGoiHoc.hocVienId as hocVienId', 'eduDotThu.soBuoi'])
          .where('eduGoiHoc.hocVienId', 'in', part)
          .where('eduDotThu.trangThai', '=', INSTALMENT_WAITING)
          .execute();
        for (const row of rows)
          if (num(row.soBuoi) > 0) waiting.add(num(row.hocVienId));
      }

      const freezes = (
        await rowsOf(database, 'eduBaoLuu', freezePolicy, {
          trangThai: FREEZE_ACTIVE,
        })
      ).map((row) => ({
        hocVienId: num(row.hocVienId),
        hanCuoi: asText(row.hanCuoi),
        ngayHenQuayLai: asText(row.ngayHenQuayLai) || null,
      }));

      const queue: QueueInput = {
        contacts,
        students,
        talks,
        parentsOf,
        absences,
        attendance,
        firstDay,
        leftDay,
        told,
        reviews,
        complaints,
        trials,
        waiting,
        freezes,
        cycles,
      };
      return {
        items: computeCareQueue(queue, now),
        contacts,
        talks,
        contactRows,
        studentRows,
        complaintRows,
        parentsOf,
        links,
        parentPolicy,
        contactPolicy,
      };
    };

    router.post(
      '/chamSoc/homNay',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The care queue of today, most urgent first',
        operationId: 'careQueueToday',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.chamSoc', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const { coSoId, limit } = c.req.valid('json');
        const now = new Date();
        const built = await build(c, coSoId, now);
        const top = built.items.slice(0, limit);
        const contactById = new Map(
          built.contactRows.map((row) => [num(row.id), row]),
        );
        const studentById = new Map(
          built.studentRows.map((row) => [num(row.id), row]),
        );
        const complaintById = new Map(
          built.complaintRows.map((row) => [num(row.id), row]),
        );

        // A phone only for a person who may read parents.
        const parentPhone = new Map<number, string>();
        if (built.parentPolicy) {
          const wanted = new Set<number>();
          for (const link of built.links) {
            if (
              top.some(
                (i) => i.loai === 'hocVien' && i.id === num(link.hocVienId),
              )
            )
              wanted.add(num(link.phuHuynhId));
          }
          const parents = await rowsOf(
            database,
            'eduPhuHuynh',
            built.parentPolicy,
          );
          const phoneOf = new Map(
            parents.map((p) => [num(p.id), asText(p.soDienThoai)]),
          );
          for (const link of built.links) {
            const phone = phoneOf.get(num(link.phuHuynhId));
            if (
              phone &&
              wanted.has(num(link.phuHuynhId)) &&
              !parentPhone.has(num(link.hocVienId))
            )
              parentPhone.set(num(link.hocVienId), phone);
          }
        }
        const present = (item: CareItem) => {
          const base = {
            khoa: item.khoa,
            tinHieu: item.tinHieu,
            loai: item.loai,
            id: item.id,
            coSoId: item.coSoId,
            ngay: item.ngay,
            hanChot: item.hanChot,
            quaHanGio: item.quaHanGio,
            diem: item.diem,
            ...(item.soLanGoi ? { soLanGoi: item.soLanGoi } : {}),
            ...(item.dotChuaThu ? { dotChuaThu: true } : {}),
            ...(item.yeuCauGiaHan ? { yeuCauGiaHan: true } : {}),
          };
          if (item.loai === 'lienHe') {
            const row = contactById.get(item.id);
            return {
              ...base,
              ten: asText(row?.hoTen),
              soDienThoai: built.parentPolicy ? asText(row?.soDienThoai) : null,
            };
          }
          if (item.loai === 'phanAnh') {
            // A complaint is shown by its code and what it is about, never by a name or a phone.
            const row = complaintById.get(item.id);
            return {
              ...base,
              ten: asText(row?.ma),
              ma: asText(row?.ma),
              mucDo: asText(row?.mucDo),
              soDienThoai: null,
            };
          }
          const row = studentById.get(item.id);
          return {
            ...base,
            ten: asText(row?.hoTen),
            ma: asText(row?.ma),
            // The parent a care log of this student is written for (the first one the caller may read).
            phuHuynhId: built.parentPolicy
              ? (built.parentsOf.get(item.id)?.[0] ?? null)
              : null,
            soDienThoai: built.parentPolicy
              ? (parentPhone.get(item.id) ?? null)
              : null,
          };
        };
        return c.json({
          data: {
            ngay: todayVn(now),
            dem: countQueue(built.items),
            muc: top.map(present),
          },
        });
      },
    );

    router.post(
      '/chamSoc/dem',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Counts of the care queue and the SLA of this week',
        operationId: 'careQueueCount',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.chamSoc', 'view'),
      apiValidator('json', Input.pick({ coSoId: true })),
      async (c) => {
        const { coSoId } = c.req.valid('json');
        const now = new Date();
        const built = await build(c, coSoId, now);
        // The SLA looks at every prospect that came in this week, closed ones too.
        const week = (
          await rowsOf(database, 'eduLienHe', built.contactPolicy)
        ).filter(
          (row) =>
            (!coSoId || num(row.coSoId) === coSoId) &&
            asText(row.ngayTao) >= addDays(todayVn(now), -6),
        );
        const weekTalks = await database
          .connection()
          .query.selectFrom('eduTuongTac')
          .select([
            'lienHeId',
            'phuHuynhId',
            'hocVienId',
            'chieu',
            'ngay',
            'henLai',
          ])
          .where(
            'lienHeId',
            'in',
            week.length ? week.map((row) => num(row.id)) : [0],
          )
          .execute();
        return c.json({
          data: {
            ...countQueue(built.items),
            slaTuan: leadSlaWeek(
              week.map((row) => ({
                id: num(row.id),
                coSoId: num(row.coSoId),
                trangThai: asText(row.trangThai),
                ngayTao: asText(row.ngayTao),
                ngayNhac: asText(row.ngayNhac) || null,
              })),
              weekTalks.map((row) => ({
                lienHeId: row.lienHeId == null ? null : num(row.lienHeId),
                phuHuynhId: null,
                hocVienId: null,
                chieu: asText(row.chieu),
                ngay: asText(row.ngay),
                henLai: null,
              })),
              now,
            ),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
