import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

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
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import { Switch } from '#components/ui/switch';

import {
  NHAC_MOC_MAX_NGAY,
  NHAC_MOC_MAX_SO,
  parseMoc,
} from '../../../shared/edu-luat-nhac.js';
import { post, useErrorMessage, useRequest } from '../edu/kit.js';

interface Rule {
  readonly loai: string;
  readonly batDat: boolean;
  readonly mocNgay: readonly number[];
  readonly coMoc: boolean;
  readonly nguoiNhan: readonly string[];
  /** False when the message goes to the coach it is about. */
  readonly coNguoiNhan?: boolean;
  readonly macDinh: boolean;
}

interface RuleList {
  readonly rows: readonly Rule[];
  readonly nguoiNhanChoPhep: readonly string[];
}

interface Preview {
  readonly slots: readonly {
    readonly moc: number;
    readonly branches: readonly {
      readonly coSoId: number;
      readonly coSo: string;
      readonly count: number;
    }[];
  }[];
}

/**
 * "Nhắc việc" (`/settings/nhac-viec`, D2-08): the administrator turns each reminder on or off, picks the days before the
 * due day and who is told, and previews the counts a rule would send today. Nothing here is a name or a phone: a
 * reminder carries counts only.
 */
export default function NhacViecPage(): ReactElement {
  const { t } = useTranslation();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.luatNhac' },
    action: 'manage',
  });
  const list = useRequest<RuleList>('/luatNhac/danhSach', {});
  const data = list.result.state === 'ready' ? list.result.data : undefined;
  return (
    <PageContainer className='mx-auto max-w-4xl space-y-6'>
      <PageHeader
        title={t('edu.nhacViec.title')}
        description={t('edu.nhacViec.description')}
      />
      {list.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.nhacViec.loadError')}
        </p>
      ) : null}
      {data?.rows.map((rule) => (
        <RuleCard
          key={rule.loai}
          rule={rule}
          allowed={data.nguoiNhanChoPhep}
          canManage={canManage}
          onSaved={list.reload}
        />
      ))}
    </PageContainer>
  );
}

function RuleCard(props: {
  readonly rule: Rule;
  readonly allowed: readonly string[];
  readonly canManage: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { rule } = props;
  const [on, setOn] = useState(rule.batDat);
  const [days, setDays] = useState(rule.mocNgay.join(','));
  const [people, setPeople] = useState<readonly string[]>(rule.nguoiNhan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<Preview>();

  const parsed = rule.coMoc ? parseMoc(days) : [0];
  const choosesPeople = rule.coNguoiNhan !== false;
  const valid = parsed.length > 0 && (!choosesPeople || people.length > 0);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(undefined);
    setSaved(false);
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
        <div className='flex items-start justify-between gap-3'>
          <div>
            <CardTitle>{t(`edu.nhacViec.loai.${rule.loai}.title`)}</CardTitle>
            <CardDescription>
              {t(`edu.nhacViec.loai.${rule.loai}.hint`)}
              {rule.macDinh ? ` ${t('edu.nhacViec.isDefault')}` : ''}
            </CardDescription>
          </div>
          <div className='flex items-center gap-2'>
            <Label htmlFor={`nv-bat-${rule.loai}`}>
              {t('edu.nhacViec.on')}
            </Label>
            <Switch
              id={`nv-bat-${rule.loai}`}
              checked={on}
              disabled={!props.canManage}
              onCheckedChange={setOn}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {rule.coMoc ? (
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor={`nv-moc-${rule.loai}`}>
              {t('edu.nhacViec.days')}
            </Label>
            <Input
              id={`nv-moc-${rule.loai}`}
              value={days}
              disabled={!props.canManage}
              onChange={(event) => setDays(event.target.value)}
            />
            <p className='text-xs text-muted-foreground'>
              {t('edu.nhacViec.daysHint', {
                max: NHAC_MOC_MAX_NGAY,
                count: NHAC_MOC_MAX_SO,
              })}
            </p>
          </div>
        ) : null}
        <fieldset
          className={choosesPeople ? 'flex flex-col gap-1.5' : 'hidden'}
          disabled={!choosesPeople}
        >
          <legend className='text-sm font-medium'>
            {t('edu.nhacViec.recipients')}
          </legend>
          <div className='flex flex-wrap gap-4'>
            {props.allowed.map((key) => (
              <label key={key} className='flex items-center gap-2 text-sm'>
                <input
                  type='checkbox'
                  checked={people.includes(key)}
                  disabled={!props.canManage}
                  onChange={(event) =>
                    setPeople((current) =>
                      event.target.checked
                        ? [...current, key]
                        : current.filter((item) => item !== key),
                    )
                  }
                />
                {t(`edu.nhacViec.who.${key}`)}
              </label>
            ))}
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('edu.nhacViec.recipientsHint')}
          </p>
        </fieldset>
        {preview ? (
          <div className='rounded-lg border p-3 text-sm'>
            <p className='font-medium'>{t('edu.nhacViec.previewTitle')}</p>
            {preview.slots.map((slot) => (
              <p key={slot.moc}>
                {slot.moc === 0
                  ? t('edu.nhacViec.previewToday')
                  : t('edu.nhacViec.previewIn', { count: slot.moc })}
                {': '}
                {slot.branches.length === 0
                  ? t('edu.nhacViec.previewNone')
                  : slot.branches
                      .map((branch) => `${branch.coSo} (${branch.count})`)
                      .join(', ')}
              </p>
            ))}
          </div>
        ) : null}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.nhacViec.saved')}
          </p>
        ) : null}
        <div className='flex flex-wrap gap-2'>
          <Button
            variant='outline'
            disabled={busy || !valid}
            onClick={() =>
              void run(async () => {
                const response = await api.request<{ data: Preview }>({
                  path: '/luatNhac/xemTruoc',
                  method: 'POST',
                  json: { loai: rule.loai, mocNgay: parsed },
                });
                setPreview(response.data);
              })
            }
          >
            {t('edu.nhacViec.preview')}
          </Button>
          {props.canManage ? (
            <Button
              disabled={busy || !valid}
              onClick={() =>
                void run(async () => {
                  await post(api, '/luatNhac/luu', {
                    loai: rule.loai,
                    batDat: on,
                    mocNgay: parsed,
                    nguoiNhan: people,
                  });
                  setSaved(true);
                  props.onSaved();
                })
              }
            >
              {busy ? t('edu.common.saving') : t('edu.common.save')}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
