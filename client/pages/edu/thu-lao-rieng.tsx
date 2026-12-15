import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Switch } from '#components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, useErrorMessage, useRequest } from './kit.js';

/**
 * The rate of a class and of a session (E-06): the two tiers paid before the profile rate. Reads need `edu.luong`
 * `view` (the administrator and the accountant), writes `edu.luong` `manage` (the administrator). The server decides
 * what is allowed (open month, after the latest, only the latest removed); these screens only send and show a refusal.
 */
type Role = 'chinh' | 'tro_giang';
type Tier = 'buoi' | 'lop' | 'hoSo';

const TIER_TONE = { buoi: 'warning', lop: 'info', hoSo: 'neutral' } as const;

/**
 * The tier a line was paid at; `dayThay` marks a substitute paid the class rate of the main coach because the class's
 * substitute switch is on (E-06 PR2).
 */
export function TierBadge({
  bac,
  dayThay = false,
}: {
  readonly bac: Tier;
  readonly dayThay?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <span className='inline-flex flex-wrap items-center gap-1'>
      <StatusBadge tone={TIER_TONE[bac]}>
        {t(`edu.thuLaoBac.${bac}`)}
      </StatusBadge>
      {dayThay ? (
        <span className='text-xs text-muted-foreground'>
          {t('edu.thuLaoBac.dayThay')}
        </span>
      ) : null}
    </span>
  );
}

function useRoleLabel(): (role: string) => string {
  const { t } = useTranslation();
  return (role) =>
    role === 'tro_giang'
      ? t('edu.hoSoGv.moc.roleAssistant')
      : t('edu.hoSoGv.moc.roleMain');
}

interface ClassRates {
  /** The substitute switch of the class (E-06 PR2): off unless the owner turned it on. */
  readonly dayThayTheoLop: boolean;
  readonly hlv: readonly { userId: string; ten: string }[];
  readonly moc: readonly {
    id: number;
    userId: string;
    ten: string;
    vaiTro: Role;
    ngayApDung: string;
    soTien: number | null;
    nguoiGhi: string;
  }[];
}

