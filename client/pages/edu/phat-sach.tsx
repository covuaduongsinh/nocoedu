import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { FormDialog, SelectField, TextField } from './form-parts.js';
import { GenericImportDialog } from './generic-import-dialog.js';
import { formatMoney } from './format.js';
import {
  post,
  text,
  todayVn,
  useListState,
  usePagedRows,
  useRows,
  useRequest,
  useRowsByIds,
} from './kit.js';
import { ListPage } from './list-page.js';
import { useNoFundNotice } from './no-fund-notice.js';
import { BookReceipts } from './phat-sach-phieu.js';
import { CancelHandoutDialog, StockNotice } from './ton-sach.js';

interface Form {
  hocVienId: string;
  sachId: string;
  ngay: string;
  uuDai: string;
  ghiChu: string;
}

const money = formatMoney;

interface FundRow {
  hocVienId: number;
  ma: string;
  hoTen: string;
  daNop: number;
  daPhat: number;
  conLai: number;
}

/** The book fund of each student: what the parent paid for books, what was handed out, what is left. */
function QuySach(props: { version: number }): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<{ rows: FundRow[] }>('/quySach/xem', {
    v: props.version,
  });
  if (result.state !== 'ready' || result.data.rows.length === 0) return null;
  return (
    <section className='mx-auto w-full max-w-6xl px-4 pb-8'>
      <h2 className='mb-1 text-lg font-semibold'>{t('edu.quySach.title')}</h2>
      <p className='mb-3 text-sm text-muted-foreground'>
        {t('edu.quySach.description')}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('edu.phatSach.hocVien')}</TableHead>
            <TableHead>{t('edu.quySach.daNop')}</TableHead>
            <TableHead>{t('edu.quySach.daPhat')}</TableHead>
            <TableHead>{t('edu.quySach.conLai')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.data.rows.map((row) => (
            <TableRow key={row.hocVienId}>
              <TableCell>
                <RecordLink to={`/hoc-vien/${row.hocVienId}`}>
                  {`${row.ma} · ${row.hoTen}`}
                </RecordLink>
              </TableCell>
              <TableCell>{money(row.daNop)}</TableCell>
              <TableCell>{money(row.daPhat)}</TableCell>
              <TableCell>{money(row.conLai)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * The books handed out to students. The server fills the branch of the student and the price of the book; the
 * person only chooses the student, the book, the day and the discount.
 */
export default function PhatSachPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const list = useListState();
  const { loaded, total, reload } = usePagedRows('phatSach', {
    page: list.page,
    descending: true,
  });
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.phatSach' },
    action: 'manage',
  });
  const { can: canCancel } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToanHuy' },
    action: 'void',
  });
  const [cancelling, setCancelling] = useState<number>();
  const rows = loaded.state === 'ready' ? loaded.rows : [];
  const students = useRowsByIds(
    'hocVien',
    rows.map((row) => Number(row.hocVienId)),
  );
  const books = useRowsByIds(
    'sach',
    rows.map((row) => Number(row.sachId)),
  );
  const [form, setForm] = useState<Form>();
  const [paying, setPaying] = useState<{
    hocVienId: string;
    soTien: string;
    ngay: string;
    hinhThuc: string;
    muaThem: boolean;
  }>();
  const noFundNotice = useNoFundNotice();
  const [fundVersion, setFundVersion] = useState(0);
  const studentChoices = useRows('hocVien');
  const bookChoices = useRows('sach');

  const open = (): void =>
    setForm({
      hocVienId: '',
      sachId: '',
      ngay: todayVn(),
      uuDai: '0',
      ghiChu: '',
    });

  return (
    <>
      <ListPage
        title={t('edu.phatSach.title')}
        description={t('edu.phatSach.description')}
        emptyTitle={t('edu.phatSach.empty')}
        emptyHint={t('edu.phatSach.emptyHint')}
        loaded={loaded}
        onRetry={reload}
        paging={{ page: list.page, total, onPage: list.setPage }}
        actions={
          <div className='flex items-center gap-2'>
            <GenericImportDialog
              entity='phatSach'
              title='Nhập Dữ liệu Phát Sách từ CSV'
              buttonLabel='Nhập Phát Sách CSV'
              onSuccess={reload}
            />
            {canManage ? (
              <span className='flex gap-2'>
                <Button
                  variant='outline'
                  onClick={() =>
                    setPaying({
                      hocVienId: '',
                      soTien: '',
                      ngay: todayVn(),
                      hinhThuc: 'chuyen_khoan',
                      muaThem: false,
                    })
                  }
                >
                  {t('edu.quySach.pay')}
                </Button>
                <Button onClick={open}>{t('edu.phatSach.new')}</Button>
              </span>
            ) : null}
          </div>
        }
        columns={[
          { key: 'ngay', label: t('edu.phatSach.ngay') },
          {
            key: 'hocVienId',
            label: t('edu.phatSach.hocVien'),
            render: (row) => {
              const student = students.get(Number(row.hocVienId));
              return student ? (
                <RecordLink to={`/hoc-vien/${String(row.hocVienId)}`}>
                  {`${text(student.ma)} · ${text(student.hoTen)}`}
                </RecordLink>
              ) : (
                ''
              );
            },
          },
          {
            key: 'sachId',
            label: t('edu.phatSach.sach'),
            render: (row) => {
              const book = books.get(Number(row.sachId));
              return book ? `${text(book.kyHieu)} · ${text(book.ten)}` : '';
            },
          },
          {
            key: 'uuDai',
            label: t('edu.phatSach.uuDai'),
            render: (row) => money(row.uuDai),
          },
          {
            key: 'tienSach',
            label: t('edu.phatSach.tienSach'),
            render: (row) => money(row.tienSach),
          },
          {
            key: 'ghiChu',
            label: t('edu.phatSach.ghiChu'),
            render: (row) =>
              row.trangThai === 'da_huy'
                ? t('edu.tonSach.cancelled', { reason: text(row.lyDoHuy) })
                : text(row.ghiChu),
          },
        ]}
        rowActions={
          canCancel
            ? (row) =>
                row.trangThai === 'da_huy' ? null : (
                  <Button
                    size='sm'
                    variant='ghost'
                    onClick={() => setCancelling(row.id)}
                  >
                    {t('edu.tonSach.cancel')}
                  </Button>
                )
            : undefined
        }
      />
      {cancelling ? (
        <CancelHandoutDialog
          id={cancelling}
          onClose={() => setCancelling(undefined)}
          onSaved={() => {
            reload();
            setFundVersion((value) => value + 1);
          }}
        />
      ) : null}
      <QuySach version={total + fundVersion} />
      <BookReceipts
        version={fundVersion}
        onChanged={() => setFundVersion((value) => value + 1)}
      />
      {paying ? (
        <FormDialog
          open
          title={t('edu.quySach.pay')}
          onClose={() => setPaying(undefined)}
          onSubmit={async () => {
            noFundNotice(
              await post(api, '/nopSach/ghi', {
                hocVienId: Number(paying.hocVienId),
                soTien: Number(paying.soTien.replace(/\D/gu, '')),
                ngay: paying.ngay,
                hinhThuc: paying.hinhThuc,
                muaThem: paying.muaThem,
              }),
            );
            setFundVersion((value) => value + 1);
          }}
        >
          <SelectField
            id='nop-sach-hoc-vien'
            label={t('edu.phatSach.hocVien')}
            value={paying.hocVienId}
            required
            onChange={(hocVienId) => setPaying({ ...paying, hocVienId })}
            options={(studentChoices.loaded.state === 'ready'
              ? studentChoices.loaded.rows
              : []
            ).map((row) => ({
              value: String(row.id),
              label: `${text(row.ma)} · ${text(row.hoTen)}`,
            }))}
          />
          <TextField
            id='nop-sach-so-tien'
            label={t('edu.quySach.soTien')}
            type='number'
            value={paying.soTien}
            required
            onChange={(soTien) => setPaying({ ...paying, soTien })}
          />
          <TextField
            id='nop-sach-ngay'
            label={t('edu.hocPhi.receivedDay')}
            hint={t('edu.hocPhi.receivedDayHint')}
            type='date'
            value={paying.ngay}
            required
            onChange={(ngay) => setPaying({ ...paying, ngay })}
          />
          <SelectField
            id='nop-sach-hinh-thuc'
            label={t('edu.hocPhi.method')}
            value={paying.hinhThuc}
            required
            onChange={(hinhThuc) => setPaying({ ...paying, hinhThuc })}
            options={[
              { value: 'chuyen_khoan', label: t('edu.hocPhi.transfer') },
              { value: 'tien_mat', label: t('edu.hocPhi.cash') },
            ]}
          />
          <label
            htmlFor='nop-sach-mua-them'
            className='flex items-start gap-2 text-sm'
          >
            <Checkbox
              id='nop-sach-mua-them'
              className='mt-1'
              checked={paying.muaThem}
              onCheckedChange={(checked) =>
                setPaying({ ...paying, muaThem: checked === true })
              }
            />
            <span>{t('edu.nopSach.extra')}</span>
          </label>
        </FormDialog>
      ) : null}
      {form ? (
        <FormDialog
          open
          title={t('edu.phatSach.new')}
          onClose={() => setForm(undefined)}
          onSubmit={async () => {
            await post(api, '/phatSach/ghi', {
              hocVienId: Number(form.hocVienId),
              sachId: Number(form.sachId),
              ngay: form.ngay,
              uuDai: Number(form.uuDai.replace(/\D/gu, '')) || 0,
              ghiChu: form.ghiChu.trim() || null,
            });
            reload();
          }}
        >
          <SelectField
            id='phat-sach-hoc-vien'
            label={t('edu.phatSach.hocVien')}
            value={form.hocVienId}
            required
            onChange={(hocVienId) => setForm({ ...form, hocVienId })}
            options={(studentChoices.loaded.state === 'ready'
              ? studentChoices.loaded.rows
              : []
            ).map((row) => ({
              value: String(row.id),
              label: `${text(row.ma)} · ${text(row.hoTen)}`,
            }))}
          />
          <SelectField
            id='phat-sach-sach'
            label={t('edu.phatSach.sach')}
            value={form.sachId}
            required
            onChange={(sachId) => setForm({ ...form, sachId })}
            options={(bookChoices.loaded.state === 'ready'
              ? bookChoices.loaded.rows
              : []
            )
              .filter((row) => row.trangThai === 'dang_ban')
              .map((row) => ({
                value: String(row.id),
                label: `${text(row.kyHieu)} · ${text(row.ten)} (${money(row.giaBan)})`,
              }))}
          />
          {form.hocVienId && form.sachId ? (
            <StockNotice
              sachId={Number(form.sachId)}
              coSoId={Number(
                (studentChoices.loaded.state === 'ready'
                  ? studentChoices.loaded.rows
                  : []
                ).find((row) => String(row.id) === form.hocVienId)?.coSoId,
              )}
            />
          ) : null}
          <TextField
            id='phat-sach-ngay'
            label={t('edu.phatSach.ngay')}
            type='date'
            value={form.ngay}
            required
            onChange={(ngay) => setForm({ ...form, ngay })}
          />
          <TextField
            id='phat-sach-uu-dai'
            label={t('edu.phatSach.uuDai')}
            type='number'
            value={form.uuDai}
            onChange={(uuDai) => setForm({ ...form, uuDai })}
          />
          <TextField
            id='phat-sach-ghi-chu'
            label={t('edu.phatSach.ghiChu')}
            value={form.ghiChu}
            onChange={(ghiChu) => setForm({ ...form, ghiChu })}
          />
        </FormDialog>
      ) : null}
    </>
  );
}
