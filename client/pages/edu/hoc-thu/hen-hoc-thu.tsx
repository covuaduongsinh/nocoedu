import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Label } from '#components/ui/label';

import { isOpenLienHe } from '../../../../shared/edu-lien-he-status.js';
import { ClassFullWarning } from '../si-so-canh-bao.js';
import { useClassSizes } from '../si-so.js';
import { useLinkEndedNotice } from '../cong-phu-huynh/link-ended-notice.js';
import { formatTime } from '../format.js';
import { FormDialog, SelectField, TextField } from '../form-parts.js';
import { post, text, todayVn, useRows, type Row } from '../kit.js';

/** 2 = Monday … 7 = Saturday, 8 = Sunday, as `eduLopLich.thu`. */
function weekdayNumber(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 8 : day + 1;
}

function BookDialog({
  contact,
  onClose,
  onDone,
}: {
  readonly contact: Row;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const noticeLinkEnded = useLinkEndedNotice();
  const converted = Number(contact.hocVienId) > 0;
  const classes = useRows('lop').loaded;
  const sizes = useClassSizes();
  const slots = useRows('lopLich').loaded;
  const [tenCon, setTenCon] = useState('');
  const [namSinh, setNamSinh] = useState('');
  const [lopId, setLopId] = useState('');
  const [ngay, setNgay] = useState('');
  const [gio, setGio] = useState('');
  const [agreed, setAgreed] = useState(false);

  const classOptions = (classes.state === 'ready' ? classes.rows : [])
    .filter(
      (row) =>
        Number(row.coSoId) === Number(contact.coSoId) &&
        row.trangThai !== 'da_dong',
    )
    .map((row) => ({
      value: String(row.id),
      label: sizes.label(row.id, text(row.ten)),
    }));
  const timeOptions = (slots.state === 'ready' ? slots.rows : [])
    .filter(
      (row) =>
        String(row.lopId) === lopId &&
        ngay !== '' &&
        Number(row.thu) === weekdayNumber(ngay),
    )
    .map((row) => ({
      value: text(row.gioBatDau).slice(0, 5),
      label: formatTime(text(row.gioBatDau)),
    }));

  return (
    <FormDialog
      open
      title={t('edu.hocThu.bookTitle', { name: text(contact.hoTen) })}
      description={t(
        converted ? 'edu.hocThu.rebookHint' : 'edu.hocThu.bookHint',
      )}
      submitLabel={t('edu.hocThu.book')}
      onClose={onClose}
      onSubmit={async () => {
        noticeLinkEnded(
          await post(api, '/lienHe/henHocThu', {
            lienHeId: contact.id,
            ...(converted
              ? {}
              : { tenCon: tenCon.trim(), namSinh: Number(namSinh) }),
            lopId: Number(lopId),
            ngay,
            ...(gio ? { gio } : {}),
            dongY: agreed,
          }),
        );
        onDone();
      }}
    >
      {converted ? null : (
        <>
          <TextField
            id='ht-ten-con'
            label={t('edu.hocThu.childName')}
            value={tenCon}
            required
            onChange={setTenCon}
          />
          <TextField
            id='ht-nam-sinh'
            label={t('edu.hocThu.birthYear')}
            type='number'
            min='1950'
            value={namSinh}
            required
            onChange={setNamSinh}
          />
        </>
      )}
      <SelectField
        id='ht-lop'
        label={t('edu.hocThu.class')}
        value={lopId}
        required
        options={classOptions}
        onChange={(value) => {
          setLopId(value);
          setGio('');
        }}
      />
      <ClassFullWarning text={sizes.warning(lopId)} />
      <TextField
        id='ht-ngay'
        label={t('edu.hocThu.date')}
        type='date'
        min={todayVn()}
        value={ngay}
        required
        onChange={(value) => {
          setNgay(value);
          setGio('');
        }}
      />
      {lopId && ngay ? (
        timeOptions.length > 0 ? (
          <SelectField
            id='ht-gio'
            label={t('edu.hocThu.time')}
            value={gio}
            allowEmpty
            options={timeOptions}
            onChange={setGio}
          />
        ) : (
          <p className='text-xs text-muted-foreground'>
            {t('edu.hocThu.noTime')}
          </p>
        )
      ) : null}
      <div className='flex items-start gap-2'>
        <Checkbox
          id='ht-dong-y'
          checked={agreed}
          required
          onCheckedChange={(checked) => setAgreed(checked === true)}
        />
        <Label htmlFor='ht-dong-y' className='text-sm leading-snug'>
          {t('edu.hocThu.consent')}
        </Label>
      </div>
    </FormDialog>
  );
}

/**
 * What an admissions card offers about a trial lesson (D2-02a): book one without retyping the family, open the file of
 * the child once it exists, and enrol him.
 */
export function TrialActions({
  contact,
  onChanged,
}: {
  readonly contact: Row;
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canBook } = useCan({
    resource: { type: 'composite', id: 'edu.hocThu' },
    action: 'manage',
  });
  const { can: canEnrol } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  const [booking, setBooking] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const hocVienId = Number(contact.hocVienId) || 0;
  const open = isOpenLienHe(contact.trangThai);
  if (!hocVienId && !(canBook && open)) return null;

  return (
    <div className='flex flex-wrap items-center gap-1.5'>
      {canBook && open ? (
        <Button
          size='sm'
          variant='outline'
          className='h-6 px-2 text-[11px]'
          onClick={() => setBooking(true)}
        >
          {t('edu.hocThu.book')}
        </Button>
      ) : null}
      {hocVienId ? (
        <RecordLink
          to={`/hoc-vien/${hocVienId}`}
          className='text-[11px] text-primary hover:underline'
        >
          {t('edu.hocThu.file')}
        </RecordLink>
      ) : null}
      {canEnrol && hocVienId && contact.trangThai === 'hen_hoc_thu' ? (
        <Button
          size='sm'
          variant='outline'
          className='h-6 px-2 text-[11px]'
          onClick={() => setEnrolling(true)}
        >
          {t('edu.hocThu.enrol')}
        </Button>
      ) : null}
      {booking ? (
        <BookDialog
          contact={contact}
          onClose={() => setBooking(false)}
          onDone={onChanged}
        />
      ) : null}
      {enrolling ? (
        <FormDialog
          open
          title={t('edu.hocThu.enrol')}
          description={t('edu.hocThu.enrolHint')}
          submitLabel={t('edu.hocThu.enrol')}
          onClose={() => setEnrolling(false)}
          onSubmit={async () => {
            await post(api, '/hocVien/batDauHoc', { id: hocVienId });
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
