import { fileURLToPath } from 'node:url';

import apiKeys, { apiKey } from '@nocobase/app-plugin-api-keys/server';
import authentication, {
  defineAuthConfig,
} from '@nocobase/app-plugin-authentication/server';
import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import authorization, {
  authorizationToken,
} from '@nocobase/app-plugin-authorization/server';
import users from '@nocobase/app-plugin-users/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  AppConfig,
  defaultAppConfigs,
  defineAppConfig,
  type AppIdentityConfig,
} from '@nocobase/app-server/config';
import { defineAppDatabaseConfig } from '@nocobase/app-server/database';
import { defineServerPlugins } from '@nocobase/app-server/plugins';
import {
  defineAppRuntime,
  type AppRuntimeDefinition,
} from '@nocobase/app-server/runtime';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import mcpServer from '../../../../server/index.js';

class TestDemoAuthzProvider extends ServiceProvider<AppPluginApplication> {
  readonly name = 'test-demo-authz';

  override async boot(): Promise<void> {
    const database = this.app.container.resolve(databaseManagerToken);
    const migrator = database.createMigrator({
      sources: [
        {
          packageName: '@example/mcp-server-test-app',
          directory: fileURLToPath(
            new URL('../database/migrations', import.meta.url),
          ),
        },
      ],
    });
    await migrator.latest();

    const authz = this.app.container.resolve(authorizationToken);
    authz.database.collections.add({
      name: 'mcpDemoItems',
      title: 'Demo Items',
    });
  }
}

const runtime: AppRuntimeDefinition = defineAppRuntime({
  createAppConfig(context) {
    const config = new AppConfig();
    const configPath =
      context.configPath ?? context.environment.APP_CONFIG_FILE;
    if (configPath) config.loadFile(context.paths.root(configPath));
    return config;
  },
  defaultConfigs: defaultAppConfigs({
    app: defineAppConfig<AppIdentityConfig>({
      defaults: {
        name: 'main',
        publicBasePath: '/main',
        internalBasePath: '',
        publicApiUrl: '/main/api',
        publicOrigin: 'http://localhost',
      },
    }),
    auth: defineAuthConfig({
      defaults: {
        secret: 'mcp-server-test-secret-at-least-32-characters',
        trustedOrigins: ['http://localhost'],
        plugins: [apiKey()],
        emailAndPassword: { enabled: true, autoSignIn: true },
        session: { storeSessionInDatabase: true },
      },
    }),
    users: defineAppConfig({
      defaults: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    }),
    caching: defineAppConfig({
      defaults: {
        default: 'memory',
        providers: { memory: { driver: 'memory' } },
      },
    }),
    snowflake: defineAppConfig({ defaults: { workerId: 1 } }),
    database: defineAppDatabaseConfig(() => ({
      default: 'main',
      connections: {},
    })),
  }),
  plugins: defineServerPlugins([
    authentication,
    authorization,
    users,
    apiKeys,
    mcpServer,
  ]),
  serviceProviders: [TestDemoAuthzProvider],
  routes: [],
});

export default runtime;
