import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

import { operationKey, post, useErrorMessage, useRequest } from '../edu/kit.js';

interface Parent {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly soDienThoai: string;
  readonly zalo: string | null;
  readonly soCon: number;
}

interface Decision {
  readonly id: number;
  readonly loai: 'gop' | 'khong_trung';
  readonly giu: { readonly id: number; readonly ma: string | null };
  readonly bo: { readonly id: number; readonly ma: string | null };
  readonly createdAt: string;
}

interface Candidates {
  /** False until the deployment turns merging on (`EDU_PARENT_MERGE`), after the last Lark import. */
  readonly batGop: boolean;
  readonly tongNhom: number;
  readonly nhom: readonly { readonly phuHuynh: readonly Parent[] }[];
  readonly lichSu: readonly Decision[];
}

interface Preview {
  readonly giu: Parent;
  readonly bo: Parent;
  readonly thayDoi: Readonly<Record<string, number>>;
  readonly phienBan: string;
}

/** The counts a preview shows, in this order. */
const CHANGES = [
  'lienKetChuyen',
  'lienKetBoTrung',
  'tuongTac',
  'phanAnh',
  'lienHe',
  'dongYTheoChuoi',
] as const;

/**
 * "Gộp trùng phụ huynh" (`/settings/gop-trung`, D2-05): the administrator sees the parents that share a phone or Zalo
 * number, picks the one to keep, previews what a merge moves, and confirms twice (the preview, then the code of the parent
 * that goes). A pair that is two families is marked so and not proposed again. The server decides everything
 * (`edu.gopTrung`).
 */
