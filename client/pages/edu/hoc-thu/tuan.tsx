import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

import {
  HOC_THU_KET_QUA,
  HOC_THU_NHAN_XET_MAX,
  LY_DO_KHONG_CHOT,
} from '../../../../shared/edu-hoc-thu.js';
import { FormDialog, SelectField, TextField } from '../form-parts.js';
import { formatDayVn } from '../format.js';
import { post, text, todayVn, useRequest, useRows } from '../kit.js';
import { addDaysTo, weekStart } from './tuan-ngay.js';

interface Trial {
  readonly id: number;
  readonly hocVienId: number;
  readonly hoTen: string;
  readonly namSinh: number;
  readonly lopTen: string;
  readonly coSoTen: string;
  readonly ngay: string;
  readonly gio: string | null;
  readonly ketQua: string | null;
  readonly nhanXetNgan: string | null;
  readonly den: 'da_den' | 'vang' | 'chua_diem_danh';
}

interface Week {
  readonly coGhiKetQua?: boolean;
  readonly coGhiNhanXet?: boolean;
  readonly hocThu: readonly Trial[];
}

interface Draft {
  readonly trial: Trial;
  readonly ketQua: string;
  readonly lyDo: string;
  readonly nhanXetNgan: string;
}

/**
 * The week of trial lessons (D2-02b): who comes on which day, whether they came, and what came of it. The week and the
 * branch are in the address (`?tuan=&coSo=`). A coach sees the lessons of their classes and writes the note; the
 * outcome is the manager's.
 */
