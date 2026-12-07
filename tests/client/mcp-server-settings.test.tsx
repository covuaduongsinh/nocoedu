import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
  type AuthorizationSnapshot,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import McpServerSettingsPage from '../../client/pages/settings/mcp-server.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let configState: Record<string, unknown>;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions') {
    return { data: permissions };
  }
  if (method === 'GET' && path === 'mcpServer/configuration') {
    return { data: configState };
  }
  if (method === 'PUT' && path === 'mcpServer/configuration') {
    configState = {
      ...configState,
      ...(json as Record<string, unknown>),
      updatedAt: '2026-12-07T06:00:00.000Z',
    };
    return { data: configState };
  }
  if (method === 'GET' && path === 'mcpServer/tools') {
    return {
      data: [
        {
          name: 'nb_query_records',
          source: 'builtin',
          description: 'Query records from a NocoBase 3 collection.',
          readOnly: true,
        },
        {
          name: 'edu_tim_hoc_vien',
          source: 'extension',
          description: 'Tra cứu học viên NocoEdu.',
          readOnly: true,
        },
      ],
      meta: { total: 2 },
    };
  }
  return new Response(null, { status: 404 });
});

async function renderPage() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route
          path='/settings/mcp-server'
          element={<McpServerSettingsPage />}
        />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/settings/mcp-server',
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
      },
    },
  );
}

describe('McpServerSettingsPage', () => {
  beforeEach(() => {
    api.mockClear();
    configState = {
      enabled: true,
      readOnly: true,
      allowCreate: false,
      allowUpdate: false,
      allowDelete: false,
      allowApiCall: true,
      maxPageSize: 50,
      allowedCollections: [],
      blockedCollections: ['apikey', 'session'],
      apiAllowlist: [],
      apiDenylist: ['/api/auth'],
      updatedAt: null,
    };
  });

  it('loads configuration, tools, and allows saving updates when configure is granted', async () => {
    permissions = {
      unrestricted: true,
      permissions: [],
    };
    await renderPage();

    await waitFor(() => {
      expect(screen.getByText('nb_query_records')).toBeInTheDocument();
      expect(screen.getByText('edu_tim_hoc_vien')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    const readOnlySwitch = screen.getByRole('switch', {
      name: /Chế độ chỉ đọc/i,
    });
    await user.click(readOnlySwitch);

    const saveBtn = screen.getByRole('button', { name: /Lưu cấu hình/i });
    expect(saveBtn).toBeEnabled();
    await user.click(saveBtn);

    await waitFor(() => {
      expect(
        screen.getByText('Đã lưu cấu hình MCP Server.'),
      ).toBeInTheDocument();
    });
    expect(configState.readOnly).toBe(false);
  });

  it('shows read-only notice when user lacks configure permission', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'settings', id: 'mcpServer.configuration' },
          actions: ['read'],
        },
      ],
    };
    await renderPage();

    await waitFor(() => {
      expect(
        screen.getByText(/Bạn chỉ có quyền xem cấu hình/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /Lưu cấu hình/i }),
    ).not.toBeInTheDocument();
  });
});
