import path from 'node:path';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { auditServiceToken, type AuditEvent } from '@nocobase/audit';
import { defineStandaloneServer } from '@nocobase/app-server/node';
import {
  resolveAppRuntime,
  startApplicationInScope,
} from '@nocobase/app-server/runtime';
import { createTestApp } from '@nocobase/app-testing/server';
import { expect, it } from 'vitest';

import { createApp } from '../../server/app.js';
import appRuntime from '../../server/runtime.js';
import { post, seedSchool } from '../helpers/edu.js';

it('audits sensitive NocoEdu mutations and redacts parent phone/Zalo fields', async () => {
  const events: AuditEvent[] = [];
  const app = await createTestApp({
    createServer: defineStandaloneServer({
      rootDir: path.resolve(import.meta.dirname, '../..'),
      appRuntime,
      async createServer(scope) {
        const runtime = await resolveAppRuntime(appRuntime, scope);
        const appInstance = createApp(runtime);
        appInstance.container.resolve(auditServiceToken).registerDriver({
          name: 'memory',
          createTransport: () => ({
            write(event) {
              if (event.resource.startsWith('edu')) {
                events.push(event);
              }
            },
          }),
        });
        return startApplicationInScope(scope, appInstance);
      },
    }).create,
    config: {
      app: { publicOrigin: 'http://localhost' },
      audit: {
        enabled: true,
        autoDetect: true,
        captureBody: true,
        transports: { capture: { driver: 'memory' } },
      },
      auth: {
        secret: 'test-auth-secret-at-least-32-characters',
        trustedOrigins: ['http://localhost'],
      },
      users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    },
  });

  try {
    const admin = await signIn(app, DEFAULT_ADMIN_CREDENTIALS);
    const ids = await seedSchool(app.connection, {
      hlvA: admin.user.id,
      hlvB: admin.user.id,
      managerA: admin.user.id,
    });

    const studentRes = await post(admin, '/hocVien/taoMoi', {
      hoTen: 'Học viên Audit Test',
      namSinh: 2016,
      coSoId: ids.coSoA,
      lopId: ids.lopA,
    });
    expect(studentRes.status).toBe(201);
    const studentData = (await studentRes.json()) as {
      data: { id: number; ma: string };
    };

    const parentRes = await post(admin, '/phuHuynh/taoMoi', {
      hocVienId: studentData.data.id,
      hoTen: 'Phụ huynh Audit Test',
      soDienThoai: '0909123456',
      zalo: '0909123456',
      quanHe: 'me',
      lienHeChinh: true,
    });
    expect(parentRes.status).toBe(201);

    const packRes = await post(admin, '/goiHoc/taoMoi', {
      hocVienId: studentData.data.id,
      soBuoi: 12,
      donGia: 200000,
    });
    expect(packRes.status).toBe(201);
    const packData = (await packRes.json()) as { data: { id: number } };

    const payRes = await post(admin, '/thanhToan/ghiNhan', {
      goiHocId: packData.data.id,
      soTien: 2400000,
      hinhThuc: 'chuyen_khoan',
    });
    expect(payRes.status).toBe(201);

    const cellRes = await post(admin, '/hocVien/suaO', {
      id: studentData.data.id,
      field: 'namSinh',
      value: 2015,
    });
    expect(cellRes.status).toBe(200);
    expect(
      events.find((event) => event.action === 'editStudentCell')?.targets,
    ).toEqual([{ collection: 'eduHocVien', key: studentData.data.id }]);

    const createStudentEvent = events.find(
      (event) =>
        event.resource === 'eduHocVien' && event.action === 'createStudent',
    );
    expect(createStudentEvent).toBeDefined();
    expect(createStudentEvent?.outcome).toBe('success');
    expect(createStudentEvent?.targets).toEqual([
      { collection: 'eduHocVien', key: studentData.data.id },
    ]);

    const createParentEvent = events.find(
      (event) =>
        event.resource === 'eduPhuHuynh' && event.action === 'createParent',
    );
    expect(createParentEvent).toBeDefined();
    const rawParentReq = JSON.stringify(createParentEvent?.request ?? {});
    expect(rawParentReq).not.toContain('0909123456');

    const createPackEvent = events.find(
      (event) =>
        event.resource === 'eduGoiHoc' && event.action === 'createPackage',
    );
    expect(createPackEvent).toBeDefined();
    expect(createPackEvent?.targets).toEqual([
      { collection: 'eduGoiHoc', key: packData.data.id },
    ]);

    const recordPayEvent = events.find(
      (event) =>
        event.resource === 'eduThanhToan' && event.action === 'recordPayment',
    );
    expect(recordPayEvent).toBeDefined();
  } finally {
    await app.close();
  }
});
