import { ApiClientError, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';

import type { PublicCertificate } from '../../shared/edu-chung-nhan.js';
import { formatDayVn } from './edu/format.js';
import { TextField } from './edu/form-parts.js';

type Answer =
  | { readonly state: 'asking' }
  | { readonly state: 'form' }
  | { readonly state: 'off' }
  | { readonly state: 'notFound' | 'limited' | 'failed' }
  | { readonly state: 'found'; readonly data: PublicCertificate };

/** What a refusal means: an unknown code, too many tries, no such path at all (the lookup is off), or a failure. */
function refusal(error: unknown): Answer {
  const { status, reason } = (error instanceof ApiClientError ? error : {}) as {
    status?: number;
    reason?: string;
  };
  // A code mangled so badly that the request itself is refused is an unknown code too.
  if (reason === 'EDU_CERT_NOT_FOUND' || status === 400)
    return { state: 'notFound' };
  if (status === 429) return { state: 'limited' };
  if (status === 404) return { state: 'off' };
  return { state: 'failed' };
}

const MESSAGE_KEYS = {
  notFound: 'edu.errors.EDU_CERT_NOT_FOUND',
  limited: 'edu.errors.EDU_CERT_RATE_LIMITED',
  failed: 'edu.xacThuc.failed',
} as const;

/** The code of the address: after `#` (the QR of a certificate), or `?ma=`. */
function codeOfAddress(hash: string, search: string): string {
  const fragment = hash.replace(/^#/u, '');
  let code = fragment || (new URLSearchParams(search).get('ma') ?? '');
  try {
    code = decodeURIComponent(code);
  } catch {
    // A broken address: asked as it is, and answered "not found".
  }
  return code.trim().slice(0, 200);
}

/**
 * `/xac-thuc`: the public lookup of a level-up certificate (D4-06), where the QR printed on it leads. No account. It
 * shows the abbreviated name, the levels, the dates and whether the certificate still stands, and loads nothing from
 * another site. While the server has the lookup off (`EDU_CERT_PUBLIC_PAGE`) the page goes where any unknown address
 * goes.
 */
export default function CertificateLookupPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { hash, search } = useLocation();
  const addressed = codeOfAddress(hash, search);
  const [typed, setTyped] = useState(addressed);
  const [asked, setAsked] = useState({ code: addressed, turn: 0 });
  const [seen, setSeen] = useState(addressed);
  // Another certificate scanned while this page is open.
  if (addressed !== seen) {
    setSeen(addressed);
    if (addressed) {
      setTyped(addressed);
      setAsked((last) => ({ code: addressed, turn: last.turn + 1 }));
    }
  }
  const key = `${asked.turn}:${asked.code}`;
  const [done, setDone] = useState<{ key: string; value: Answer }>();

  useEffect(() => {
    let live = true;
    const ask = async (): Promise<Answer> => {
      if (!asked.code) {
        // Only to learn whether the page exists.
        await api.request({ path: 'chungNhan/traCuu', method: 'GET' });
        return { state: 'form' };
      }
      const body = await api.request<{ data: PublicCertificate }>({
        path: 'chungNhan/traCuu',
        method: 'POST',
        json: { ma: asked.code },
      });
      return { state: 'found', data: body.data };
    };
    void ask()
      .catch(refusal)
      .then((value) => {
        if (live) setDone({ key, value });
      });
    return () => {
      live = false;
    };
  }, [api, asked.code, key]);

  const answer: Answer = done?.key === key ? done.value : { state: 'asking' };
  if (answer.state === 'off') return <Navigate to='/' replace />;

  return (
    <main className='min-h-svh bg-background text-foreground'>
      <div className='mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6'>
        <h1 className='text-xl font-semibold'>{t('edu.xacThuc.title')}</h1>
        <p className='text-sm text-muted-foreground'>{t('edu.xacThuc.hint')}</p>
        <FeedbackForm
          className='flex flex-col gap-3'
          onSubmit={(event) => {
            event.preventDefault();
            const code = typed.trim();
            if (code) setAsked((last) => ({ code, turn: last.turn + 1 }));
          }}
        >
          <TextField
            id='ma-chung-nhan'
            label={t('edu.xacThuc.code')}
            value={typed}
            onChange={setTyped}
            required
          />
          <Button type='submit' disabled={answer.state === 'asking'}>
            {t('edu.xacThuc.check')}
          </Button>
        </FeedbackForm>

        {answer.state === 'asking' ? (
          <p role='status' className='text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : answer.state === 'found' ? (
          <Certificate data={answer.data} />
        ) : answer.state === 'form' ? null : (
          <p role='alert' className='font-medium text-destructive'>
            {t(MESSAGE_KEYS[answer.state])}
          </p>
        )}
      </div>
    </main>
  );
}

function Certificate({
  data,
}: {
  readonly data: PublicCertificate;
}): ReactElement {
  const { t } = useTranslation();
  const valid = data.trangThai === 'hieu_luc';
  const to = t(`edu.level.${data.denCap}`);
  const rows = [
    [t('edu.xacThuc.name'), data.ten],
    [
      t('edu.xacThuc.levels'),
      data.tuCap ? `${t(`edu.level.${data.tuCap}`)} → ${to}` : to,
    ],
    [t('edu.xacThuc.levelUpOn'), formatDayVn(data.ngayLenCap)],
    [t('edu.xacThuc.issuedOn'), formatDayVn(data.ngayCap)],
    [t('edu.xacThuc.code'), data.ma],
  ];
  return (
    <section className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground'>
      <p
        role='status'
        className={`text-base font-semibold ${valid ? '' : 'text-destructive'}`}
      >
        {t(valid ? 'edu.xacThuc.valid' : 'edu.xacThuc.revoked')}
      </p>
      <dl className='flex flex-col gap-2 text-sm'>
        {rows.map(([label, value]) => (
          <div key={label} className='flex justify-between gap-3'>
            <dt className='text-muted-foreground'>{label}</dt>
            <dd className='text-right font-medium break-words'>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