export default function GopTrungPage(): ReactElement {
  const { t } = useTranslation();
  const { can: canMerge } = useCan({
    resource: { type: 'composite', id: 'edu.gopTrung' },
    action: 'merge',
  });
  const list = useRequest<Candidates>('/gopTrung/danhSach', {});
  const [done, setDone] = useState<string>();
  const data = list.result.state === 'ready' ? list.result.data : undefined;
  const finished = (message: string) => {
    setDone(message);
    list.reload();
  };
  return (
    <PageContainer className='mx-auto max-w-4xl space-y-6'>
      <PageHeader
        title={t('edu.gopTrung.title')}
        description={t('edu.gopTrung.description')}
      />
      {list.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.gopTrung.loadError')}
        </p>
      ) : null}
      {done ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {done}
        </p>
      ) : null}
      {data && !data.batGop ? (
        <p role='note' className='rounded-lg border p-3 text-sm'>
          {t('edu.gopTrung.disabled')}
        </p>
      ) : null}
      {data ? (
        <p className='text-sm text-muted-foreground'>
          {data.tongNhom === 0
            ? t('edu.gopTrung.none')
            : t('edu.gopTrung.count', { count: data.tongNhom })}
        </p>
      ) : null}
      {data?.nhom.map((group) => (
        <GroupCard
          key={group.phuHuynh.map((p) => p.id).join('-')}
          parents={group.phuHuynh}
          canMerge={canMerge && data.batGop}
          onDone={finished}
        />
      ))}
      {data && data.lichSu.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('edu.gopTrung.history')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className='flex flex-col gap-1 text-sm'>
              {data.lichSu.map((row) => (
                <li key={row.id}>
                  {t(`edu.gopTrung.decision.${row.loai}`, {
                    kept: row.giu.ma ?? `#${row.giu.id}`,
                    other: row.bo.ma ?? `#${row.bo.id}`,
                  })}{' '}
                  <span className='text-muted-foreground'>
                    {String(row.createdAt).slice(0, 10)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </PageContainer>
  );
}

function GroupCard(props: {
  readonly parents: readonly Parent[];
  readonly canMerge: boolean;
  readonly onDone: (message: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  // The parent with the most children is kept by default (then the oldest).
  const [keptId, setKeptId] = useState(
    () =>
      [...props.parents].sort((a, b) => b.soCon - a.soCon || a.id - b.id)[0]
        ?.id ?? 0,
  );
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const kept = props.parents.find((p) => p.id === keptId);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {t('edu.gopTrung.group', { count: props.parents.length })}
        </CardTitle>
        <CardDescription>{t('edu.gopTrung.groupHint')}</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-3'>
        <fieldset className='flex flex-col gap-2'>
          <legend className='sr-only'>{t('edu.gopTrung.keep')}</legend>
          {props.parents.map((parent) => (
            <div
              key={parent.id}
              className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm'
            >
              <label className='flex items-center gap-2'>
                <input
                  type='radio'
                  name={`giu-${props.parents[0]?.id ?? 0}`}
                  checked={parent.id === keptId}
                  onChange={() => setKeptId(parent.id)}
                />
                <span className='font-medium'>{parent.ma}</span>
                <span>{parent.hoTen}</span>
                <span className='text-muted-foreground'>
                  {parent.soDienThoai}
                  {parent.zalo ? ` · Zalo ${parent.zalo}` : ''}
                </span>
                <span className='text-muted-foreground'>
                  {t('edu.gopTrung.children', { count: parent.soCon })}
                </span>
              </label>
              {parent.id === keptId ? (
                <span className='text-xs text-muted-foreground'>
                  {t('edu.gopTrung.keep')}
                </span>
              ) : props.canMerge && kept ? (
                <div className='flex flex-wrap gap-2'>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const response = await api.request<{ data: Preview }>({
                          path: '/gopTrung/xemTruoc',
                          method: 'POST',
                          json: { giuId: kept.id, boId: parent.id },
                        });
                        setPreview(response.data);
                      })
                    }
                  >
                    {t('edu.gopTrung.previewButton', { code: kept.ma })}
                  </Button>
                  <Button
                    size='sm'
                    variant='ghost'
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await post(api, '/gopTrung/khongTrung', {
                          giuId: kept.id,
                          boId: parent.id,
                        });
                        props.onDone(
                          t('edu.gopTrung.markedNotDuplicate', {
                            kept: kept.ma,
                            other: parent.ma,
                          }),
                        );
                      })
                    }
                  >
                    {t('edu.gopTrung.notDuplicate')}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </fieldset>
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
      </CardContent>
      {preview ? (
        <MergeDialog
          preview={preview}
          onClose={() => setPreview(undefined)}
          onDone={(text) => {
            setPreview(undefined);
            props.onDone(text);
          }}
        />
      ) : null}
    </Card>
  );
}

/** The two confirmations: read what moves and continue, then type the code of the parent that goes. */
function MergeDialog(props: {
  readonly preview: Preview;
  readonly onClose: () => void;
  readonly onDone: (message: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { preview } = props;
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const matches = typed.trim().toUpperCase() === preview.bo.ma.toUpperCase();
  // One key for this dialog: pressing Merge again after a lost answer repeats the same merge, never a second one.
  const key = useRef<string>(undefined);

  const merge = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: '/gopTrung/gop',
        method: 'POST',
        headers: { 'Idempotency-Key': (key.current ??= operationKey()) },
        json: {
          giuId: preview.giu.id,
          boId: preview.bo.id,
          phienBan: preview.phienBan,
          xacNhanMa: typed.trim(),
        },
      });
      props.onDone(
        t('edu.gopTrung.merged', {
          kept: preview.giu.ma,
          other: preview.bo.ma,
        }),
      );
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : props.onClose())}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>
            {t('edu.gopTrung.dialogTitle', {
              other: preview.bo.ma,
              kept: preview.giu.ma,
            })}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? t('edu.gopTrung.step1')
              : t('edu.gopTrung.step2', { code: preview.bo.ma })}
          </DialogDescription>
        </DialogHeader>
        {step === 1 ? (
          <ul className='flex list-disc flex-col gap-1 pl-5 text-sm'>
            {CHANGES.map((key) => (
              <li key={key}>
                {t(`edu.gopTrung.change.${key}`, {
                  count: preview.thayDoi[key] ?? 0,
                })}
              </li>
            ))}
            <li>
              {t('edu.gopTrung.change.tombstone', { code: preview.bo.ma })}
            </li>
          </ul>
        ) : (
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='gop-trung-ma'>
              {t('edu.gopTrung.typeCode', { code: preview.bo.ma })}
            </Label>
            <Input
              id='gop-trung-ma'
              autoComplete='off'
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
        )}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant='outline' disabled={busy} onClick={props.onClose}>
            {t('edu.common.cancel')}
          </Button>
          {step === 1 ? (
            <Button onClick={() => setStep(2)}>
              {t('edu.gopTrung.continue')}
            </Button>
          ) : (
            <Button
              variant='destructive'
              disabled={busy || !matches}
              onClick={() => void merge()}
            >
              {t('edu.gopTrung.confirm')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
