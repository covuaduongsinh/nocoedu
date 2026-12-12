import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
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
import { post, todayVn, useRequest } from './kit.js';
import { PayLinesDialog } from './thu-lao-rieng.js';

/** The reasons of a manual row the server accepts (`MANUAL_REASONS`) and the two roles of a session. */
const REASONS = [
  'quen_cham',
  'giao_vien_nuoc_ngoai',
  'doi_soat',
  'khac',
] as const;
const ROLES = ['chinh', 'tro_giang'] as const;

interface CoachWork {
  readonly userId: string;
  readonly ten: string;
  readonly soBuoiChinh: number;
  readonly soBuoiTroGiang: number;
  readonly chinhTayChinh: number;
  readonly chinhTayTroGiang: number;
  readonly tienChinhTay: number;
  readonly tong: number;
}

interface ManualRow {
  readonly id: number;
  readonly userId: string;
  readonly soBuoi: number;
  readonly vaiTro: string;
  readonly donGia: number;
  readonly lyDo: string;
  readonly daoNguocId: number | null;
}

interface MonthWork {
  readonly truocKyLuong: boolean;
  readonly batDauTu: string;
  readonly rows: readonly CoachWork[];
  readonly chinhTay: readonly ManualRow[];
  readonly tong: number;
}

/**
 * The work of the coaches for a month (L5-1): the sessions taught as main teacher and as assistant, worked out on the
 * server from the taken attendance, with the manual rows of the month. The administrator adds a manual row (with a reason
 * from a list) or reverses one; the accountant only reads. A month before the pay periods start is worked out as before
 * and shown for reference.
 */