/** The class rates of a class: every milestone, a new one, and removing the latest of a coach and role. */
export function ClassRatesPanel({
  lopId,
}: {
  readonly lopId: number;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const roleLabel = useRoleLabel();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'manage',
  });
  const { result, reload } = useRequest<ClassRates>('/thuLaoRieng/lop', {
    lopId,
  });
  const [userId, setUserId] = useState('');
  const [vaiTro, setVaiTro] = useState<Role>('chinh');
  const [ngayApDung, setNgayApDung] = useState('');
  const [soTien, setSoTien] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      reload();
      return true;
    } catch (cause) {
      setError(message(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const moc = result.state === 'ready' ? result.data.moc : [];
  const latest = new Set(
    [
      ...new Map(
        moc.map((row) => [`${row.userId}|${row.vaiTro}`, row.id]),
      ).values(),
    ].map(Number),
  );
  const coaches = result.state === 'ready' ? result.data.hlv : [];
  const substituteOn =
    result.state === 'ready' ? result.data.dayThayTheoLop : false;
  return (
    <section className='flex flex-col gap-3'>
      <div>
        <h2 className='text-lg font-semibold'>{t('edu.thuLaoLop.title')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('edu.thuLaoLop.hint')}
        </p>
      </div>
      {result.state === 'ready' ? (
        <div className='flex items-start gap-3 rounded-md border p-3'>
          <Switch
            id='lop-thu-lao-day-thay'
            aria-label={t('edu.thuLaoLop.dayThay.label')}
            checked={substituteOn}
            disabled={!canManage || busy}
            onCheckedChange={(bat) =>
              void run(() =>
                post(api, '/thuLaoRieng/lop/dayThay', { lopId, bat }),
              )
            }
          />
          <div className='flex flex-col gap-1'>
            <label
              htmlFor='lop-thu-lao-day-thay'
              className='text-sm font-medium'
            >
              {t('edu.thuLaoLop.dayThay.label')}{' '}
              <StatusBadge tone={substituteOn ? 'info' : 'neutral'}>
                {substituteOn
                  ? t('edu.thuLaoLop.dayThay.on')
                  : t('edu.thuLaoLop.dayThay.off')}
              </StatusBadge>
            </label>
            <p className='text-sm text-muted-foreground'>
              {substituteOn
                ? t('edu.thuLaoLop.dayThay.onHint')
                : t('edu.thuLaoLop.dayThay.offHint')}
            </p>
          </div>
        </div>
      ) : null}
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : moc.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.thuLaoLop.empty')}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.thuLaoLop.coach')}</TableHead>
              <TableHead>{t('edu.hoSoGv.moc.role')}</TableHead>
              <TableHead>{t('edu.hoSoGv.moc.from')}</TableHead>
              <TableHead>{t('edu.hoSoGv.moc.amount')}</TableHead>
              <TableHead>{t('edu.hoSoGv.moc.writer')}</TableHead>
              {canManage ? (
                <TableHead>{t('edu.common.actions')}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {moc.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.ten}</TableCell>
                <TableCell>{roleLabel(row.vaiTro)}</TableCell>
                <TableCell>{row.ngayApDung}</TableCell>
                <TableCell>
                  {row.soTien === null
                    ? t('edu.thuLaoLop.ended')
                    : formatMoney(row.soTien)}
                </TableCell>
                <TableCell>{row.nguoiGhi}</TableCell>
                {canManage ? (
                  <TableCell>
                    {latest.has(row.id) ? (
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            post(api, '/thuLaoRieng/lop/go', { id: row.id }),
                          )
                        }
                      >
                        {t('edu.hoSoGv.moc.remove')}
                      </Button>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {canManage && coaches.length > 0 ? (
        <FeedbackForm
          className='grid max-w-md gap-3 border-t pt-3'
          submitting={busy}
          onSubmit={() => {
            const amount = soTien.replace(/\D/gu, '');
            return run(() =>
              post(api, '/thuLaoRieng/lop/them', {
                userId,
                lopId,
                vaiTro,
                ngayApDung,
                soTien: amount === '' ? null : Number(amount),
              }),
            ).then((done) => {
              if (done) {
                setNgayApDung('');
                setSoTien('');
              }
            });
          }}
        >
          <h3 className='text-sm font-semibold'>{t('edu.thuLaoLop.add')}</h3>
          <SelectField
            id='lop-thu-lao-hlv'
            label={t('edu.thuLaoLop.coach')}
            value={userId}
            required
            allowEmpty
            onChange={setUserId}
            options={coaches.map((coach) => ({
              value: coach.userId,
              label: coach.ten,
            }))}
          />
          <SelectField
            id='lop-thu-lao-vai-tro'
            label={t('edu.hoSoGv.moc.role')}
            value={vaiTro}
            required
            onChange={(value) =>
              setVaiTro(value === 'tro_giang' ? 'tro_giang' : 'chinh')
            }
            options={[
              { value: 'chinh', label: t('edu.hoSoGv.moc.roleMain') },
              { value: 'tro_giang', label: t('edu.hoSoGv.moc.roleAssistant') },
            ]}
          />
          <TextField
            id='lop-thu-lao-ngay'
            type='date'
            label={t('edu.hoSoGv.moc.from')}
            hint={t('edu.hoSoGv.moc.fromHint')}
            value={ngayApDung}
            required
            onChange={setNgayApDung}
          />
          <TextField
            id='lop-thu-lao-so-tien'
            type='number'
            min='0'
            label={t('edu.hoSoGv.moc.amount')}
            hint={t('edu.thuLaoLop.amountHint')}
            value={soTien}
            onChange={setSoTien}
          />
          <div>
            <Button type='submit' disabled={busy || userId === ''}>
              {t('edu.hoSoGv.moc.save')}
            </Button>
          </div>
        </FeedbackForm>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
    </section>
  );
}

interface PayLine {
  readonly buoiHocId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly lop: string;
  readonly vaiTro: Role;
  readonly donGia: number;
  readonly bac: Tier;
  readonly dayThay: boolean;
  readonly mucBuoi: { soTien: number; lyDo: string } | null;
}

/**
 * The lines of one coach in a month, each with its rate and tier, and (to the administrator, while the month is open)
 * setting or clearing the rate of one session.
 */
export function PayLinesDialog(props: {
  readonly thang: string;
  readonly userId: string;
  readonly name: string;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const roleLabel = useRoleLabel();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'manage',
  });
  const { result, reload } = useRequest<{
    daKhoa: boolean;
    lines: readonly PayLine[];
  }>('/thuLaoRieng/buoi/dong', { thang: props.thang, userId: props.userId });
  const [setting, setSetting] = useState<PayLine>();
  const [error, setError] = useState<string>();
  const changed = () => {
    reload();
    props.onChanged();
  };
  const open = result.state === 'ready' && !result.data.daKhoa;
  return (
    <Dialog
      open
      onOpenChange={(value) => (value ? undefined : props.onClose())}
    >
      <DialogContent className='max-w-3xl'>
        <DialogHeader>
          <DialogTitle>
            {t('edu.thuLaoBuoi.title', {
              name: props.name,
              month: props.thang,
            })}
          </DialogTitle>
          <DialogDescription>{t('edu.thuLaoBuoi.hint')}</DialogDescription>
        </DialogHeader>
        {result.state === 'loading' ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
        ) : result.data.lines.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            {t('edu.thuLaoBuoi.empty')}
          </p>
        ) : (
          <>
            {result.data.daKhoa ? (
              <p className='text-sm text-muted-foreground'>
                {t('edu.thuLaoBuoi.locked')}
              </p>
            ) : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('edu.thuLaoBuoi.day')}</TableHead>
                  <TableHead>{t('edu.thuLaoBuoi.class')}</TableHead>
                  <TableHead>{t('edu.hoSoGv.moc.role')}</TableHead>
                  <TableHead>{t('edu.thuLaoBuoi.rate')}</TableHead>
                  <TableHead>{t('edu.thuLaoBuoi.tier')}</TableHead>
                  {canManage && open ? (
                    <TableHead>{t('edu.common.actions')}</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.data.lines.map((line) => (
                  <TableRow key={`${line.buoiHocId}|${line.vaiTro}`}>
                    <TableCell>
                      {line.ngay} {line.gioBatDau}
                    </TableCell>
                    <TableCell>{line.lop}</TableCell>
                    <TableCell>{roleLabel(line.vaiTro)}</TableCell>
                    <TableCell>{formatMoney(line.donGia)}</TableCell>
                    <TableCell>
                      <TierBadge bac={line.bac} dayThay={line.dayThay} />
                    </TableCell>
                    {canManage && open ? (
                      <TableCell className='flex gap-2'>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setSetting(line)}
                        >
                          {t('edu.thuLaoBuoi.set')}
                        </Button>
                        {line.mucBuoi ? (
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => {
                              setError(undefined);
                              post(api, '/thuLaoRieng/buoi/bo', {
                                userId: props.userId,
                                buoiHocId: line.buoiHocId,
                                vaiTro: line.vaiTro,
                              }).then(changed, (cause: unknown) =>
                                setError(message(cause)),
                              );
                            }}
                          >
                            {t('edu.thuLaoBuoi.clear')}
                          </Button>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        {setting ? (
          <SessionRateDialog
            userId={props.userId}
            line={setting}
            onClose={() => setSetting(undefined)}
            onSaved={changed}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SessionRateDialog(props: {
  readonly userId: string;
  readonly line: PayLine;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [soTien, setSoTien] = useState(
    props.line.mucBuoi ? String(props.line.mucBuoi.soTien) : '',
  );
  const [lyDo, setLyDo] = useState(props.line.mucBuoi?.lyDo ?? '');
  return (
    <FormDialog
      open
      title={t('edu.thuLaoBuoi.setTitle', { day: props.line.ngay })}
      description={t('edu.thuLaoBuoi.setHint')}
      submitLabel={t('edu.thuLaoBuoi.set')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/thuLaoRieng/buoi/dat', {
          userId: props.userId,
          buoiHocId: props.line.buoiHocId,
          vaiTro: props.line.vaiTro,
          soTien: Number(soTien.replace(/\D/gu, '')) || 0,
          lyDo: lyDo.trim(),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='buoi-thu-lao-so-tien'
        type='number'
        min='0'
        label={t('edu.hoSoGv.moc.amount')}
        value={soTien}
        required
        onChange={setSoTien}
      />
      <TextField
        id='buoi-thu-lao-ly-do'
        label={t('edu.thuLaoBuoi.reason')}
        hint={t('edu.thuLaoBuoi.reasonHint')}
        value={lyDo}
        required
        onChange={setLyDo}
      />
    </FormDialog>
  );
}
