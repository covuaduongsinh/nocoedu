import type {
  NotificationKindData,
  NotificationService,
  NotificationTemplateContent,
} from '@nocobase/app-plugin-notification/server';
import { ApiError } from '@nocobase/app-server/router';
import {
  isUniqueConstraintViolation,
  type DatabaseManager,
} from '@nocobase/db';

import {
  RENEWAL_ANSWERS,
  type ParentRenewal,
} from '../../shared/edu-gia-han.js';
import { needsCollection } from './can-thu.js';
import { asText, shortName } from './names.js';
import { recipientsForBranch } from './reminders.js';
import { todayVn } from './so-du.js';

/**
 * Renewal requests of parents (D4-05). A request only says "we want to go on": nothing here sells a package, records a
 * payment or moves a balance. "Due" is `needsCollection` of `can-thu.ts`, the rule of the "Cần thu" tab.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export const RENEWAL_KIND = 'edu.renewal-request';

/** The value of `khoaMo` while the request of a child is open; the column is unique. */
export const openRenewalKey = (hocVienId: number): string => `hv:${hocVienId}`;

/** After an answer, either one, the same child cannot be asked for again for this many days. */
export const RENEWAL_QUIET_DAYS = 14;

const refusal = (
  status: 'ALREADY_EXISTS' | 'FAILED_PRECONDITION',
  reason: string,
  message: string,
): ApiError => new ApiError({ status, reason, domain: 'edu', message });

const alreadyOpen = (): ApiError =>
  refusal(
    'ALREADY_EXISTS',
    'EDU_RENEWAL_ALREADY_OPEN',
    'A request for this student is already waiting for an answer.',
  );

const openRequest = (query: Query, hocVienId: number) =>
  query
    .selectFrom('eduYeuCauGiaHan')
    .select(['id', 'createdAt'])
    .where('khoaMo', '=', openRenewalKey(hocVienId))
    .executeTakeFirst();

const studentOf = (query: Query, hocVienId: number) =>
  query
    .selectFrom('eduHocVien')
    .select(['coSoId', 'ma', 'hoTen', 'trangThai', 'soBuoiConLai'])
    .where('id', '=', hocVienId)
    .executeTakeFirst();

/** When the last request of a child was answered, while that answer still holds back a new one; else null. */
async function recentAnswer(
  query: Query,
  hocVienId: number,
  now: Date,
): Promise<Date | null> {
  const last = await query
    .selectFrom('eduYeuCauGiaHan')
    .select('xuLyLuc')
    .where('hocVienId', '=', hocVienId)
    .where('trangThai', 'in', [...RENEWAL_ANSWERS])
    .orderBy('xuLyLuc', 'desc')
    .executeTakeFirst();
  if (!last?.xuLyLuc) return null;
  const at = new Date(last.xuLyLuc as string);
  return now.getTime() - at.getTime() < RENEWAL_QUIET_DAYS * 86_400_000
    ? at
    : null;
}

/** What the portal shows about one child. The caller has checked the child with `requireChild`. */
export async function readParentRenewal(
  query: Query,
  hocVienId: number,
  now: Date = new Date(),
): Promise<ParentRenewal> {
  const student = await studentOf(query, hocVienId);
  const open = await openRequest(query, hocVienId);
  const answered = open ? null : await recentAnswer(query, hocVienId, now);
  return {
    denHan: student !== undefined && needsCollection(student),
    dangCho: open ? todayVn(new Date(open.createdAt as string)) : null,
    daTraLoi: answered ? todayVn(answered) : null,
  };
}

/** What the staff are told about a new request. */
export interface NewRenewal {
  readonly id: number;
  readonly coSoId: number;
  readonly ma: string;
  readonly ten: string;
}

/**
 * Writes the request of one child: refused while one is open (409), for `RENEWAL_QUIET_DAYS` after the last answer
 * (400) and when the child is not due (400). Call it under
 * the portal lock and inside a transaction, so the check and the write are one step; the unique `khoaMo` holds even
 * across processes.
 */
export async function createRenewalRequest(
  query: Query,
  input: {
    readonly hocVienId: number;
    readonly phuHuynhId: number;
    readonly now: Date;
  },
): Promise<NewRenewal> {
  if (await openRequest(query, input.hocVienId)) throw alreadyOpen();
  if (await recentAnswer(query, input.hocVienId, input.now))
    throw refusal(
      'FAILED_PRECONDITION',
      'EDU_RENEWAL_RECENTLY_ANSWERED',
      'The centre answered a request for this student recently.',
    );
  const student = await studentOf(query, input.hocVienId);
  if (!student || !needsCollection(student))
    throw refusal(
      'FAILED_PRECONDITION',
      'EDU_RENEWAL_NOT_DUE',
      'This student is not due for a renewal yet.',
    );
  try {
    await query
      .insertInto('eduYeuCauGiaHan')
      .values({
        coSoId: Number(student.coSoId),
        hocVienId: input.hocVienId,
        phuHuynhId: input.phuHuynhId,
        trangThai: 'moi',
        khoaMo: openRenewalKey(input.hocVienId),
        nguoiXuLyId: null,
        ghiChuXuLy: null,
        xuLyLuc: null,
        createdAt: input.now,
      })
      .execute();
  } catch (error) {
    if (isUniqueConstraintViolation(error)) throw alreadyOpen();
    throw error;
  }
  const made = await openRequest(query, input.hocVienId);
  return {
    id: Number(made?.id),
    coSoId: Number(student.coSoId),
    ma: asText(student.ma),
    ten: shortName(asText(student.hoTen)),
  };
}

/** The student code and the short name, nothing else: no parent, no phone, no balance. */
export function renderRenewalRequestContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const student = `${asText(data.studentCode)} ${asText(data.studentName)}`;
  if (locale.startsWith('zh'))
    return {
      title: `续费申请：${student}`,
      body: '请在学费页面的续费申请列表中处理。',
    };
  if (locale.startsWith('en'))
    return {
      title: `Renewal request: ${student}`,
      body: 'Answer it in the renewal requests of the tuition page.',
    };
  return {
    title: `Đề nghị gia hạn: ${student}`,
    body: 'Mở trang Học phí, mục Yêu cầu gia hạn để xử lý.',
  };
}

/** Tells in the application those who may answer: the managers of the branch, the accountants, the administrators. */
export async function notifyRenewalRequest(
  database: DatabaseManager,
  notifications: NotificationService,
  request: NewRenewal,
): Promise<void> {
  const recipients = await recipientsForBranch(database, request.coSoId, [
    'edu_ke_toan',
    'edu_quan_tri',
    'root',
  ]);
  if (!recipients.length) return;
  await notifications.notify(RENEWAL_KIND, {
    to: recipients,
    data: { studentCode: request.ma, studentName: request.ten },
    target: { type: 'route', path: '/hoc-phi?tab=gia-han' },
    source: { type: 'eduYeuCauGiaHan', referenceId: String(request.id) },
    idempotencyKey: `${RENEWAL_KIND}:${request.id}`,
  });
}