export function WorkSection(): ReactElement {
  const { t } = useTranslation();
  const [month, setMonth] = useState(() => todayVn().slice(0, 7));
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'manage',
  });
  const [adding, setAdding] = useState<CoachWork>();
  const [inspecting, setInspecting] = useState<CoachWork>();
  const [reversing, setReversing] = useState<ManualRow>();
  const { result, reload } = useRequest<MonthWork>('/chamCong/thang', {
    thang: month,
  });
  const data = result.state === 'ready' ? result.data : undefined;
  const nameOf = (userId: string): string =>
    data?.rows.find((row) => row.userId === userId)?.ten ?? userId;
  return (
    <section className='mx-auto w-full max-w-6xl px-4 pb-8'>
      <h2 className='mb-1 text-lg font-semibold'>{t('edu.chamCong.title')}</h2>
      <p className='mb-3 text-sm text-muted-foreground'>
        {t('edu.chamCong.hint')}
      </p>
      <div className='mb-3 max-w-48'>
        <TextField
          id='cham-cong-thang'
          label={t('edu.hoSoGv.thang')}
          type='month'
          value={month}
          onChange={setMonth}
        />
      </div>
      {data?.truocKyLuong ? (
        <p className='mb-3 text-sm text-muted-foreground'>
          {t('edu.chamCong.beforeStart', { month: data.batDauTu })}
        </p>
      ) : null}
      {data && data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.hoSoGv.tenVietTat')}</TableHead>
              <TableHead>{t('edu.chamCong.chinh')}</TableHead>
              <TableHead>{t('edu.chamCong.troGiang')}</TableHead>
              <TableHead>{t('edu.chamCong.chinhTay')}</TableHead>
              <TableHead>{t('edu.hoSoGv.tong')}</TableHead>
              <TableHead>{t('edu.common.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.userId}>
                <TableCell>{row.ten}</TableCell>
                <TableCell>{row.soBuoiChinh}</TableCell>
                <TableCell>{row.soBuoiTroGiang}</TableCell>
                <TableCell>
                  {row.chinhTayChinh + row.chinhTayTroGiang}
                </TableCell>
                <TableCell>{formatMoney(row.tong)}</TableCell>
                <TableCell className='flex gap-2'>
                  {/* Each session with its rate and the tier it came from (E-06). */}
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => setInspecting(row)}
                  >
                    {t('edu.thuLaoBuoi.open')}
                  </Button>
                  {canManage ? (
                    <Button
                      size='sm'
                      variant='outline'
                      disabled={data.truocKyLuong}
                      onClick={() => setAdding(row)}
                    >
                      {t('edu.chamCong.adjust')}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell colSpan={4}>{t('edu.hoSoGv.tongCong')}</TableCell>
              <TableCell colSpan={2}>{formatMoney(data.tong)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ) : null}
      {data && data.chinhTay.length > 0 ? (
        <div className='mt-4'>
          <h3 className='mb-2 text-sm font-semibold'>
            {t('edu.chamCong.manualTitle')}
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.hoSoGv.tenVietTat')}</TableHead>
                <TableHead>{t('edu.chamCong.soBuoi')}</TableHead>
                <TableHead>{t('edu.chamCong.vaiTro')}</TableHead>
                <TableHead>{t('edu.chamCong.reason')}</TableHead>
                {canManage ? (
                  <TableHead>{t('edu.common.actions')}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.chinhTay.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{nameOf(row.userId)}</TableCell>
                  <TableCell>
                    {row.soBuoi > 0 ? `+${row.soBuoi}` : row.soBuoi}
                  </TableCell>
                  <TableCell>{t(`edu.chamCong.roles.${row.vaiTro}`)}</TableCell>
                  <TableCell>{t(`edu.chamCong.reasons.${row.lyDo}`)}</TableCell>
                  {canManage ? (
                    <TableCell>
                      {row.daoNguocId === null &&
                      !data.chinhTay.some(
                        (other) => other.daoNguocId === row.id,
                      ) ? (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setReversing(row)}
                        >
                          {t('edu.chamCong.reverse')}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
      {adding ? (
        <AdjustDialog
          thang={month}
          coach={adding}
          onClose={() => setAdding(undefined)}
          onSaved={reload}
        />
      ) : null}
      {inspecting ? (
        <PayLinesDialog
          thang={month}
          userId={inspecting.userId}
          name={inspecting.ten}
          onClose={() => setInspecting(undefined)}
          onChanged={reload}
        />
      ) : null}
      {reversing ? (
        <ReverseDialog
          row={reversing}
          onClose={() => setReversing(undefined)}
          onSaved={reload}
        />
      ) : null}
    </section>
  );
}

function AdjustDialog(props: {
  readonly thang: string;
  readonly coach: CoachWork;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [change, setChange] = useState('');
  const [role, setRole] = useState<string>(ROLES[0]);
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [note, setNote] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.chamCong.adjustTitle', { name: props.coach.ten })}
      description={t('edu.chamCong.adjustHint')}
      submitLabel={t('edu.chamCong.adjustSubmit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/chamCong/chinhTay', {
          userId: props.coach.userId,
          thang: props.thang,
          soBuoi: Number(change),
          vaiTro: role,
          lyDo: reason,
          ...(note.trim() ? { ghiChu: note.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='cc-so-buoi'
        label={t('edu.chamCong.soBuoi')}
        hint={t('edu.chamCong.soBuoiHint')}
        type='number'
        value={change}
        required
        onChange={setChange}
      />
      <SelectField
        id='cc-vai-tro'
        label={t('edu.chamCong.vaiTro')}
        value={role}
        required
        onChange={setRole}
        options={ROLES.map((value) => ({
          value,
          label: t(`edu.chamCong.roles.${value}`),
        }))}
      />
      <SelectField
        id='cc-ly-do'
        label={t('edu.chamCong.reason')}
        value={reason}
        required
        onChange={setReason}
        options={REASONS.map((value) => ({
          value,
          label: t(`edu.chamCong.reasons.${value}`),
        }))}
      />
      <TextField
        id='cc-ghi-chu'
        label={t('edu.chamCong.note')}
        hint={reason === 'khac' ? t('edu.chamCong.noteRequired') : undefined}
        required={reason === 'khac'}
        value={note}
        onChange={setNote}
      />
    </FormDialog>
  );
}

function ReverseDialog(props: {
  readonly row: ManualRow;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  return (
    <FormDialog
      open
      title={t('edu.chamCong.reverseTitle')}
      description={t('edu.chamCong.reverseHint')}
      submitLabel={t('edu.chamCong.reverse')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/chamCong/daoNguoc', { id: props.row.id });
        props.onSaved();
      }}
    />
  );
}
