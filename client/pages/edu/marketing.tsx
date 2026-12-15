import { copyText, useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import {
  CHIEN_DICH_TRANG_THAI,
  MARKETING_SO_NGAY,
  utmLink,
} from '../../../shared/edu-marketing.js';
import { saveCsvStream } from './download.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { formatDayVn, formatMoney } from './format.js';
import { post, text, todayVn, useRequest, useRows } from './kit.js';

interface Campaign {
  readonly id: number;
  readonly ten: string;
  readonly utmCampaign: string;
  readonly kenh: string | null;
  readonly coSoId: number | null;
  readonly batDau: string;
  readonly ketThuc: string | null;
  readonly trangThai: string;
  readonly chiPhiUocTinh: number | null;
  readonly maPhieuChi: string | null;
}

interface Line {
  readonly chienDichId: number | null;
  readonly ten: string;
  readonly lead: number;
  readonly hocThu: number;
  readonly dangKy: number;
  readonly chiPhi: number | null;
  readonly chiPhiMoiLead: number | null;
  readonly chiPhiMoiHocThu: number | null;
  readonly chiPhiMoiDangKy: number | null;
}

interface Draft {
  id?: number;
  ten: string;
  utmCampaign: string;
  kenh: string;
  coSoId: string;
  batDau: string;
  ketThuc: string;
  trangThai: string;
  chiPhiUocTinh: string;
  maPhieuChi: string;
}

const emptyDraft = (): Draft => ({
  ten: '',
  utmCampaign: '',
  kenh: '',
  coSoId: '',
  batDau: todayVn(),
  ketThuc: '',
  trangThai: 'dang_chay',
  chiPhiUocTinh: '',
  maPhieuChi: '',
});

const draftOf = (campaign: Campaign): Draft => ({
  id: campaign.id,
  ten: campaign.ten,
  utmCampaign: campaign.utmCampaign,
  kenh: campaign.kenh ?? '',
  coSoId: campaign.coSoId === null ? '' : String(campaign.coSoId),
  batDau: campaign.batDau,
  ketThuc: campaign.ketThuc ?? '',
  trangThai: campaign.trangThai,
  chiPhiUocTinh:
    campaign.chiPhiUocTinh === null ? '' : String(campaign.chiPhiUocTinh),
  maPhieuChi: campaign.maPhieuChi ?? '',
});

/** Builds a link that carries the marks of a campaign, so its contacts are claimed by it. */
function LinkBuilder(props: {
  readonly campaigns: readonly Campaign[];
}): ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState('https://dsc.edu.vn/');
  const [campaign, setCampaign] = useState('');
  const [source, setSource] = useState('facebook');
  const [medium, setMedium] = useState('bai-viet');
  const link = campaign ? utmLink(page, { source, medium, campaign }) : null;
  return (
    <section className='mt-6 rounded-lg border p-4'>
      <h2 className='mb-3 text-sm font-semibold'>
        {t('edu.marketing.linkTitle')}
      </h2>
      <div className='grid gap-3 sm:grid-cols-2'>
        <TextField
          id='utm-trang'
          label={t('edu.marketing.linkPage')}
          value={page}
          onChange={setPage}
        />
        <SelectField
          id='utm-chien-dich'
          label={t('edu.marketing.campaign')}
          value={campaign}
          onChange={setCampaign}
          options={[
            { value: '', label: t('edu.marketing.choose') },
            ...props.campaigns.map((item) => ({
              value: item.utmCampaign,
              label: item.ten,
            })),
          ]}
        />
        <TextField
          id='utm-source'
          label='utm_source'
          value={source}
          onChange={setSource}
        />
        <TextField
          id='utm-medium'
          label='utm_medium'
          value={medium}
          onChange={setMedium}
        />
      </div>
      {link ? (
        <div className='mt-3 flex flex-wrap items-center gap-2 text-sm'>
          <code className='break-all rounded bg-muted px-2 py-1'>{link}</code>
          <Button
            size='sm'
            variant='outline'
            onClick={() => void copyText(link)}
          >
            {t('edu.marketing.copy')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Marketing campaigns and what they brought (D2-09): contacts, trial lessons and enrolments of the last 30, 90 or 180
 * days, with the estimated cost of each. Counts only: no name of a family is here.
 */
export default function MarketingPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.marketing' },
    action: 'manage',
  });
  const [soNgay, setSoNgay] = useState('90');
  const [draft, setDraft] = useState<Draft>();
  const [failed, setFailed] = useState(false);
  const campaigns = useRequest<{ chienDich: Campaign[] }>(
    '/marketing/chienDich',
    {},
  );
  const report = useRequest<{ dong: Line[] }>('/marketing/hieuQua', {
    soNgay: Number(soNgay),
  });
  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const list =
    campaigns.result.state === 'ready'
      ? (campaigns.result.data.chienDich ?? [])
      : [];
  const lines =
    report.result.state === 'ready' ? (report.result.data.dong ?? []) : [];
  const money = (value: number | null): string =>
    value === null ? '—' : formatMoney(value);
  const branchName = (id: number | null): string =>
    id === null
      ? t('edu.marketing.wholeClub')
      : text(branchRows.find((row) => row.id === id)?.ten);

  const reload = (): void => {
    campaigns.reload();
    report.reload();
  };

  return (
    <PageContainer>
      <PageHeader
        title={t('edu.marketing.title')}
        description={t('edu.marketing.description')}
      />
      <div className='mb-3 flex flex-wrap items-end gap-2'>
        <div className='w-40'>
          <SelectField
            id='marketing-so-ngay'
            label={t('edu.marketing.window')}
            value={soNgay}
            onChange={setSoNgay}
            options={MARKETING_SO_NGAY.map((days) => ({
              value: String(days),
              label: t('edu.marketing.days', { count: days }),
            }))}
          />
        </div>
        <Button
          variant='outline'
          onClick={() => {
            setFailed(false);
            api
              .stream({
                path: '/marketing/xuatCsv',
                method: 'POST',
                json: { soNgay: Number(soNgay) },
              })
              .then((stream) =>
                saveCsvStream(stream, `marketing-${soNgay}-ngay.csv`),
              )
              .catch(() => setFailed(true));
          }}
        >
          {t('edu.marketing.csv')}
        </Button>
        {canManage ? (
          <Button onClick={() => setDraft(emptyDraft())}>
            {t('edu.marketing.create')}
          </Button>
        ) : null}
      </div>
      {failed ||
      campaigns.result.state === 'error' ||
      report.result.state === 'error' ? (
        <p role='alert' className='mb-3 text-sm text-destructive'>
          {t('edu.marketing.loadFailed')}
        </p>
      ) : null}

      <div className='overflow-x-auto rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.marketing.campaign')}</TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.lead')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.trial')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.enrolled')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.cost')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.perLead')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.perTrial')}
              </TableHead>
              <TableHead className='text-right'>
                {t('edu.marketing.perEnrolled')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.chienDichId ?? 0}>
                <TableCell>
                  {line.chienDichId === null
                    ? t('edu.marketing.unclaimed')
                    : line.ten}
                </TableCell>
                <TableCell className='text-right'>{line.lead}</TableCell>
                <TableCell className='text-right'>{line.hocThu}</TableCell>
                <TableCell className='text-right'>{line.dangKy}</TableCell>
                <TableCell className='text-right'>
                  {money(line.chiPhi)}
                </TableCell>
                <TableCell className='text-right'>
                  {money(line.chiPhiMoiLead)}
                </TableCell>
                <TableCell className='text-right'>
                  {money(line.chiPhiMoiHocThu)}
                </TableCell>
                <TableCell className='text-right'>
                  {money(line.chiPhiMoiDangKy)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className='mt-2 text-xs text-muted-foreground'>
        {t('edu.marketing.estimateNote')}
      </p>

      <h2 className='mt-6 mb-2 text-sm font-semibold'>
        {t('edu.marketing.campaigns')}
      </h2>
      {list.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.marketing.empty')}
        </p>
      ) : (
        <ul className='flex flex-col gap-2'>
          {list.map((item) => (
            // ui-component-exception: a short campaign list under the cost table, each line with one Edit action that opens the form, no columns or paging
            <li
              key={item.id}
              className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm'
            >
              <span>
                <span className='font-medium'>{item.ten}</span>
                <span className='text-muted-foreground'>
                  {' '}
                  · {item.utmCampaign} · {branchName(item.coSoId)} ·{' '}
                  {formatDayVn(item.batDau)}
                  {item.ketThuc ? ` – ${formatDayVn(item.ketThuc)}` : ''} ·{' '}
                  {t(`edu.marketing.status.${item.trangThai}`)}
                </span>
              </span>
              {canManage ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => setDraft(draftOf(item))}
                >
                  {t('edu.marketing.edit')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <LinkBuilder campaigns={list} />

      {draft ? (
        <FormDialog
          open
          title={t(draft.id ? 'edu.marketing.edit' : 'edu.marketing.create')}
          onClose={() => setDraft(undefined)}
          onSubmit={async () => {
            await post(api, '/marketing/luu', {
              ...(draft.id ? { id: draft.id } : {}),
              ten: draft.ten,
              utmCampaign: draft.utmCampaign,
              kenh: draft.kenh || null,
              coSoId: draft.coSoId ? Number(draft.coSoId) : null,
              batDau: draft.batDau,
              ketThuc: draft.ketThuc || null,
              trangThai: draft.trangThai,
              chiPhiUocTinh: draft.chiPhiUocTinh
                ? Number(draft.chiPhiUocTinh)
                : null,
              maPhieuChi: draft.maPhieuChi || null,
            });
            reload();
          }}
        >
          <TextField
            id='cd-ten'
            label={t('edu.marketing.name')}
            value={draft.ten}
            required
            onChange={(ten) => setDraft({ ...draft, ten })}
          />
          <TextField
            id='cd-utm'
            label='utm_campaign'
            value={draft.utmCampaign}
            required
            onChange={(utmCampaign) => setDraft({ ...draft, utmCampaign })}
          />
          <TextField
            id='cd-kenh'
            label={t('edu.marketing.channel')}
            value={draft.kenh}
            onChange={(kenh) => setDraft({ ...draft, kenh })}
          />
          <SelectField
            id='cd-co-so'
            label={t('edu.marketing.branch')}
            value={draft.coSoId}
            onChange={(coSoId) => setDraft({ ...draft, coSoId })}
            options={[
              { value: '', label: t('edu.marketing.wholeClub') },
              ...branchRows.map((row) => ({
                value: String(row.id),
                label: text(row.ten),
              })),
            ]}
          />
          <TextField
            id='cd-bat-dau'
            type='date'
            label={t('edu.marketing.start')}
            value={draft.batDau}
            required
            onChange={(batDau) => setDraft({ ...draft, batDau })}
          />
          <TextField
            id='cd-ket-thuc'
            type='date'
            label={t('edu.marketing.end')}
            value={draft.ketThuc}
            onChange={(ketThuc) => setDraft({ ...draft, ketThuc })}
          />
          <SelectField
            id='cd-trang-thai'
            label={t('edu.marketing.statusLabel')}
            value={draft.trangThai}
            onChange={(trangThai) => setDraft({ ...draft, trangThai })}
            options={CHIEN_DICH_TRANG_THAI.map((value) => ({
              value,
              label: t(`edu.marketing.status.${value}`),
            }))}
          />
          <TextField
            id='cd-chi-phi'
            type='number'
            label={t('edu.marketing.estimate')}
            value={draft.chiPhiUocTinh}
            onChange={(chiPhiUocTinh) => setDraft({ ...draft, chiPhiUocTinh })}
          />
          <TextField
            id='cd-phieu-chi'
            label={t('edu.marketing.voucher')}
            value={draft.maPhieuChi}
            onChange={(maPhieuChi) => setDraft({ ...draft, maPhieuChi })}
          />
        </FormDialog>
      ) : null}
    </PageContainer>
  );
}
