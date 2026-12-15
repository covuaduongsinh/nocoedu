import { boardSvgDataUrl } from '@nocoedu/edu-chess';
import { copyText, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useHref } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Label } from '#components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatDay } from '../format.js';
import { SelectField, TextField } from '../form-parts.js';
import { post, text, useErrorMessage, useRequest, useRows } from '../kit.js';

/**
 * Homework by link, the coach's side (D3-06): give a set to a class, hand each student their own link, follow who did
 * what and the class's common wrong moves. The whole feature exists only when the server has it switched on
 * (`EDU_BTVN_PUBLIC_PAGE`): with it off, `/btvn/*` does not exist and nothing here shows.
 */
interface HomeworkRow {
  readonly id: number;
  readonly ten: string;
  readonly lopId: number;
  readonly lopTen: string;
  readonly soBai: number;
  readonly choXemLoiGiai: boolean;
  readonly hanNop: string | null;
  readonly trangThai: 'mo' | 'dong';
  readonly createdAt: string | null;
}

interface HomeworkList {
  readonly tong: number;
  readonly btvn: readonly HomeworkRow[];
}

interface StudentResult {
  readonly hocVienId: number;
  readonly hoTen: string;
  readonly link: {
    readonly trangThai: 'hoat_dong' | 'het_han' | 'thu_hoi';
    readonly hetHan: string | null;
  } | null;
  readonly soDung: number;
  readonly soXemLoiGiai: number;
  readonly soLanSai: number;
  readonly daLam: boolean;
}

interface HomeworkDetail extends HomeworkRow {
  readonly hocVien: readonly StudentResult[];
  /** Students who left or changed class and still hold a live link: no name, only what revoking needs. */
  readonly roiLop: readonly { readonly hocVienId: number }[];
  readonly baiTap: readonly {
    readonly so: number;
    readonly ten: string;
    readonly startFen: string;
    readonly nuocSan: readonly string[];
    readonly soDung: number;
    readonly soXemLoiGiai: number;
    readonly nuocSaiPhoBien: readonly {
      readonly buoc: number;
      readonly san: string;
      readonly soHocVien: number;
      readonly soLan: number;
    }[];
  }[];
}

interface MadeLink {
  readonly hocVienId: number;
  readonly token: string;
  readonly hetHan: string;
}

/** The address a student opens: the token after `#`, so it never reaches a server log. */
function useLinkOf(): (token: string) => string {
  const href = useHref('/bt');
  return (token) => `${new URL(href, window.location.origin).href}#${token}`;
}

