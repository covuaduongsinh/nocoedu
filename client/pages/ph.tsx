import { ApiClientError, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

import { Button } from '#components/ui/button';

import { formatDayVn } from './edu/format.js';

interface Overview {
  readonly con: readonly {
    readonly id: number;
    readonly ten: string;
    readonly lop: string | null;
  }[];
  readonly hetHan: string;
}

type Loaded =
  | { readonly state: 'loading' }
  | { readonly state: 'off' }
  | { readonly state: 'unavailable' }
  | { readonly state: 'signedOut' }
  | { readonly state: 'limited' }
  | { readonly state: 'failed' }
  | { readonly state: 'ready'; readonly data: Overview };

/** What a refusal means: a dead link, no session, too many tries, or no such paths at all (the portal is off). */
function stateOf(error: unknown): Loaded {
  const { status, reason } = (error instanceof ApiClientError ? error : {}) as {
    status?: number;
    reason?: string;
  };
  // A token mangled so badly that the request itself is refused is a dead link too.
  if (reason === 'EDU_PORTAL_LINK_UNAVAILABLE' || status === 400)
    return { state: 'unavailable' };
  if (status === 401) return { state: 'signedOut' };
  if (status === 429) return { state: 'limited' };
  if (status === 404) return { state: 'off' };
  return { state: 'failed' };
}

const MESSAGE_KEYS = {
  unavailable: 'edu.errors.EDU_PORTAL_LINK_UNAVAILABLE',
  signedOut: 'edu.ph.signedOut',
  limited: 'edu.errors.EDU_PORTAL_RATE_LIMITED',
  failed: 'edu.ph.failed',
} as const;

/**
 * `/ph#<token>`: the parent portal (D4-01b). No account: the private link is the key. The token is read from the address
 * fragment, which never reaches a server, and taken out of the address bar at once so it does not stay in the history,
 * in a shared screenshot or in a copied address; it is sent once, in the body of `moLink`, and from then on the browser
 * holds the session cookie. Nothing is kept in browser storage, and the page loads nothing from another site. While the
 * server has the portal off the page goes where any unknown address goes.
 */
export default function ParentPortalPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { hash } = useLocation();
  const [token, setToken] = useState(() => hash.replace(/^#/u, ''));
  const [seenHash, setSeenHash] = useState(hash);
  // Another link pasted over this page.
  if (hash !== seenHash) {
    setSeenHash(hash);
    if (hash.length > 1) setToken(hash.slice(1));
  }
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!window.location.hash) return;
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}`,
    );
  }, [hash]);

  useEffect(() => {
    let live = true;
    const open = async (): Promise<Loaded> => {
      if (token)
        await api.request({
          path: 'congPhuHuynh/moLink',
          method: 'POST',
          json: { token },
        });
      const body = await api.request<{ data: Overview }>({
        path: 'congPhuHuynh/tongQuan',
        method: 'POST',
        json: {},
      });
      return { state: 'ready', data: body.data };
    };
    void open()
      .catch(stateOf)
      .then((next) => {
        if (live) setLoaded(next);
      });
    return () => {
      live = false;
    };
  }, [api, token, version]);

  if (loaded.state === 'off') return <Navigate to='/' replace />;

  const signOut = async (): Promise<void> => {
    setLeaving(true);
    try {
      await api.request({
        path: 'congPhuHuynh/dangXuat',
        method: 'POST',
        json: {},
      });
      setLoaded({ state: 'signedOut' });
    } catch (error) {
      setLoaded(stateOf(error));
    } finally {
      setLeaving(false);
    }
  };

  return (
    <main className='min-h-svh bg-background text-foreground'>
      <div className='mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6'>
        <h1 className='text-xl font-semibold'>{t('edu.ph.title')}</h1>

        {loaded.state === 'loading' ? (
          <p role='status' className='text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : loaded.state === 'ready' ? (
          <>
            {loaded.data.con.length ? (
              <section className='flex flex-col gap-2'>
                <h2 className='text-sm font-medium text-muted-foreground'>
                  {t('edu.ph.children')}
                </h2>
                <ul className='flex flex-col gap-2'>
                  {loaded.data.con.map((child) => (
                    <li
                      key={child.id}
                      className='flex flex-col gap-1 rounded-lg border bg-card p-4 text-card-foreground'
                    >
                      <span className='text-base font-medium break-words'>
                        {child.ten}
                      </span>
                      <span className='text-sm text-muted-foreground'>
                        {child.lop
                          ? t('edu.ph.class', { name: child.lop })
                          : t('edu.ph.noClass')}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p>{t('edu.ph.noChildren')}</p>
            )}
            <p className='text-sm text-muted-foreground'>
              {t('edu.ph.until', {
                day: formatDayVn(loaded.data.hetHan),
              })}
            </p>
            <p className='text-sm text-muted-foreground'>
              {t('edu.ph.private')}
            </p>
            <Button
              variant='outline'
              size='lg'
              disabled={leaving}
              onClick={() => void signOut()}
            >
              {t('edu.ph.signOut')}
            </Button>
          </>
        ) : (
          <>
            <p role='alert'>{t(MESSAGE_KEYS[loaded.state])}</p>
            {loaded.state === 'failed' || loaded.state === 'limited' ? (
              <Button
                variant='outline'
                size='lg'
                onClick={() => {
                  setLoaded({ state: 'loading' });
                  setVersion((value) => value + 1);
                }}
              >
                {t('edu.common.retry')}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