export default function HocThuTuanPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [params, setParams] = useSearchParams();
  const today = todayVn();
  const asked = params.get('tuan') ?? '';
  const monday = weekStart(/^\d{4}-\d{2}-\d{2}$/u.test(asked) ? asked : today);
  const coSo = params.get('coSo') ?? '';
  const sunday = addDaysTo(monday, 6);

  const setParam = (key: string, value: string): void => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const { result, reload } = useRequest<Week>('/hocThu/danhSach', {
    tuNgay: monday,
    denNgay: sunday,
    ...(coSo ? { coSoId: Number(coSo) } : {}),
  });
  const week = result.state === 'ready' ? result.data : undefined;
  const [draft, setDraft] = useState<Draft>();

  const days = Array.from({ length: 7 }, (_, index) =>
    addDaysTo(monday, index),
  );

  return (
    <PageContainer>
      <PageHeader
        title={t('edu.hocThu.weekTitle')}
        description={t('edu.hocThu.weekHint')}
      />
      <div className='mb-4 flex flex-wrap items-end gap-2'>
        <Button
          variant='outline'
          onClick={() => setParam('tuan', addDaysTo(monday, -7))}
        >
          {t('edu.hocThu.previousWeek')}
        </Button>
        <Button variant='outline' onClick={() => setParam('tuan', '')}>
          {t('edu.hocThu.thisWeek')}
        </Button>
        <Button
          variant='outline'
          onClick={() => setParam('tuan', addDaysTo(monday, 7))}
        >
          {t('edu.hocThu.nextWeek')}
        </Button>
        <div className='w-56'>
          <SelectField
            id='hoc-thu-co-so'
            label={t('edu.hocThu.branch')}
            value={coSo}
            onChange={(value) => setParam('coSo', value)}
            options={[
              { value: '', label: t('edu.hocThu.allBranches') },
              ...branchRows.map((row) => ({
                value: String(row.id),
                label: text(row.ten),
              })),
            ]}
          />
        </div>
        <p className='pb-2 text-sm text-muted-foreground'>
          {formatDayVn(monday)} – {formatDayVn(sunday)}
        </p>
      </div>

      {result.state === 'loading' ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : !week ? (
        <div className='flex items-center gap-2 text-sm text-destructive'>
          <span role='alert'>{t('edu.hocThu.loadFailed')}</span>
          <Button size='sm' variant='outline' onClick={reload}>
            {t('edu.hocThu.retry')}
          </Button>
        </div>
      ) : week.hocThu.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.hocThu.empty')}</p>
      ) : (
        <div className='flex flex-col gap-4'>
          {days.map((day) => {
            const rows = week.hocThu.filter((row) => row.ngay === day);
            if (rows.length === 0) return null;
            return (
              <section key={day} aria-label={formatDayVn(day)}>
                <h2 className='mb-2 text-sm font-semibold'>
                  {formatDayVn(day)}
                  {day === today ? ` · ${t('edu.hocThu.today')}` : ''}
                </h2>
                <ul className='flex flex-col gap-2'>
                  {rows.map((row) => (
                    // ui-component-exception: Trials grouped under per-day headings, each row with its own record action; a day-sectioned agenda, not one flat record table
                    <li
                      key={row.id}
                      className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm'
                    >
                      <div className='min-w-0'>
                        <p>
                          <span className='text-muted-foreground'>
                            {row.gio ?? '--:--'}{' '}
                          </span>
                          <RecordLink
                            to={`/hoc-vien/${row.hocVienId}`}
                            className='font-medium hover:underline'
                          >
                            {row.hoTen}
                          </RecordLink>
                          <span className='text-muted-foreground'>
                            {' '}
                            · {row.namSinh} · {row.lopTen} · {row.coSoTen}
                          </span>
                        </p>
                        {row.nhanXetNgan ? (
                          <p className='text-muted-foreground'>
                            {row.nhanXetNgan}
                          </p>
                        ) : null}
                      </div>
                      <div className='flex flex-wrap items-center gap-2'>
                        <StatusBadge>
                          {t(`edu.hocThu.den.${row.den}`)}
                        </StatusBadge>
                        {row.ketQua ? (
                          <StatusBadge tone='info'>
                            {t(`edu.hocThu.ketQua.${row.ketQua}`)}
                          </StatusBadge>
                        ) : null}
                        {row.ngay <= today &&
                        (week.coGhiKetQua || week.coGhiNhanXet) ? (
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() =>
                              setDraft({
                                trial: row,
                                ketQua: row.ketQua ?? '',
                                lyDo: '',
                                nhanXetNgan: row.nhanXetNgan ?? '',
                              })
                            }
                          >
                            {t('edu.hocThu.record')}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {draft ? (
        <FormDialog
          open
          title={t('edu.hocThu.recordTitle', { name: draft.trial.hoTen })}
          onClose={() => setDraft(undefined)}
          onSubmit={async () => {
            const outcomeChanged =
              week?.coGhiKetQua === true &&
              draft.ketQua !== '' &&
              (draft.ketQua !== (draft.trial.ketQua ?? '') ||
                draft.lyDo !== '');
            await post(api, '/hocThu/ketQua', {
              id: draft.trial.id,
              ...(week?.coGhiNhanXet
                ? { nhanXetNgan: draft.nhanXetNgan.trim() }
                : {}),
              ...(outcomeChanged
                ? {
                    ketQua: draft.ketQua,
                    ...(draft.lyDo ? { lyDo: draft.lyDo } : {}),
                  }
                : {}),
            });
            reload();
          }}
        >
          {week?.coGhiNhanXet ? (
            <TextField
              id='hoc-thu-nhan-xet'
              label={t('edu.hocThu.note', { max: HOC_THU_NHAN_XET_MAX })}
              value={draft.nhanXetNgan}
              onChange={(nhanXetNgan) =>
                setDraft({
                  ...draft,
                  nhanXetNgan: nhanXetNgan.slice(0, HOC_THU_NHAN_XET_MAX),
                })
              }
            />
          ) : null}
          {week?.coGhiKetQua ? (
            <SelectField
              id='hoc-thu-ket-qua'
              label={t('edu.hocThu.outcome')}
              value={draft.ketQua}
              onChange={(ketQua) => setDraft({ ...draft, ketQua })}
              options={[
                { value: '', label: t('edu.hocThu.noOutcome') },
                ...HOC_THU_KET_QUA.map((value) => ({
                  value,
                  label: t(`edu.hocThu.ketQua.${value}`),
                })),
              ]}
            />
          ) : null}
          {week?.coGhiKetQua && draft.ketQua === 'khong_dang_ky' ? (
            <SelectField
              id='hoc-thu-ly-do'
              label={t('edu.hocThu.reason')}
              value={draft.lyDo}
              onChange={(lyDo) => setDraft({ ...draft, lyDo })}
              options={[
                { value: '', label: t('edu.hocThu.chooseReason') },
                ...LY_DO_KHONG_CHOT.map((value) => ({
                  value,
                  label: t(`edu.hocThu.lyDo.${value}`),
                })),
              ]}
            />
          ) : null}
        </FormDialog>
      ) : null}
    </PageContainer>
  );
}