/** The links just made, shown once: the server keeps only their hash. */
function LinkList(props: {
  readonly links: readonly MadeLink[];
  readonly names: ReadonlyMap<number, string>;
}): ReactElement {
  const { t } = useTranslation();
  const linkOf = useLinkOf();
  // One link at a time, never all at once: a list pasted into a class chat lets one child play another's homework.
  return (
    <div className='flex flex-col gap-2'>
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.btvn.linksOnce')}
      </p>
      <p role='alert' className='text-sm font-medium text-destructive'>
        {t('edu.btvn.sendPrivately')}
      </p>
      <ul className='max-h-64 overflow-y-auto rounded-md border text-sm'>
        {props.links.map((link) => (
          <li
            key={link.hocVienId}
            className='flex items-center justify-between gap-2 border-b px-3 py-2 last:border-b-0'
          >
            <span className='font-medium'>
              {props.names.get(link.hocVienId) ?? link.hocVienId}
            </span>
            <Button
              size='sm'
              variant='outline'
              aria-label={t('edu.btvn.copyOne', {
                name: props.names.get(link.hocVienId) ?? '',
              })}
              onClick={() => void copyText(linkOf(link.token))}
            >
              {t('edu.btvn.copy')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Give a set to a class: name, class, due day, whether the solution may be shown, how long the links last. */
export function GiveHomework(props: {
  readonly setId: number;
  readonly setName: string;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const classes = useRows('lop');
  const classRows =
    classes.loaded.state === 'ready'
      ? classes.loaded.rows.filter((row) => text(row.trangThai) !== 'da_dong')
      : [];
  const [ten, setTen] = useState(props.setName);
  const [lopId, setLopId] = useState('');
  const [hanNop, setHanNop] = useState('');
  const [soNgay, setSoNgay] = useState('14');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [made, setMade] = useState<{
    links: readonly MadeLink[];
    names: ReadonlyMap<number, string>;
  }>();

  const give = async (): Promise<void> => {
    if (busy || !lopId) return;
    setBusy(true);
    setError(undefined);
    try {
      const created = (await post(api, '/btvn/tao', {
        ten,
        boBaiTapId: props.setId,
        lopId: Number(lopId),
        hanNop: hanNop || null,
        choXemLoiGiai: reveal,
      })) as { data: { id: number } };
      const links = (await post(api, '/btvn/taoLink', {
        id: created.data.id,
        soNgay: Number(soNgay),
      })) as { data: { link: MadeLink[] } };
      const detail = (await post(api, '/btvn/chiTiet', {
        id: created.data.id,
      })) as { data: HomeworkDetail };
      setMade({
        links: links.data.link,
        names: new Map(detail.data.hocVien.map((s) => [s.hocVienId, s.hoTen])),
      });
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('edu.btvn.giveTitle', { name: props.setName })}
          </DialogTitle>
          <DialogDescription>{t('edu.btvn.giveHint')}</DialogDescription>
        </DialogHeader>
        {made ? (
          <LinkList links={made.links} names={made.names} />
        ) : (
          <FeedbackForm
            id='btvn-giao'
            className='flex flex-col gap-4'
            onSubmit={give}
            submitting={busy}
          >
            <TextField
              id='btvn-ten'
              label={t('edu.btvn.name')}
              value={ten}
              onChange={setTen}
              required
            />
            <SelectField
              id='btvn-lop'
              label={t('edu.btvn.class')}
              value={lopId}
              onChange={setLopId}
              allowEmpty
              required
              options={classRows.map((row) => ({
                value: text(row.id),
                label: text(row.ten),
              }))}
            />
            <TextField
              id='btvn-han'
              type='date'
              label={t('edu.btvn.due')}
              value={hanNop}
              onChange={setHanNop}
            />
            <SelectField
              id='btvn-so-ngay'
              label={t('edu.btvn.linkDays')}
              value={soNgay}
              onChange={setSoNgay}
              options={['7', '14', '30', '60'].map((value) => ({
                value,
                label: t('edu.btvn.days', { count: Number(value) }),
              }))}
            />
            <div className='flex items-center gap-2'>
              <Checkbox
                id='btvn-xem-loi-giai'
                checked={reveal}
                onCheckedChange={(checked) => setReveal(checked === true)}
              />
              <Label htmlFor='btvn-xem-loi-giai' className='text-sm'>
                {t('edu.btvn.allowReveal')}
              </Label>
            </div>
            {error ? (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            ) : null}
          </FeedbackForm>
        )}
        <DialogFooter>
          <Button variant='outline' onClick={props.onClose}>
            {made ? t('edu.btvn.done') : t('edu.btvn.cancel')}
          </Button>
          {made ? null : (
            <Button type='submit' form='btvn-giao' disabled={busy || !lopId}>
              {t('edu.btvn.give')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const LINK_STATE_KEYS = {
  hoat_dong: 'edu.btvn.linkActive',
  het_han: 'edu.btvn.linkExpired',
  thu_hoi: 'edu.btvn.linkRevoked',
} as const;

/** One homework: who did what, their links, and per exercise the solution and the class's common wrong moves. */
function HomeworkDetailDialog(props: {
  readonly id: number;
  readonly canManage: boolean;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const detail = useRequest<HomeworkDetail>('/btvn/chiTiet', { id: props.id });
  const data = detail.result.state === 'ready' ? detail.result.data : undefined;
  const [made, setMade] = useState<readonly MadeLink[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const names = new Map(data?.hocVien.map((s) => [s.hocVienId, s.hoTen]));
  const open = data?.trangThai === 'mo';

  const act = async (path: string, json: object): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const answer = (await post(api, path, json)) as {
        data: { link?: MadeLink[] };
      };
      if (answer.data.link) setMade(answer.data.link);
      detail.reload();
      props.onChanged();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(value) => (value ? undefined : props.onClose())}
    >
      <DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle>{data?.ten ?? t('edu.btvn.title')}</DialogTitle>
          <DialogDescription>
            {data
              ? t('edu.btvn.detailHint', {
                  lop: data.lopTen,
                  soBai: data.soBai,
                })
              : null}
          </DialogDescription>
        </DialogHeader>
        {detail.result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.btvn.loadFailed')}
          </p>
        ) : null}
        {made ? <LinkList links={made} names={names} /> : null}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        {data ? (
          <>
            <div className='overflow-x-auto rounded-lg border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('edu.btvn.student')}</TableHead>
                    <TableHead className='text-right'>
                      {t('edu.btvn.solved')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.btvn.mistakes')}
                    </TableHead>
                    <TableHead>{t('edu.btvn.link')}</TableHead>
                    {props.canManage && open ? <TableHead /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.hocVien.map((student) => (
                    <TableRow key={student.hocVienId}>
                      <TableCell className='font-medium'>
                        {student.hoTen}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {student.daLam
                          ? `${student.soDung}/${data.soBai}`
                          : t('edu.btvn.notStarted')}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {student.soLanSai}
                      </TableCell>
                      <TableCell>
                        {student.link
                          ? t(LINK_STATE_KEYS[student.link.trangThai])
                          : t('edu.btvn.noLink')}
                      </TableCell>
                      {props.canManage && open ? (
                        <TableCell className='text-right'>
                          <div className='flex justify-end gap-2'>
                            <Button
                              size='sm'
                              variant='outline'
                              disabled={busy}
                              aria-label={t('edu.btvn.newLinkFor', {
                                name: student.hoTen,
                              })}
                              onClick={() =>
                                void act('/btvn/taoLink', {
                                  id: props.id,
                                  hocVienIds: [student.hocVienId],
                                })
                              }
                            >
                              {t('edu.btvn.newLink')}
                            </Button>
                            {student.daLam ? (
                              <Button
                                size='sm'
                                variant='outline'
                                disabled={busy}
                                aria-label={t('edu.btvn.resetFor', {
                                  name: student.hoTen,
                                })}
                                onClick={() =>
                                  void act('/btvn/taoLink', {
                                    id: props.id,
                                    hocVienIds: [student.hocVienId],
                                    datLai: true,
                                  })
                                }
                              >
                                {t('edu.btvn.reset')}
                              </Button>
                            ) : null}
                            {student.link?.trangThai === 'hoat_dong' ? (
                              <Button
                                size='sm'
                                variant='outline'
                                disabled={busy}
                                aria-label={t('edu.btvn.revokeFor', {
                                  name: student.hoTen,
                                })}
                                onClick={() =>
                                  void act('/btvn/thuHoi', {
                                    id: props.id,
                                    hocVienId: student.hocVienId,
                                  })
                                }
                              >
                                {t('edu.btvn.revoke')}
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {data.roiLop.length ? (
              <div className='flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm'>
                <span>
                  {t('edu.btvn.leftClass', { count: data.roiLop.length })}
                </span>
                {props.canManage ? (
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        for (const left of data.roiLop)
                          await act('/btvn/thuHoi', {
                            id: props.id,
                            hocVienId: left.hocVienId,
                          });
                      })()
                    }
                  >
                    {t('edu.btvn.revokeLeft')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            <h3 className='mt-2 text-sm font-semibold'>
              {t('edu.btvn.commonWrong')}
            </h3>
            <ol className='flex flex-col gap-3'>
              {data.baiTap.map((exercise) => (
                <li
                  key={exercise.so}
                  className='flex gap-3 rounded-md border p-2'
                >
                  <img
                    src={boardSvgDataUrl({
                      fen: exercise.startFen,
                      palette: 'classic',
                      coordinates: false,
                      size: 64,
                    })}
                    alt=''
                    className='size-16 shrink-0'
                  />
                  <div className='flex min-w-0 flex-col gap-1 text-sm'>
                    <span className='font-medium'>
                      {exercise.so + 1}. {exercise.ten}
                    </span>
                    <span className='text-muted-foreground'>
                      {t('edu.btvn.answer')}: {exercise.nuocSan.join(' ')}
                    </span>
                    <span>
                      {t('edu.btvn.solvedBy', { count: exercise.soDung })}
                    </span>
                    {exercise.nuocSaiPhoBien.length ? (
                      <ul className='flex flex-wrap gap-2'>
                        {exercise.nuocSaiPhoBien.map((wrong) => (
                          <li
                            key={`${wrong.buoc}:${wrong.san}`}
                            className='rounded bg-muted px-2 py-0.5'
                          >
                            {t('edu.btvn.wrongMove', {
                              move: wrong.san,
                              step: wrong.buoc + 1,
                              count: wrong.soHocVien,
                            })}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className='text-muted-foreground'>
                        {t('edu.btvn.noWrong')}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        <DialogFooter>
          {props.canManage && open ? (
            <>
              <Button
                variant='outline'
                disabled={busy}
                onClick={() => void act('/btvn/taoLink', { id: props.id })}
              >
                {t('edu.btvn.linksForAll')}
              </Button>
              <Button
                variant='destructive'
                disabled={busy}
                onClick={() => void act('/btvn/dong', { id: props.id })}
              >
                {t('edu.btvn.close')}
              </Button>
            </>
          ) : null}
          <Button variant='outline' onClick={props.onClose}>
            {t('edu.btvn.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The "Homework by link" tab of the library: the homework of the classes the caller sees, newest first. */
export function HomeworkTab(props: {
  readonly canManage: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const list = useRequest<HomeworkList>('/btvn/danhSach', {
    trang: page,
    limit: 25,
  });
  const { reload } = list;
  const [opened, setOpened] = useState<number>();
  const data = list.result.state === 'ready' ? list.result.data : undefined;
  const pages = Math.max(1, Math.ceil((data?.tong ?? 0) / 25));
  return (
    <>
      <p className='mb-3 text-sm text-muted-foreground'>
        {t('edu.btvn.tabHint')}
      </p>
      {list.result.state === 'error' ? (
        <p role='alert' className='mb-3 text-sm text-destructive'>
          {t('edu.btvn.loadFailed')}
        </p>
      ) : null}
      <div className='overflow-x-auto rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.btvn.name')}</TableHead>
              <TableHead>{t('edu.btvn.class')}</TableHead>
              <TableHead className='text-right'>
                {t('edu.btvn.count')}
              </TableHead>
              <TableHead>{t('edu.btvn.due')}</TableHead>
              <TableHead>{t('edu.btvn.state')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.btvn.map((row) => (
              <TableRow key={row.id}>
                <TableCell className='font-medium'>{row.ten}</TableCell>
                <TableCell>{row.lopTen}</TableCell>
                <TableCell className='text-right tabular-nums'>
                  {row.soBai}
                </TableCell>
                <TableCell>
                  {row.hanNop ? formatDay(row.hanNop) : '—'}
                </TableCell>
                <TableCell>
                  {row.trangThai === 'mo'
                    ? t('edu.btvn.stateOpen')
                    : t('edu.btvn.stateClosed')}
                </TableCell>
                <TableCell className='text-right'>
                  <Button
                    size='sm'
                    variant='outline'
                    aria-label={t('edu.btvn.openOne', { name: row.ten })}
                    onClick={() => setOpened(row.id)}
                  >
                    {t('edu.btvn.open')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {data && data.btvn.length === 0 ? (
        <p className='mt-3 text-sm text-muted-foreground'>
          {t('edu.btvn.none')}
        </p>
      ) : null}
      {pages > 1 ? (
        <div className='mt-3 flex items-center justify-end gap-2 text-sm'>
          <Button
            size='sm'
            variant='outline'
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t('edu.baiTapCo.previous')}
          </Button>
          <span className='tabular-nums'>
            {page}/{pages}
          </span>
          <Button
            size='sm'
            variant='outline'
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t('edu.baiTapCo.next')}
          </Button>
        </div>
      ) : null}
      {opened === undefined ? null : (
        <HomeworkDetailDialog
          id={opened}
          canManage={props.canManage}
          onClose={() => setOpened(undefined)}
          onChanged={reload}
        />
      )}
    </>
  );
}
