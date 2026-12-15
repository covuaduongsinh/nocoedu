import { envStrings, type AppConfigFactory } from '@nocobase/app-server/config';
import { apiKey } from '@nocobase/app-plugin-api-keys/server';
import {
  defineAuthConfig,
  type AuthConfig,
} from '@nocobase/app-plugin-authentication/server';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { bearer, deviceAuthorization, username } from 'better-auth/plugins';

/**
 * The command-line clients that may sign in through the browser (`deviceAuthorization()`): `nocobase-cli`, the id
 * `@nocobase/app-cli-client` sends unless a branded CLI names its own. Add the id of any other CLI that should sign in.
 */
const CLI_CLIENT_IDS: readonly string[] = ['nocobase-cli'];

/**
 * The headers an API key arrives in. Passed to `apiKey()` below and read by the hook, so a renamed header cannot leave
 * the hook checking the old one.
 */
const API_KEY_HEADERS: readonly string[] = ['x-api-key'];

/**
 * Better Auth endpoints no request carrying an API key may reach. `/list-sessions` returns each sign-in session's
 * token, and with `bearer()` below that token replays as `Authorization: Bearer` as the owner's full sign-in session —
 * one that may create keys and change the password. NocoEdu's integration keys (nocofin) carry no scope, so the path is
 * closed here, as `.agents/skills/nocobase-app-plugin-api-keys/SKILL.md` ("What a key can reach") requires. The header
 * is checked rather than the session because this hook runs before the API Key plugin resolves the key. Trusted
 * server calls carry no headers and are not affected.
 */
const PATHS_REFUSED_TO_API_KEYS: readonly string[] = ['/list-sessions'];

const refuseApiKeySessionLeaks = createAuthMiddleware(async (context) => {
  if (!PATHS_REFUSED_TO_API_KEYS.includes(context.path)) return;
  const headers = context.headers;
  if (!headers || !API_KEY_HEADERS.some((name) => headers.get(name))) return;
  throw new APIError('FORBIDDEN', {
    code: 'API_KEY_SESSION_FORBIDDEN',
    message: 'This endpoint takes a signed-in session, not an API key.',
  });
});

// Select a named sender with passwordReset.mailer; defineAuthConfig retains AUTH_EMAIL_* for legacy inline senders.
// Automatic recovery requires passwordReset.enabled: true; leave the switch absent for custom callback compatibility.
const auth: AppConfigFactory<AuthConfig> = defineAuthConfig({
  fields: {
    'passwordReset.mailer': {
      type: 'string',
      references: 'mailers',
      description: 'Name of an application mailer.',
    },
  },
  defaults: {
    plugins: [
      username({ displayUsername: false }),
      apiKey({ apiKeyHeaders: [...API_KEY_HEADERS] }),
      // A CLI signs in through the browser (RFC 8628): it shows a code the person approves on `/device`, below the
      // application's base path, and receives a session token it sends as `Authorization: Bearer` (`bearer()`).
      deviceAuthorization({
        verificationUri: '/device',
        expiresIn: '10m',
        interval: '5s',
        validateClient: (clientId) => CLI_CLIENT_IDS.includes(clientId),
      }),
      bearer(),
    ],
    hooks: { before: refuseApiKeySessionLeaks },
    emailAndPassword: { enabled: true, autoSignIn: true },
    session: { storeSessionInDatabase: true },
    account: { encryptOAuthTokens: true },
  },
  env: {
    // The reverse proxies whose `x-forwarded-for` is believed, so each visitor is counted by their own address. The
    // parent portal does not open in production without it (`server/edu/cong-phu-huynh.ts`).
    AUTH_TRUSTED_PROXIES: envStrings('advanced.ipAddress.trustedProxies', ',', {
      required: false,
      description:
        'Comma-separated IP addresses or CIDR ranges of the reverse proxies in front of the application.',
    }),
  },
});

export default auth;
