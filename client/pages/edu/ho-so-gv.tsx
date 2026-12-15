import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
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

import { WorkSection } from './cham-cong.js';
import { PayPeriodSection } from './ky-luong.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { GenericImportDialog } from './generic-import-dialog.js';
import { PayeeAccountDialog } from './ho-so-gv-tai-khoan.js';
import { formatMoney } from './format.js';
import {
  createOne,
  post,
  text,
  todayVn,
  updateOne,
  useErrorMessage,
  useListState,
  usePagedRows,
  useRequest,
} from './kit.js';
import { ListPage } from './list-page.js';

interface Form {
  id?: number;
  userId: string;
  tenVietTat: string;
  viTri: string;
  tinhTrang: string;
  thuLaoMotBuoi: string;
}

interface PayRow {
  userId: string;
  ten: string;
  soBuoi: number;
  thuLaoMotBuoi: number;
  tong: number;
  soBuoiTroGiang: number;
  thuLaoTroGiang: number | null;
  tongTroGiang: number;
}

const money = formatMoney;

interface CoachSession {
  readonly id: number;
  readonly lopId: number;
  readonly lopTen: string;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly trangThai: string;
}

function CoachSessionsDialog(props: {
  readonly thang: string;
  readonly userId: string;
  readonly coachName: string;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { result } = useRequest<{ rows: CoachSession[] }>(
    '/hoSoGv/chiTietBuoiDay',
    { thang: props.thang, userId: props.userId },
  );

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='max-w-2xl'>
        <DialogHeader>
          <DialogTitle>
            {`${props.coachName} · ${t('edu.hoSoGv.chiTietTitle')} (${props.thang})`}
          </DialogTitle>
          <DialogDescription>{t('edu.hoSoGv.chiTietHint')}</DialogDescription>
        </DialogHeader>
        {result.state === 'loading' ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
        ) : result.data.rows.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            {t('edu.hoSoGv.noSessions')}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.hoSoGv.ngay')}</TableHead>
                <TableHead>{t('edu.hoSoGv.gio')}</TableHead>
                <TableHead>{t('edu.hoSoGv.lop')}</TableHead>
                <TableHead>{t('edu.diemDanh.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <RecordLink to={`/diem-danh?buoi=${row.id}`}>
                      {row.ngay}
                    </RecordLink>
                  </TableCell>
                  <TableCell>{`${row.gioBatDau} – ${row.gioKetThuc}`}</TableCell>
                  <TableCell>
                    <RecordLink to={`/lop/${row.lopId}`}>
                      {row.lopTen || t('edu.lop.detail')}
                    </RecordLink>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone='success'>
                      {t('edu.diemDanh.done')}
                    </StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface RateMilestone {
  readonly id: number;
  readonly vaiTro: 'chinh' | 'tro_giang';
  readonly ngayApDung: string;
  readonly soTien: number;
  readonly nguoiGhi: string;
}

interface RateMilestones {
  readonly hienHanh: { chinh: number | null; troGiang: number | null };
  readonly moc: readonly RateMilestone[];
}

/**
 * The pay rates of a coach (E-05): the rates in force today, every milestone, a new one with the day it applies from,
 * and removing the latest of a role. The server decides what is allowed (not before the latest, not in a closed month,
 * only the latest is removed); this screen only sends and shows the reason of a refusal.
 */
export function RateMilestonesDialog(props: {
  readonly userId: string;
  readonly name: string;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.hoSoGv' },
    action: 'manage',
  });
  const { result, reload } = useRequest<RateMilestones>(
    '/hoSoGv/mocThuLao/danhSach',
    { userId: props.userId },
  );
  const [vaiTro, setVaiTro] = useState<'chinh' | 'tro_giang'>('chinh');
  const [ngayApDung, setNgayApDung] = useState('');
  const [soTien, setSoTien] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const roleLabel = (role: string) =>
    role === 'tro_giang'
      ? t('edu.hoSoGv.moc.roleAssistant')
      : t('edu.hoSoGv.moc.roleMain');
  const rate = (value: number | null) =>
    value === null ? t('edu.hoSoGv.assistantPayUnset') : money(value);
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      reload();
      props.onChanged();
      return true;
    } catch (cause) {
      setError(message(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const moc = result.state === 'ready' ? result.data.moc : [];
  const removable = new Set(
    (['chinh', 'tro_giang'] as const).flatMap((role) => {
      const own = moc.filter((row) => row.vaiTro === role);
      return own.length > 1 ? [own.at(-1)!.id] : [];
    }),
  );
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='max-w-2xl'>
        <DialogHeader>
          <DialogTitle>
            {t('edu.hoSoGv.moc.title', { name: props.name })}
          </DialogTitle>
          <DialogDescription>{t('edu.hoSoGv.moc.hint')}</DialogDescription>
        </DialogHeader>
        {result.state === 'loading' ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
        ) : (
          <>
            <p className='text-sm'>
              {t('edu.hoSoGv.moc.current', {
                main: rate(result.data.hienHanh.chinh),
                assistant: rate(result.data.hienHanh.troGiang),
              })}
            </p>
            {moc.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                {t('edu.hoSoGv.moc.empty')}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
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
                      <TableCell>{roleLabel(row.vaiTro)}</TableCell>
                      <TableCell>{row.ngayApDung}</TableCell>
                      <TableCell>{money(row.soTien)}</TableCell>
                      <TableCell>
                        {row.nguoiGhi || t('edu.hoSoGv.moc.fromProfile')}
                      </TableCell>
                      {canManage ? (
                        <TableCell>
                          {removable.has(row.id) ? (
                            <Button
                              size='sm'
                              variant='outline'
                              disabled={busy}
                              onClick={() =>
                                void run(() =>
                                  post(api, '/hoSoGv/mocThuLao/go', {
                                    id: row.id,
                                  }),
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
          </>
        )}
        {canManage ? (
          <FeedbackForm
            className='grid gap-3 border-t pt-3'
            submitting={busy}
            onSubmit={() =>
              run(() =>
                post(api, '/hoSoGv/mocThuLao/them', {
                  userId: props.userId,
                  vaiTro,
                  ngayApDung,
                  soTien: Number(soTien.replace(/\D/gu, '')) || 0,
                }),
              ).then((done) => {
                if (done) {
                  setNgayApDung('');
                  setSoTien('');
                }
              })
            }
          >
            <h3 className='text-sm font-semibold'>{t('edu.hoSoGv.moc.add')}</h3>
            <SelectField
              id='moc-vai-tro'
              label={t('edu.hoSoGv.moc.role')}
              value={vaiTro}
              required
              onChange={(value) =>
                setVaiTro(value === 'tro_giang' ? 'tro_giang' : 'chinh')
              }
              options={[
                { value: 'chinh', label: t('edu.hoSoGv.moc.roleMain') },
                {
                  value: 'tro_giang',
                  label: t('edu.hoSoGv.moc.roleAssistant'),
                },
              ]}
            />
            <TextField
              id='moc-ngay'
              type='date'
              label={t('edu.hoSoGv.moc.from')}
              hint={t('edu.hoSoGv.moc.fromHint')}
              value={ngayApDung}
              required
              onChange={setNgayApDung}
            />
            <TextField
              id='moc-so-tien'
              type='number'
              min='0'
              label={t('edu.hoSoGv.moc.amount')}
              value={soTien}
              required
              onChange={setSoTien}
            />
            <div>
              <Button type='submit' disabled={busy}>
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
      </DialogContent>
    </Dialog>
  );
}

export function Pay(): ReactElement {
  const { t } = useTranslation();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.hoSoGv' },
    action: 'manage',
  });
  const [rating, setRating] = useState<PayRow>();
  const [month, setMonth] = useState(() => todayVn().slice(0, 7));
  const [inspecting, setInspecting] = useState<{
    userId: string;
    coachName: string;
  } | null>(null);
  const { result, reload } = useRequest<{
    rows: PayRow[];
    tong: number;
    tongTroGiang: number;
  }>('/hoSoGv/thuLao', { thang: month });
  return (
    <section className='mx-auto w-full max-w-6xl px-4 pb-8'>
      <h2 className='mb-1 text-lg font-semibold'>
        {t('edu.hoSoGv.thuLaoTitle')}
      </h2>
      <p className='mb-3 text-sm text-muted-foreground'>
        {t('edu.hoSoGv.thuLaoHint')}
      </p>
      <div className='mb-3 max-w-48'>
        <TextField
          id='thu-lao-thang'
          label={t('edu.hoSoGv.thang')}
          type='month'
          value={month}
          onChange={(value) => setMonth(value)}
        />
      </div>
      {result.state === 'ready' && result.data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.hoSoGv.tenVietTat')}</TableHead>
              <TableHead>{t('edu.hoSoGv.soBuoi')}</TableHead>
              <TableHead>{t('edu.hoSoGv.thuLaoMotBuoi')}</TableHead>
              <TableHead>{t('edu.hoSoGv.tong')}</TableHead>
              <TableHead>{t('edu.hoSoGv.assistantSessions')}</TableHead>
              <TableHead>{t('edu.hoSoGv.assistantPay')}</TableHead>
              <TableHead>{t('edu.hoSoGv.assistantTotal')}</TableHead>
              <TableHead>{t('edu.common.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.data.rows.map((row) => (
              <TableRow key={row.userId}>
                <TableCell>{row.ten}</TableCell>
                <TableCell>{row.soBuoi}</TableCell>
                <TableCell>{money(row.thuLaoMotBuoi)}</TableCell>
                <TableCell>{money(row.tong)}</TableCell>
                <TableCell>{row.soBuoiTroGiang}</TableCell>
                <TableCell>
                  {row.thuLaoTroGiang === null
                    ? t('edu.hoSoGv.assistantPayUnset')
                    : money(row.thuLaoTroGiang)}
                </TableCell>
                <TableCell>{money(row.tongTroGiang)}</TableCell>
                <TableCell>
                  {canManage ? (
                    <Button
                      size='sm'
                      variant='ghost'
                      onClick={() => setRating(row)}
                    >
                      {t('edu.hoSoGv.moc.open')}
                    </Button>
                  ) : null}
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      setInspecting({ userId: row.userId, coachName: row.ten })
                    }
                  >
                    {t('edu.hoSoGv.viewSessions')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell colSpan={3}>{t('edu.hoSoGv.tongCong')}</TableCell>
              <TableCell colSpan={3}>{money(result.data.tong)}</TableCell>
              <TableCell colSpan={2}>
                {money(result.data.tongTroGiang)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ) : null}
      {rating ? (
        <RateMilestonesDialog
          userId={rating.userId}
          name={rating.ten}
          onClose={() => setRating(undefined)}
          onChanged={reload}
        />
      ) : null}
      {inspecting ? (
        <CoachSessionsDialog
          thang={month}
          userId={inspecting.userId}
          coachName={inspecting.coachName}
          onClose={() => setInspecting(null)}
        />
      ) : null}
    </section>
  );
}

/** The coach profiles and their pay. Only the administrator holds the page; the pay is private to that role. */
export default function HoSoGvPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const list = useListState();
  const { loaded, total, reload } = usePagedRows('hoSoGv', {
    page: list.page,
  });
  const coaches = useRequest<{ id: string; name: string }[]>(
    '/hlv/danhSach',
    {},
  ).result;
  const coachRows = coaches.state === 'ready' ? coaches.data : [];
  const nameOf = (id: unknown): string =>
    coachRows.find((coach) => coach.id === id)?.name ?? '';
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.hoSoGv' },
    action: 'manage',
  });
  const [form, setForm] = useState<Form>();
  const [rates, setRates] = useState<{ userId: string; name: string }>();
  // The bank account a coach is paid into (E-09): the administrator only.
  const [payee, setPayee] = useState<{ userId: string; name: string }>();

  return (
    <>
      <ListPage
        title={t('edu.hoSoGv.title')}
        description={t('edu.hoSoGv.description')}
        emptyTitle={t('edu.hoSoGv.empty')}
        emptyHint={t('edu.hoSoGv.emptyHint')}
        loaded={loaded}
        onRetry={reload}
        paging={{ page: list.page, total, onPage: list.setPage }}
        actions={
          <div className='flex items-center gap-2'>
            <GenericImportDialog
              entity='hoSoGv'
              title='Nhập Hồ sơ Giáo viên từ CSV'
              buttonLabel='Nhập Giáo viên CSV'
              onSuccess={reload}
            />
            {canManage ? (
              <Button
                onClick={() =>
                  setForm({
                    userId: '',
                    tenVietTat: '',
                    viTri: '',
                    tinhTrang: 'dang_lam',
                    thuLaoMotBuoi: '0',
                  })
                }
              >
                {t('edu.hoSoGv.new')}
              </Button>
            ) : null}
          </div>
        }
        rowActions={(row) => (
          <div className='flex items-center gap-2'>
            {canManage ? (
              <Button
                size='sm'
                variant='outline'
                onClick={() =>
                  setForm({
                    id: row.id,
                    userId: text(row.userId),
                    tenVietTat: text(row.tenVietTat),
                    viTri: text(row.viTri),
                    tinhTrang: text(row.tinhTrang) || 'dang_lam',
                    thuLaoMotBuoi: String(Number(row.thuLaoMotBuoi ?? 0)),
                  })
                }
              >
                {t('edu.hoSoGv.edit')}
              </Button>
            ) : null}
            <Button
              size='sm'
              variant='ghost'
              onClick={() =>
                setRates({
                  userId: text(row.userId),
                  name: text(row.tenVietTat) || nameOf(row.userId),
                })
              }
            >
              {t('edu.hoSoGv.moc.open')}
            </Button>
            {canManage ? (
              <Button
                size='sm'
                variant='ghost'
                onClick={() =>
                  setPayee({
                    userId: text(row.userId),
                    name: text(row.tenVietTat) || nameOf(row.userId),
                  })
                }
              >
                {t('edu.hoSoGv.taiKhoan.open')}
              </Button>
            ) : null}
          </div>
        )}
        columns={[
          {
            key: 'userId',
            label: t('edu.hoSoGv.tai'),
            render: (row) => nameOf(row.userId),
          },
          { key: 'tenVietTat', label: t('edu.hoSoGv.tenVietTat') },
          { key: 'viTri', label: t('edu.hoSoGv.viTri') },
          {
            key: 'tinhTrang',
            label: t('edu.hoSoGv.tinhTrang'),
            render: (row) => (
              <StatusBadge
                tone={row.tinhTrang === 'dang_lam' ? 'success' : 'neutral'}
              >
                {t(`edu.status.${text(row.tinhTrang)}`)}
              </StatusBadge>
            ),
          },
          {
            key: 'thuLaoMotBuoi',
            label: t('edu.hoSoGv.thuLaoMotBuoi'),
            render: (row) => money(row.thuLaoMotBuoi),
          },
        ]}
      />
      <WorkSection />
      <PayPeriodSection />
      <Pay />
      {form ? (
        <FormDialog
          open
          title={form.id ? t('edu.hoSoGv.edit') : t('edu.hoSoGv.new')}
          onClose={() => setForm(undefined)}
          onSubmit={async () => {
            const values = {
              tenVietTat: form.tenVietTat.trim() || null,
              viTri: form.viTri.trim() || null,
              tinhTrang: form.tinhTrang,
            };
            // The rate is given once, with the profile; afterwards it changes only through a milestone (E-05).
            if (form.id) await updateOne(api, 'hoSoGv', form.id, values);
            else
              await createOne(api, 'hoSoGv', {
                ...values,
                thuLaoMotBuoi:
                  Number(form.thuLaoMotBuoi.replace(/\D/gu, '')) || 0,
                userId: form.userId,
              });
            reload();
          }}
        >
          {form.id ? null : (
            <SelectField
              id='ho-so-gv-user'
              label={t('edu.hoSoGv.tai')}
              value={form.userId}
              required
              onChange={(userId) => setForm({ ...form, userId })}
              options={coachRows.map((coach) => ({
                value: coach.id,
                label: coach.name,
              }))}
            />
          )}
          <TextField
            id='ho-so-gv-ten'
            label={t('edu.hoSoGv.tenVietTat')}
            value={form.tenVietTat}
            onChange={(tenVietTat) => setForm({ ...form, tenVietTat })}
          />
          <TextField
            id='ho-so-gv-vi-tri'
            label={t('edu.hoSoGv.viTri')}
            value={form.viTri}
            onChange={(viTri) => setForm({ ...form, viTri })}
          />
          <SelectField
            id='ho-so-gv-tinh-trang'
            label={t('edu.hoSoGv.tinhTrang')}
            value={form.tinhTrang}
            onChange={(tinhTrang) => setForm({ ...form, tinhTrang })}
            options={[
              { value: 'dang_lam', label: t('edu.status.dang_lam') },
              {
                value: 'da_nghi_viec',
                label: t('edu.status.da_nghi_viec'),
              },
            ]}
          />
          {form.id ? (
            <p className='text-sm text-muted-foreground'>
              {t('edu.hoSoGv.moc.editHint')}
            </p>
          ) : (
            <TextField
              id='ho-so-gv-thu-lao'
              label={t('edu.hoSoGv.thuLaoMotBuoi')}
              hint={t('edu.hoSoGv.moc.createHint')}
              type='number'
              value={form.thuLaoMotBuoi}
              onChange={(thuLaoMotBuoi) => setForm({ ...form, thuLaoMotBuoi })}
            />
          )}
        </FormDialog>
      ) : null}
      {rates ? (
        <RateMilestonesDialog
          userId={rates.userId}
          name={rates.name}
          onClose={() => setRates(undefined)}
          onChanged={reload}
        />
      ) : null}
      {payee && canManage ? (
        <PayeeAccountDialog
          userId={payee.userId}
          name={payee.name}
          onClose={() => setPayee(undefined)}
        />
      ) : null}
    </>
  );
}
