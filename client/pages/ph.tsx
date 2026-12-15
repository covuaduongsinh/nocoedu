import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

import {
  PORTAL_MESSAGE_KEYS,
  portalRefusal,
  type PortalRefusal,
} from './edu/cong-phu-huynh/portal-refusal.js';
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
  | { readonly state: PortalRefusal }
  | { readonly state: 'ready'; readonly data: Overview };

/**
 * `/ph#<token>`: the parent portal (D4-01b). No account: the private link is the key. The token is read from the address
 * fragment, which never reaches a server, and taken out of the address bar at once so it does not stay in the history,
 * in a shared screenshot or in a copied address; it is sent once, in the body of `moLink`, and from then on the browser
 * holds the session cookie. Where the link is not open yet, the parent first gives the last four digits of their
 * phone number (V-18), so a link that was passed on opens nothing by itself. Nothing is kept in browser storage, and the page loads nothing from another site. While the
 * server has the portal off the page goes where any unknown address goes.
 */
export default function ParentPortalPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { hash } = useLocation();
  const [token, setToken] = useState(() => hash.replace(/^#/u, ''));
  const [seenHash, setSeenHash] = useState(hash);
  const [typed, setTyped] = useState('');
  const [digits, setDigits] = useState('');
  // Another link pasted over this page.
  if (hash !== seenHash) {
    setSeenHash(hash);
    if (hash.length > 1) {
      setToken(hash.slice(1));
      setTyped('');
      setDigits('');
    }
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
          json: digits ? { token, bonSo: digits } : { token },
        });
      const body = await api.request<{ data: Overview }>({
        path: 'congPhuHuynh/tongQuan',
        method: 'POST',
        json: {},
      });
      return { state: 'ready', data: body.data };
    };
    void open()
      .catch((error: unknown): Loaded => ({ state: portalRefusal(error) }))
      .then((next) => {
        if (live) setLoaded(next);
      });
    return () => {
      live = false;
    };
  }, [api, token, digits, version]);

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
      setLoaded({ state: portalRefusal(error) });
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
                    // ui-component-exception: Public parent portal: the parent's children as navigation links, not a record table
                    <li key={child.id}>
                      <Link
                        to={`/ph/hoc-vien/${child.id}`}
                        className='flex flex-col gap-1 rounded-lg border bg-card p-4 text-card-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring'
                      >
                        <span className='text-base font-medium break-words'>
                          {child.ten}
                        </span>
                        <span className='text-sm text-muted-foreground'>
                          {child.lop
                            ? t('edu.ph.class', { name: child.lop })
                            : t('edu.ph.noClass')}
                        </span>
                        <span className='text-sm font-medium underline'>
                          {t('edu.ph.open')}
                        </span>
                      </Link>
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
        ) : loaded.state === 'digits' ||
          loaded.state === 'digitsWrong' ||
          loaded.state === 'digitsLocked' ? (
          <FeedbackForm
            className='flex flex-col gap-3'
            onSubmit={(event) => {
              event.preventDefault();
              setLoaded({ state: 'loading' });
              setDigits(typed);
              setVersion((value) => value + 1);
            }}
          >
            {loaded.state === 'digits' ? null : (
              <p role='alert' className='text-destructive'>
                {t(PORTAL_MESSAGE_KEYS[loaded.state])}
              </p>
            )}
            <Label htmlFor='ph-bon-so'>{t('edu.ph.digits')}</Label>
            <p className='text-sm text-muted-foreground'>
              {t('edu.ph.digitsHint')}
            </p>
            <Input
              id='ph-bon-so'
              inputMode='numeric'
              autoComplete='off'
              maxLength={4}
              value={typed}
              onChange={(event) =>
                setTyped(event.target.value.replace(/\D/gu, ''))
              }
            />
            <Button type='submit' size='lg' disabled={typed.length !== 4}>
              {t('edu.ph.digitsSubmit')}
            </Button>
          </FeedbackForm>
        ) : (
          <>
            <p role='alert'>{t(PORTAL_MESSAGE_KEYS[loaded.state])}</p>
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
