import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { DatabaseConnection } from '@nocobase/db';
import { z } from 'zod';

import { asText } from './names.js';
import { notifyTaskAssigned, notifyTaskDone } from './reminders.js';

/** What writing a task shares between the to-do page and the AI assistant. Each caller checks its own permission. */

/** A real calendar day, `YYYY-MM-DD`. */
export const Day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((day) => {
    const date = new Date(`${day}T00:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
    );
  }, 'Not a calendar day.');

/**
 * Moves a task from one state to the other, inside the caller's transaction. False when it was no longer in `from`:
 * a task closed twice at once is closed once.
 */
export async function moveTaskState(
  connection: DatabaseConnection,
  id: number,
  from: 'mo' | 'xong',
  patch: Record<string, unknown>,
): Promise<boolean> {
  const row = await connection.query
    .selectFrom('eduViec')
    .select('trangThai')
    .where('id', '=', id)
    .executeTakeFirst();
  if (!row || asText(row.trangThai) !== from) return false;
  const result = await connection.query
    .updateTable('eduViec')
    .set(patch)
    .where('id', '=', id)
    .where('trangThai', '=', from)
    .execute();
  return Number(result.updatedCount) === 1;
}

type Host = Pick<AppPluginApplication, 'container'>;

/** The task is saved either way: a notification that fails is logged with the id of the task only. */
async function tell(
  app: Host,
  id: number,
  who: string,
  send: (
    notifications: Parameters<typeof notifyTaskAssigned>[0],
  ) => Promise<void>,
): Promise<void> {
  if (!app.container.has(notificationServiceToken)) return;
  try {
    await send(app.container.resolve(notificationServiceToken));
  } catch {
    if (app.container.has(loggingToken))
      app.container
        .resolve(loggingToken)
        .getLogger('edu-viec')
        .warn(`Task ${id} was saved, but its ${who} could not be notified.`);
  }
}

export function tellAssignee(
  app: Host,
  task: {
    readonly id: number;
    readonly to: string;
    readonly hanXuLy: string | null;
  },
): Promise<void> {
  return tell(app, task.id, 'assignee', (notifications) =>
    notifyTaskAssigned(notifications, task),
  );
}

export function tellCreator(
  app: Host,
  task: { readonly id: number; readonly to: string; readonly xongLuc: Date },
): Promise<void> {
  return tell(app, task.id, 'creator', (notifications) =>
    notifyTaskDone(notifications, task),
  );
}
