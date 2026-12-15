import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import { Checkbox } from '#components/ui/checkbox';
import { Label } from '#components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import {
  SU_KIEN_LOAI,
  SU_KIEN_TRANG_THAI,
} from '../../../shared/edu-su-kien.js';
import { saveBlob, saveCsvStream } from './download.js';
import { formatDayVn } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, text, useErrorMessage, useRequest, useRows } from './kit.js';

interface Event {
  readonly id: number;
  readonly coSoId: number;
  readonly ten: string;
  readonly loai: string;
  readonly ngay: string;
  readonly gio: string | null;
  readonly diaDiem: string | null;
  readonly moTa: string | null;
  readonly sucChua: number;
  readonly hanDangKy: string | null;
  readonly hanKhach: string | null;
  readonly trangThai: string;
  readonly choCongKhai: boolean;
  readonly daNhan?: number;
  readonly choSuat?: number;
}

interface Participant {
  readonly id: number;
  readonly laKhach: boolean;
  readonly hoTen: string;
  readonly namSinh: number | null;
  readonly soNguoi: number;
  readonly trangThai: string;
  readonly soDienThoai?: string | null;
}

interface Detail {
  readonly suKien: Event;
  readonly dangKy: readonly Participant[];
}

function Checkline(props: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactElement {
  return (
    <div className='flex items-start gap-2'>
      <Checkbox
        id={props.id}
        checked={props.checked}
        onCheckedChange={(value) => props.onChange(value === true)}
      />
      <Label htmlFor={props.id} className='text-sm leading-snug'>
        {props.label}
      </Label>
    </div>
  );
}

function EventDialog({
  event,
  onClose,
  onDone,
}: {
  readonly event?: Event;
  readonly onClose: () => void;
  readonly onDone: (id: number) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const branches = useRows('coSo').loaded;
  const [values, setValues] = useState({
    coSoId: event ? String(event.coSoId) : '',
    ten: event?.ten ?? '',
    loai: event?.loai ?? 'workshop',
    ngay: event?.ngay ?? '',
    gio: event?.gio ?? '',
    diaDiem: event?.diaDiem ?? '',
    moTa: event?.moTa ?? '',
    sucChua: String(event?.sucChua ?? 20),
    hanDangKy: event?.hanDangKy ?? '',
    hanKhach: event?.hanKhach ?? '',
    trangThai: event?.trangThai ?? 'mo',
  });
  const [choCongKhai, setChoCongKhai] = useState(event?.choCongKhai ?? false);
  const set = (key: keyof typeof values) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const field = (
    key: keyof typeof values,
    type = 'text',
    required = false,
  ): ReactElement => (
    <TextField
      id={`sk-${key}`}
      label={t(`edu.suKien.f.${key}`)}
      type={type}
      required={required}
      value={values[key]}
      onChange={set(key)}
    />
  );
  return (
    <FormDialog
      open
      title={t(event ? 'edu.suKien.edit' : 'edu.suKien.create')}
      submitLabel={t('edu.common.save')}
      onClose={onClose}
      onSubmit={async () => {
        const response = (await post(api, '/suKien/luu', {
          ...(event ? { id: event.id } : {}),
          coSoId: Number(values.coSoId),
          ten: values.ten,
          loai: values.loai,
          ngay: values.ngay,
          gio: values.gio || null,
          diaDiem: values.diaDiem || null,
          moTa: values.moTa || null,
          sucChua: Number(values.sucChua),
          hanDangKy: values.hanDangKy || null,
          hanKhach: values.hanKhach || null,
          trangThai: values.trangThai,
          choCongKhai,
        })) as { data: { id: number } };
        onDone(response.data.id);
      }}
    >
      {field('ten', 'text', true)}
      <SelectField
        id='sk-coSoId'
        label={t('edu.suKien.f.coSoId')}
        value={values.coSoId}
        required
        options={(branches.state === 'ready' ? branches.rows : []).map(
          (row) => ({ value: String(row.id), label: text(row.ten) }),
        )}
        onChange={set('coSoId')}
      />
      <SelectField
        id='sk-loai'
        label={t('edu.suKien.f.loai')}
        value={values.loai}
        required
        options={SU_KIEN_LOAI.map((value) => ({
          value,
          label: t(`edu.suKien.loai.${value}`),
        }))}
        onChange={set('loai')}
      />
      {field('ngay', 'date', true)}
      {field('gio', 'time')}
      {field('diaDiem')}
      {field('moTa')}
      {field('sucChua', 'number', true)}
      {field('hanDangKy', 'date')}
      {field('hanKhach', 'date')}
      <SelectField
        id='sk-trangThai'
        label={t('edu.suKien.f.trangThai')}
        value={values.trangThai}
        required
        options={SU_KIEN_TRANG_THAI.map((value) => ({
          value,
          label: t(`edu.suKien.trangThai.${value}`),
        }))}
        onChange={set('trangThai')}
      />
      <Checkline
        id='sk-cong-khai'
        label={t('edu.suKien.f.choCongKhai')}
        checked={choCongKhai}
        onChange={setChoCongKhai}
      />
    </FormDialog>
  );
}

function RegisterDialog({
  suKienId,
  guest,
  onClose,
  onDone,
}: {
  readonly suKienId: number;
  readonly guest: boolean;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [ma, setMa] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [thamGia, setThamGia] = useState('');
  const [namSinh, setNamSinh] = useState('');
  const [fideId, setFideId] = useState('');
  const [soNguoi, setSoNguoi] = useState('1');
  const [dongY, setDongY] = useState(false);
  const [congKhaiTen, setCongKhaiTen] = useState(false);
  return (
    <FormDialog
      open
      title={t(guest ? 'edu.suKien.addGuest' : 'edu.suKien.addStudent')}
      submitLabel={t('edu.suKien.register')}
      onClose={onClose}
      onSubmit={async () => {
        let who: Record<string, unknown>;
        if (guest) {
          who = {
            khach: {
              hoTen,
              soDienThoai,
              hoTenThamGia: thamGia,
              ...(namSinh ? { namSinh: Number(namSinh) } : {}),
            },
            dongY,
            congKhaiTen,
          };
        } else {
          const found = await api.request<{ data: { id: number }[] }>({
            path: '/hocVien/findMany',
            method: 'POST',
            json: { filter: { ma: ma.trim().toUpperCase() }, limit: 1 },
          });
          const student = found.data[0];
          if (!student) throw new Error(t('edu.errors.EDU_STUDENT_NOT_FOUND'));
          who = { hocVienId: student.id };
        }
        await post(api, '/suKien/dangKy', {
          suKienId,
          ...who,
          soNguoi: Number(soNguoi),
          ...(fideId ? { fideId } : {}),
        });
        onDone();
      }}
    >
      {guest ? (
        <>
          <TextField
            id='sk-tham-gia'
            label={t('edu.suKien.participant')}
            value={thamGia}
            required
            onChange={setThamGia}
          />
          <TextField
            id='sk-nam-sinh'
            label={t('edu.suKien.birthYear')}
            type='number'
            value={namSinh}
            onChange={setNamSinh}
          />
          <TextField
            id='sk-phu-huynh'
            label={t('edu.suKien.parent')}
            value={hoTen}
            required
            onChange={setHoTen}
          />
          <TextField
            id='sk-sdt'
            label={t('edu.suKien.phone')}
            type='tel'
            value={soDienThoai}
            required
            onChange={setSoDienThoai}
          />
        </>
      ) : (
        <TextField
          id='sk-ma'
          label={t('edu.suKien.studentCode')}
          value={ma}
          required
          onChange={setMa}
        />
      )}
      <TextField
        id='sk-so-nguoi'
        label={t('edu.suKien.people')}
        type='number'
        min='1'
        value={soNguoi}
        required
        onChange={setSoNguoi}
      />
      <TextField
        id='sk-fide'
        label={t('edu.suKien.fideId')}
        value={fideId}
        onChange={setFideId}
      />
      {guest ? (
        <>
          <Checkline
            id='sk-dong-y'
            label={t('edu.suKien.consent')}
            checked={dongY}
            onChange={setDongY}
          />
          <Checkline
            id='sk-ten-cong-khai'
            label={t('edu.suKien.publicName')}
            checked={congKhaiTen}
            onChange={setCongKhaiTen}
          />
        </>
      ) : null}
    </FormDialog>
  );
}

function EventDetail({
  id,
  onChanged,
}: {
  readonly id: number;
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.suKien' },
    action: 'manage',
  });
  const { can: canCheckIn } = useCan({
    resource: { type: 'composite', id: 'edu.suKien' },
    action: 'checkIn',
  });
  const detail = useRequest<Detail>('/suKien/chiTiet', { suKienId: id });
  const [adding, setAdding] = useState<'student' | 'guest'>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  if (detail.result.state === 'error')
    return (
      <p role='alert' className='text-sm text-destructive'>
        {t('edu.suKien.loadError')}
      </p>
    );
  if (detail.result.state !== 'ready') return null;
  const { suKien, dangKy } = detail.result.data;
  const reload = (): void => {
    detail.reload();
    onChanged();
  };
  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setError(undefined);
    try {
      await action();
      reload();
    } catch (cause) {
      setError(message(cause));
    }
  };
  const active = dangKy.filter((row) => row.trangThai !== 'huy');

  return (
    <Card>
      <CardHeader className='print:pb-2'>
        <CardTitle>
          {suKien.ten} · {formatDayVn(suKien.ngay)}
          {suKien.gio ? ` ${suKien.gio}` : ''}
        </CardTitle>
        <div className='flex flex-wrap gap-2 print:hidden'>
          {canManage ? (
            <>
              <Button size='sm' onClick={() => setAdding('student')}>
                {t('edu.suKien.addStudent')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => setAdding('guest')}
              >
                {t('edu.suKien.addGuest')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => setEditing(true)}
              >
                {t('edu.suKien.edit')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() =>
                  void run(async () =>
                    saveCsvStream(
                      await api.stream({
                        path: '/suKien/xuatCsv',
                        method: 'POST',
                        json: { suKienId: id },
                      }),
                      `su-kien-${id}.csv`,
                    ),
                  )
                }
              >
                {t('edu.suKien.csv')}
              </Button>
              {suKien.loai === 'giai_dau' ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() =>
                    void run(async () => {
                      const stream = await api.stream({
                        path: '/suKien/xuatTrf',
                        method: 'POST',
                        json: { suKienId: id },
                      });
                      saveBlob(
                        await new Response(stream).blob(),
                        `su-kien-${id}.trf`,
                      );
                    })
                  }
                >
                  {t('edu.suKien.trf')}
                </Button>
              ) : null}
            </>
          ) : null}
          <Button size='sm' variant='outline' onClick={() => window.print()}>
            {t('edu.suKien.print')}
          </Button>
        </div>
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        {active.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            {t('edu.suKien.noRegistration')}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t('edu.suKien.participant')}</TableHead>
                <TableHead>{t('edu.suKien.people')}</TableHead>
                <TableHead>{t('edu.suKien.f.trangThai')}</TableHead>
                <TableHead className='hidden w-48 print:table-cell'>
                  {t('edu.suKien.signature')}
                </TableHead>
                <TableHead className='print:hidden' />
              </TableRow>
            </TableHeader>
            <TableBody>
              {active.map((row, index) => (
                <TableRow key={row.id}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>
                    <span className='font-medium'>{row.hoTen}</span>{' '}
                    {row.laKhach ? (
                      <StatusBadge>{t('edu.suKien.guest')}</StatusBadge>
                    ) : null}
                    {row.soDienThoai ? (
                      <span className='block text-xs text-muted-foreground print:hidden'>
                        {row.soDienThoai}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>{row.soNguoi}</TableCell>
                  <TableCell>
                    {t(`edu.suKien.dangKy.${row.trangThai}`)}
                  </TableCell>
                  <TableCell className='hidden print:table-cell' />
                  <TableCell className='space-x-2 text-right print:hidden'>
                    {canCheckIn && row.trangThai !== 'cho_suat' ? (
                      <Button
                        size='sm'
                        variant={
                          row.trangThai === 'da_den' ? 'outline' : 'default'
                        }
                        onClick={() =>
                          void run(() =>
                            post(api, '/suKien/checkIn', {
                              id: row.id,
                              den: row.trangThai !== 'da_den',
                            }),
                          )
                        }
                      >
                        {t(
                          row.trangThai === 'da_den'
                            ? 'edu.suKien.undoCheckIn'
                            : 'edu.suKien.checkIn',
                        )}
                      </Button>
                    ) : null}
                    {canManage ? (
                      <Button
                        size='sm'
                        variant='ghost'
                        onClick={() =>
                          void run(() =>
                            post(api, '/suKien/huy', { id: row.id }),
                          )
                        }
                      >
                        {t('edu.suKien.cancel')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {adding ? (
        <RegisterDialog
          suKienId={id}
          guest={adding === 'guest'}
          onClose={() => setAdding(undefined)}
          onDone={reload}
        />
      ) : null}
      {editing ? (
        <EventDialog
          event={suKien}
          onClose={() => setEditing(false)}
          onDone={reload}
        />
      ) : null}
    </Card>
  );
}

/** `/su-kien` (D2-10a): the events, who registered, check-in and a sheet to sign on paper. */
export default function EventsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [params, setParams] = useSearchParams();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.suKien' },
    action: 'manage',
  });
  const list = useRequest<{ suKien: readonly Event[] }>('/suKien/danhSach', {});
  const [creating, setCreating] = useState(false);
  const [purging, setPurging] = useState(false);
  const selected = Number(params.get('suKien')) || 0;
  const events =
    list.result.state === 'ready' ? list.result.data.suKien : undefined;
  const open = (id: number): void => setParams({ suKien: String(id) });

  return (
    <PageContainer className='mx-auto max-w-5xl space-y-4'>
      <div className='print:hidden'>
        <PageHeader
          title={t('edu.suKien.title')}
          description={t('edu.suKien.description')}
        />
      </div>
      {canManage ? (
        <div className='flex flex-wrap gap-2 print:hidden'>
          <Button onClick={() => setCreating(true)}>
            {t('edu.suKien.create')}
          </Button>
          <Button variant='outline' onClick={() => setPurging(true)}>
            {t('edu.suKien.purge')}
          </Button>
        </div>
      ) : null}
      {list.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.suKien.loadError')}
        </p>
      ) : null}
      {events?.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.suKien.empty')}</p>
      ) : null}
      <ul className='grid gap-2 sm:grid-cols-2 print:hidden'>
        {events?.map((event) => (
          // ui-component-exception: selectable event cards that open the detail panel below, a choice list with a pressed state, not a record table
          <li key={event.id}>
            <Button
              type='button'
              variant='outline'
              onClick={() => open(event.id)}
              aria-pressed={selected === event.id}
              className='h-auto w-full flex-col items-start justify-start p-3 text-left font-normal whitespace-normal aria-pressed:border-primary'
            >
              <span className='block font-semibold'>{event.ten}</span>
              <span className='block text-xs text-muted-foreground'>
                {formatDayVn(event.ngay)} · {t(`edu.suKien.loai.${event.loai}`)}{' '}
                · {t(`edu.suKien.trangThai.${event.trangThai}`)}
              </span>
              <span className='block text-xs'>
                {t('edu.suKien.seats', {
                  taken: event.daNhan ?? 0,
                  total: event.sucChua,
                  waiting: event.choSuat ?? 0,
                })}
              </span>
            </Button>
          </li>
        ))}
      </ul>
      {selected ? (
        <EventDetail key={selected} id={selected} onChanged={list.reload} />
      ) : null}
      {creating ? (
        <EventDialog
          onClose={() => setCreating(false)}
          onDone={(id) => {
            list.reload();
            open(id);
          }}
        />
      ) : null}
      {purging ? (
        <FormDialog
          open
          title={t('edu.suKien.purge')}
          description={t('edu.suKien.purgeHint')}
          submitLabel={t('edu.suKien.purge')}
          onClose={() => setPurging(false)}
          onSubmit={async () => {
            await post(api, '/suKien/donKhach', {});
          }}
        />
      ) : null}
    </PageContainer>
  );
}
