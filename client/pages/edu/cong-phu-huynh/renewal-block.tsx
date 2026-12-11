import { ApiClientError, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import type { ParentRenewal } from '../../../../shared/edu-gia-han.js';
import { formatDayVn } from '../format.js';
import { PORTAL_MESSAGE_KEYS, portalRefusal } from './portal-refusal.js';

/** The refusals of a renewal request that have a sentence of their own. */
const OWN_MESSAGES = {
  EDU_RENEWAL_ALREADY_OPEN: 'edu.errors.EDU_RENEWAL_ALREADY_OPEN',
  EDU_RENEWAL_NOT_DUE: 'edu.errors.EDU_RENEWAL_NOT_DUE',
  EDU_RENEWAL_RECENTLY_ANSWERED: 'edu.errors.EDU_RENEWAL_RECENTLY_ANSWERED',
} as const;

const messageKeyOf = (error: unknown): string =>
  OWN_MESSAGES[
    (error instanceof ApiClientError
      ? (error.reason ?? '')
      : '') as keyof typeof OWN_MESSAGES
  ] ?? PORTAL_MESSAGE_KEYS[portalRefusal(error)];

/**
 * "Ask to continue" on the page of a child in the parent portal (D4-05). Shown only when the child is due or a request
 * is already waiting, and not for a while after the centre answered; otherwise, and when the state cannot be read,
 * nothing at all. No price and no money: the centre contacts the family.
 */
export function ParentRenewalRequest({
  hocVienId,
}: {
  readonly hocVienId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<ParentRenewal>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void api
      .request<{ data: ParentRenewal }>({
        path: 'congPhuHuynh/giaHan/xem',
        method: 'POST',
        json: { hocVienId },
      })
      .then((body) => {
        if (live) setState(body.data);
      })
      .catch(() => {
        if (live) setState(undefined);
      });
    return () => {
      live = false;
    };
  }, [api, hocVienId, version]);

  if (!state || (!state.dangCho && (!state.denHan || state.daTraLoi)))
    return null;

  const send = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const body = await api.request<{ data: ParentRenewal }>({
        path: 'congPhuHuynh/giaHan',
        method: 'POST',
        json: { hocVienId },
      });
      setState(body.data);
    } catch (cause) {
      setError(messageKeyOf(cause));
      // Somebody else of the family sent it, or the balance changed: show how it stands now.
      setVersion((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  const title = t('edu.ph.renewal.title');
  return (
    <section
      aria-label={title}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground'
    >
      <h2 className='text-base font-semibold'>{title}</h2>
      {error ? (
        <p role='alert' className='text-sm font-medium text-destructive'>
          {t(error)}
        </p>
      ) : null}
      {state.dangCho ? (
        <p role='status' className='text-sm font-medium'>
          {t('edu.ph.renewal.sent', { day: formatDayVn(state.dangCho) })}
        </p>
      ) : (
        <>
          <p className='text-sm'>{t('edu.ph.renewal.due')}</p>
          <Button size='lg' disabled={busy} onClick={() => void send()}>
            {t('edu.ph.renewal.send')}
          </Button>
        </>
      )}
    </section>
  );
}
