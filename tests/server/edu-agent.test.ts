import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import type { OnlineAgentToolContext } from '@nocobase/app-plugin-agents/server/online-agent';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { expect } from 'vitest';

import {
  adminSession,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

function fakeToolContext(
  userId: string,
  authorization: OnlineAgentToolContext['authorization'],
): OnlineAgentToolContext {
  return {
    user: { id: userId },
    authorization,
    credentials: { kind: 'session' },
    sessionId: 'test-session',
    signal: new AbortController().signal,
    execution: {
      id: 'exec-1',
      getSandbox: async () => {
        throw new Error('not used');
      },
      readSkill: async () => ({ ok: false, output: 'not used' }),
    },
  };
}

test('edu AI agent registers scoped read-only tools and enforces NocoEdu permissions', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ag-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ag-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ag-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });

  const online = testApp.application.container.resolve(agentsToken).onlineAgent;
  const authz = testApp.application.container.resolve(authorizationToken);

  const mgrContext = authz.for({
    principal: { type: 'user', id: managerA.id },
    subjects: [{ type: 'user', id: managerA.id }],
  });
  const hlvContext = authz.for({
    principal: { type: 'user', id: hlvA.id },
    subjects: [{ type: 'user', id: hlvA.id }],
  });

  const config = await online
    .configuration(
      {
        user: { id: managerA.id },
        authorization: mgrContext,
        credentials: { kind: 'session' },
      },
      'non-existent-session',
    )
    .catch(() => null);
  void config;

  // Bind registered tools for branch manager and coach independently.
  const resolvedManagerConfig = await online.configurator.resolve(
    {
      user: { id: managerA.id },
      authorization: mgrContext,
      credentials: { kind: 'session' },
    },
    { scope: ['edu-tro-ly'] },
  );
  expect(resolvedManagerConfig.tool).toEqual(
    expect.arrayContaining([
      'edu_tim_hoc_vien',
      'edu_tra_cuu_lop',
      'edu_tuyen_sinh_han',
      'edu_can_thu_hoc_phi',
      'edu_bao_cao_tong_hop',
    ]),
  );

  const mgrToolContext = fakeToolContext(managerA.id, mgrContext);
  const hlvToolContext = fakeToolContext(hlvA.id, hlvContext);
  const mgrTools = online.configurator.bind(
    resolvedManagerConfig,
    mgrToolContext,
    testApp.application.container,
  );
  const hlvTools = online.configurator.bind(
    resolvedManagerConfig,
    hlvToolContext,
    testApp.application.container,
  );

  // Branch manager lookup only sees students from coSoA.
  const mgrStudents = (await mgrTools.edu_tim_hoc_vien!.execute!(
    { limit: 20 },
    { toolCallId: 'c1', messages: [], context: mgrToolContext } as never,
  )) as { authorized: boolean; students: { coSoId: number }[] };
  expect(mgrStudents.authorized).toBe(true);
  expect(mgrStudents.students.length).toBeGreaterThan(0);
  expect(mgrStudents.students.every((s) => s.coSoId === ids.coSoA)).toBe(true);

  // Coach cannot view revenue report or admissions contacts.
  const hlvRevenue = (await hlvTools.edu_bao_cao_tong_hop!.execute!(
    { loai: 'doanhThu', maxRows: 20 },
    { toolCallId: 'c2', messages: [], context: hlvToolContext } as never,
  )) as { authorized: boolean };
  expect(hlvRevenue.authorized).toBe(false);

  const hlvAdmissions = (await hlvTools.edu_tuyen_sinh_han!.execute!(
    { chiDenHan: false, limit: 20 },
    { toolCallId: 'c3', messages: [], context: hlvToolContext } as never,
  )) as { authorized: boolean };
  expect(hlvAdmissions.authorized).toBe(false);

  // Coach CAN run headcount report (`siSo`), scoped strictly to their own class.
  const hlvSiSo = (await hlvTools.edu_bao_cao_tong_hop!.execute!(
    { loai: 'siSo', maxRows: 20 },
    { toolCallId: 'c4', messages: [], context: hlvToolContext } as never,
  )) as { authorized: boolean; rows: Record<string, unknown>[] };
  expect(hlvSiSo.authorized).toBe(true);
  expect(hlvSiSo.rows.length).toBeGreaterThan(0);
});
