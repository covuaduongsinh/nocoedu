import { resolveListState, useToaster } from '@nocobase/app-client';
import { formatKeyHint } from '@nocobase/app-plugin-api-keys/client';
import { useAuthenticationClient } from '@nocobase/app-plugin-authentication/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { KeyRound, Plus, ShieldAlert } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';

import { errorCode, keyRows, keyStatus, type KeyRow } from './api-keys.js';
import {
  CreateKeyDialog,
  CreatedKeyDialog,
  RevokeKeyDialog,
} from './dialogs.js';

const STATUS_TONE = {
  active: 'success',
  expired: 'warning',
  disabled: 'neutral',
} as const;

/**
 * Route `/khoa-tich-hop`: the signed-in person's own API keys, through Better Auth's API Key client
 * (`/api/auth/api-key/*`). Those endpoints act only on the caller's keys and refuse a request made with a key, so the
 * page holds no access rule of its own. The full key exists only in the response to `create`: it is held by the
 * "key created" dialog until that closes, and never written to the list, a toast, the URL or the console.
 */
export default function KhoaTichHopPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const client = useAuthenticationClient();
  const toaster = useToaster();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    readonly revision: number;
    readonly keys?: KeyRow[];
    readonly error?: Error;
  }>();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ name: string; secret: string }>();
  const [revoking, setRevoking] = useState<KeyRow>();
  const reload = () => setRevision((current) => current + 1);

  useEffect(() => {
    let cancelled = false;
    // A failed read keeps the keys already shown, so the list reports a failed refresh rather than going blank.
    const failed = (code: string | undefined) =>
      setResult((previous) => ({
        revision,
        ...(previous?.keys ? { keys: previous.keys } : {}),
        error: new Error(code ?? 'LOAD_FAILED'),
      }));
    client.apiKey.list().then(
      (response) => {
        if (cancelled) return;
        if (response.error) failed(errorCode(response.error));
        else setResult({ revision, keys: keyRows(response.data) });
      },
      () => {
        if (!cancelled) failed(undefined);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, revision]);

  const keys = result?.keys;
  const error = result?.error;
  const loading = result?.revision !== revision;
  const rows = keys ?? [];
  const listState = resolveListState(
    { data: keys, error, isPending: loading && !keys },
    rows.length,
  );

  const columns = useMemo<ColumnDef<KeyRow>[]>(() => {
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
    const dateTime = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    return [
      {
        id: 'name',
        header: t('edu.khoaTichHop.col.name'),
        cell: ({ row }) => (
          <span className='font-medium'>{row.original.name ?? '—'}</span>
        ),
      },
      {
        id: 'hint',
        header: t('edu.khoaTichHop.col.hint'),
        cell: ({ row }) => (
          <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-xs'>
            {formatKeyHint(row.original)}
          </code>
        ),
      },
      {
        id: 'status',
        header: t('edu.khoaTichHop.col.status'),
        cell: ({ row }) => {
          const status = keyStatus(row.original);
          return (
            <StatusBadge tone={STATUS_TONE[status]}>
              {t(`edu.khoaTichHop.status.${status}`)}
            </StatusBadge>
          );
        },
      },
      {
        id: 'createdAt',
        header: t('edu.khoaTichHop.col.createdAt'),
        cell: ({ row }) => date.format(new Date(row.original.createdAt)),
      },
      {
        id: 'expiresAt',
        header: t('edu.khoaTichHop.col.expiresAt'),
        cell: ({ row }) =>
          row.original.expiresAt
            ? date.format(new Date(row.original.expiresAt))
            : t('edu.khoaTichHop.never'),
      },
      {
        id: 'lastUsed',
        header: t('edu.khoaTichHop.col.lastUsed'),
        cell: ({ row }) =>
          row.original.lastRequest ? (
            dateTime.format(new Date(row.original.lastRequest))
          ) : (
            <span className='text-muted-foreground'>
              {t('edu.khoaTichHop.notUsed')}
            </span>
          ),
      },
      {
        id: 'actions',
        header: () => (
          <span className='sr-only'>{t('edu.common.actions')}</span>
        ),
        cell: ({ row }) => (
          <RowActions
            label={`${t('edu.khoaTichHop.revoke')}: ${row.original.name ?? ''}`}
            actions={[
              {
                key: 'revoke',
                label: t('edu.khoaTichHop.revoke'),
                destructive: true,
                onClick: () => setRevoking(row.original),
              },
            ]}
          />
        ),
      },
    ];
  }, [locale, t]);

  const createButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus data-icon='inline-start' />
      {t('edu.khoaTichHop.create')}
    </Button>
  );

  return (
    <PageContainer className='mx-auto max-w-6xl space-y-6'>
      <PageHeader
        title={t('edu.khoaTichHop.title')}
        description={t('edu.khoaTichHop.description')}
        actions={createButton}
      />
      <Alert>
        <ShieldAlert />
        <AlertDescription>{t('edu.khoaTichHop.notice')}</AlertDescription>
      </Alert>
      <DataTable<KeyRow>
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        showSelectedCount={false}
        pagination={false}
        loading={loading}
        listState={listState}
        onRetry={reload}
        emptyMessage={t('edu.khoaTichHop.empty')}
        renderCard={(row, card) => (
          <KeyCard row={row.original} actions={card.actions} locale={locale} />
        )}
      />

      <CreateKeyDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(name, secret) => {
          setCreating(false);
          setCreated({ name, secret });
          reload();
        }}
      />
      {created ? (
        <CreatedKeyDialog
          name={created.name}
          secret={created.secret}
          onClose={() => setCreated(undefined)}
        />
      ) : null}
      {revoking ? (
        <RevokeKeyDialog
          row={revoking}
          onClose={() => setRevoking(undefined)}
          onRevoked={() => {
            toaster.show({
              type: 'success',
              title: t('edu.khoaTichHop.revoked', {
                name: revoking.name ?? '',
              }),
            });
            setRevoking(undefined);
            reload();
          }}
          onMissing={() => {
            setRevoking(undefined);
            reload();
          }}
        />
      ) : null}
    </PageContainer>
  );
}

