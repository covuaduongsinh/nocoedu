import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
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

import { formatDay, formatMoney } from './format.js';
import { FormDialog, TextField } from './form-parts.js';
import { PAGE_SIZE, post, useRequest } from './kit.js';

interface DebtRow {
  readonly goiHocId: number;
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly soBuoi: number;
  readonly ngayMua: string;
  readonly phaiThu: number;
  readonly daThu: number;
  readonly conNo: number;
  readonly tuLark: boolean;
  readonly daNhapNo: boolean;
}
interface DebtList {
  readonly tong: number;
  readonly tongNo: number;
  readonly goi: readonly DebtRow[];
}
interface EnterPreview {
  readonly phaiThu: number;
  readonly daThuPhieu: number;
  readonly daThuTruoc: number;
  readonly conNo: number;
}

/**
 * "Công nợ": the packages that still owe money, largest debt first. For a package loaded from Lark the accountant enters
 * how much is still owed (a preview first); the sessions the package already added stay as they were.
 */
export function DebtList(props: {
  readonly reloadKey: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [onlyLark, setOnlyLark] = useState(false);
  const [entering, setEntering] = useState<DebtRow>();
  const { can: canEnter } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToan' },
    action: 'manage',
  });
  const list = useRequest<DebtList>('/congNo/danhSach', {
    trang: page,
    limit: PAGE_SIZE,
    tuLark: onlyLark,
    k: props.reloadKey,
  });
  const result = list.result;
  const pages =
    result.state === 'ready'
      ? Math.max(1, Math.ceil(result.data.tong / PAGE_SIZE))
      : 1;
  return (
    <section className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <Label className='flex items-center gap-2 text-sm'>
          <Checkbox
            checked={onlyLark}
            onCheckedChange={(checked) => {
              setPage(1);
              setOnlyLark(checked === true);
            }}
          />
          {t('edu.congNo.onlyLark')}
        </Label>
        {result.state === 'ready' ? (
          <p className='text-sm' role='status'>
            {t('edu.congNo.summary', {
              count: result.data.tong,
              amount: formatMoney(result.data.tongNo),
            })}
          </p>
        ) : null}
      </div>
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : result.data.goi.length === 0 ? (
        <div className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
          {t('edu.congNo.empty')}
        </div>
      ) : (
        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.congNo.col.student')}</TableHead>
                <TableHead>{t('edu.hocVien.ngayMua')}</TableHead>
                <TableHead className='text-right'>
                  {t('edu.thuDot.owed')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('edu.thuDot.paid')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('edu.thuDot.debt')}
                </TableHead>
                {canEnter ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.goi.map((row) => (
                <TableRow key={row.goiHocId}>
                  <TableCell>
                    <span className='font-medium'>{row.hoTen}</span>{' '}
                    <span className='font-mono text-xs text-muted-foreground'>
                      {row.ma}
                    </span>
                    {row.tuLark ? (
                      <StatusBadge tone='neutral' size='sm'>
                        Lark
                      </StatusBadge>
                    ) : null}
                  </TableCell>
                  <TableCell>{formatDay(row.ngayMua)}</TableCell>
                  <TableCell className='text-right'>
                    {formatMoney(row.phaiThu)}
                  </TableCell>
                  <TableCell className='text-right'>
                    {formatMoney(row.daThu)}
                  </TableCell>
                  <TableCell className='text-right font-bold text-destructive'>
                    {formatMoney(row.conNo)}
                  </TableCell>
                  {canEnter ? (
                    <TableCell className='text-right'>
                      {row.tuLark && !row.daNhapNo ? (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setEntering(row)}
                        >
                          {t('edu.congNo.enter')}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {pages > 1 ? (
        <div className='flex items-center justify-end gap-2'>
          <Button
            size='sm'
            variant='outline'
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t('edu.common.prev')}
          </Button>
          <span className='text-sm'>
            {page} / {pages}
          </span>
          <Button
            size='sm'
            variant='outline'
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t('edu.common.next')}
          </Button>
        </div>
      ) : null}
      {entering ? (
        <EnterDialog
          row={entering}
          onClose={() => setEntering(undefined)}
          onSaved={() => {
            list.reload();
            props.onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

/** Enter what a package loaded from Lark still owes; "Xem trước" shows what is kept before it is saved. */
function EnterDialog(props: {
  readonly row: DebtRow;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [owed, setOwed] = useState(String(props.row.conNo));
  const [preview, setPreview] = useState<EnterPreview>();
  const body = { goiHocId: props.row.goiHocId, conNo: Number(owed) };
  return (
    <FormDialog
      open
      title={t('edu.congNo.enterTitle', { name: props.row.hoTen })}
      description={t('edu.congNo.enterHint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/congNo/nhapConNo', body);
        props.onSaved();
      }}
    >
      <TextField
        id='cong-no-con-no'
        label={t('edu.congNo.owedField')}
        type='number'
        value={owed}
        required
        onChange={(value) => {
          setPreview(undefined);
          setOwed(value);
        }}
      />
      <Button
        type='button'
        variant='outline'
        onClick={() => {
          void post(api, '/congNo/nhapConNo', { ...body, xemTruoc: true })
            .then((answer) =>
              setPreview((answer as { data: EnterPreview }).data),
            )
            .catch(() => setPreview(undefined));
        }}
      >
        {t('edu.thuDot.preview')}
      </Button>
      {preview ? (
        <p className='text-sm' role='status'>
          {t('edu.congNo.previewLine', {
            before: formatMoney(preview.daThuTruoc),
            owed: formatMoney(preview.conNo),
          })}
        </p>
      ) : null}
    </FormDialog>
  );
}
