import { ApiClientError } from '@nocobase/app-client';

/** Why the parent portal answered no: the same on `/ph` and on the page of a child. */
export type PortalRefusal =
  'off' | 'unavailable' | 'signedOut' | 'limited' | 'noChild' | 'failed';

/** What a refusal means: a dead link, no session, too many tries, no such child, or no such paths at all (portal off). */
export function portalRefusal(error: unknown): PortalRefusal {
  const { status, reason } = (error instanceof ApiClientError ? error : {}) as {
    status?: number;
    reason?: string;
  };
  // A token mangled so badly that the request itself is refused is a dead link too.
  if (reason === 'EDU_PORTAL_LINK_UNAVAILABLE' || status === 400)
    return 'unavailable';
  if (reason === 'EDU_PORTAL_CHILD_NOT_FOUND') return 'noChild';
  if (status === 401) return 'signedOut';
  if (status === 429) return 'limited';
  if (status === 404) return 'off';
  return 'failed';
}

/** The sentence of each refusal; `off` shows nothing, the page goes where an unknown address goes. */
export const PORTAL_MESSAGE_KEYS = {
  off: 'edu.ph.failed',
  unavailable: 'edu.errors.EDU_PORTAL_LINK_UNAVAILABLE',
  signedOut: 'edu.ph.signedOut',
  limited: 'edu.errors.EDU_PORTAL_RATE_LIMITED',
  noChild: 'edu.errors.EDU_PORTAL_CHILD_NOT_FOUND',
  failed: 'edu.ph.failed',
} as const;