/** One key on a phone: the same fields as a table row, with its revoke action. */
function KeyCard(props: {
  readonly row: KeyRow;
  readonly actions: ReactNode;
  readonly locale: string;
}): ReactElement {
  const { t } = useTranslation();
  const { row } = props;
  const status = keyStatus(row);
  const date = new Intl.DateTimeFormat(props.locale, { dateStyle: 'medium' });
  const dateTime = new Intl.DateTimeFormat(props.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-start justify-between gap-3'>
        <div className='flex min-w-0 items-center gap-2'>
          <KeyRound className='size-4 shrink-0 text-muted-foreground' />
          <span className='truncate font-medium'>{row.name ?? '—'}</span>
        </div>
        <StatusBadge tone={STATUS_TONE[status]} size='sm'>
          {t(`edu.khoaTichHop.status.${status}`)}
        </StatusBadge>
      </div>
      <code className='self-start rounded bg-muted px-1.5 py-0.5 font-mono text-xs'>
        {formatKeyHint(row)}
      </code>
      <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-sm'>
        <dt className='text-muted-foreground'>
          {t('edu.khoaTichHop.col.createdAt')}
        </dt>
        <dd>{date.format(new Date(row.createdAt))}</dd>
        <dt className='text-muted-foreground'>
          {t('edu.khoaTichHop.col.expiresAt')}
        </dt>
        <dd>
          {row.expiresAt
            ? date.format(new Date(row.expiresAt))
            : t('edu.khoaTichHop.never')}
        </dd>
        <dt className='text-muted-foreground'>
          {t('edu.khoaTichHop.col.lastUsed')}
        </dt>
        <dd>
          {row.lastRequest
            ? dateTime.format(new Date(row.lastRequest))
            : t('edu.khoaTichHop.notUsed')}
        </dd>
      </dl>
      <div className='flex justify-end'>{props.actions}</div>
    </div>
  );
}
