import { copyText, useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { buildSort } from '@nocobase/repository-input';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';
import { Textarea } from '#components/ui/textarea';

import { AttendanceStatusBadge } from './edu-ui-parts.js';
import { SelectField, TextField } from './form-parts.js';
import {
  post,
  text,
  todayVn,
  useErrorMessage,
  useRows,
  type Row,
} from './kit.js';
import { ClassDrafts } from './nhan-xet-ca-lop.js';
import { PendingTab, UnpublishButton } from './nhan-xet-phat-hanh.js';

/** The periodic reviews of a year: one after every five attended sessions. */
const ROUNDS = Array.from({ length: 99 }, (_, index) => String(index + 1));
/** One page of comments, and the most pages read: far above one comment per student of the club. */
const COMMENT_PAGE = 100;
const COMMENT_PAGES = 50;
const byId = buildSort((sort) => sort.field('id').asc());

/** The saved comment the box of a student shows. */
interface Saved {
  readonly id: number;
  readonly published: boolean;
  readonly own: boolean;
}

/**
 * Monthly comments (`/nhan-xet`). Everybody who may open the page writes; who may publish also has the tab
 * "Chờ phát hành" (`?tab=cho-phat-hanh`).
 */
export default function NhanXetPage(): ReactElement {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { can: canPublish } = useCan({
    resource: { type: 'composite', id: 'edu.nhanXet' },
    action: 'publish',
  });
  const pending = canPublish && params.get('tab') === 'cho-phat-hanh';
  const tabs = canPublish ? (
    <Tabs
      value={pending ? 'cho-phat-hanh' : 'viet'}
      onValueChange={(value) =>
        setParams(value === 'cho-phat-hanh' ? { tab: 'cho-phat-hanh' } : {})
      }
    >
      <TabsList aria-label={t('edu.nhanXet.title')}>
        <TabsTrigger value='viet'>{t('edu.nhanXet.tab.write')}</TabsTrigger>
        <TabsTrigger value='cho-phat-hanh'>
          {t('edu.nhanXet.tab.pending')}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  ) : null;

  return pending ? (
    <PageContainer className='mx-auto max-w-4xl'>
      <PageHeader
        title={t('edu.nhanXet.title')}
        description={t('edu.nhanXet.description')}
      />
      <PendingTab tabs={tabs} />
    </PageContainer>
  ) : (
    <WriteTab tabs={tabs} canPublish={canPublish} />
  );
}

/**
 * A coach writes one comment per student for the month; "Export text" builds the message to paste into Zalo (there is
 * no Zalo integration) and the export is logged on the server. A published comment is read-only until it is withdrawn.
 */
function WriteTab({
  tabs,
  canPublish,
}: {
  readonly tabs: ReactNode;
  readonly canPublish: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  const api = useApiClient();
  const message = useErrorMessage();
  const students = useRows('hocVien');
  const { can: canWrite } = useCan({
    resource: { type: 'composite', id: 'edu.nhanXet' },
    action: 'write',
  });
  // What the comment is about: a month, the periodic review after five sessions (`K1`…`K99`) or the year-end summary
  // (`CN`). The server keeps it in one key (`2026-05`, `2026-K3`, `2026-CN`).
  const [kind, setKind] = useState<'thang' | 'dinhKy' | 'cuoiNam'>('thang');
  const [monthValue, setMonthValue] = useState(() => todayVn().slice(0, 7));
  const [year, setYear] = useState(() => todayVn().slice(0, 4));
  const [round, setRound] = useState('1');
  const month =
    kind === 'thang'
      ? monthValue
      : kind === 'dinhKy'
        ? `${year}-K${round}`
        : `${year}-CN`;
  const periodValid = /^\d{4}-(0[1-9]|1[0-2]|K[1-9]\d?|CN)$/u.test(month);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [status, setStatus] = useState<
    Record<number, 'saved' | 'error' | 'noData'>
  >({});
  const [saveError, setSaveError] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState<Record<number, Saved>>({});
  const [exported, setExported] = useState<{ ma: string; vanBan: string }[]>();
  const [error, setError] = useState<string>();
  const [historyModal, setHistoryModal] = useState<{
    student: Row;
    data: {
      danhSach: {
        diemDanhId: number;
        buoiHocId: number;
        ngay: string;
        gioBatDau: string;
        lopTen: string;
        trangThai: string;
        daLamBtvn: boolean;
        nhanXet: string;
        yThucDiem: number | null;
      }[];
      thongKe: {
        tongBuoi: number;
        soBuoiCoMat: number;
        soBuoiVang: number;
        tyLeLamBtvn: number;
        diemYThucTb: number | null;
        cacNhanXet: string[];
      };
    };
  } | null>(null);
  const [filling, setFilling] = useState<Record<number, boolean>>({});
  // Read the comments again after the drafts of a class were made.
  const [version, setVersion] = useState(0);

  const fillFromLessons = async (student: Row): Promise<void> => {
    setFilling((prev) => ({ ...prev, [student.id]: true }));
    try {
      const res = await api.request<{ data: { goiY: string } }>({
        path: '/nhanXet/aiGoiY',
        method: 'POST',
        json: { hocVienId: student.id, thang: month },
      });
      // Nothing in the register: what the coach has typed stays.
      if (!res.data.goiY) {
        setStatus((s) => ({ ...s, [student.id]: 'noData' }));
        return;
      }
      setDrafts((prev) => ({ ...prev, [student.id]: res.data.goiY }));
    } catch (err) {
      console.error(err);
    } finally {
      setFilling((prev) => ({ ...prev, [student.id]: false }));
    }
  };

  const openHistory = async (student: Row): Promise<void> => {
    try {
      const res = await api.request<{
        data: {
          danhSach: {
            diemDanhId: number;
            buoiHocId: number;
            ngay: string;
            gioBatDau: string;
            lopTen: string;
            trangThai: string;
            daLamBtvn: boolean;
            nhanXet: string;
            yThucDiem: number | null;
          }[];
          thongKe: {
            tongBuoi: number;
            soBuoiCoMat: number;
            soBuoiVang: number;
            tyLeLamBtvn: number;
            diemYThucTb: number | null;
            cacNhanXet: string[];
          };
        };
      }>({
        path: '/nhanXet/lichSuBuoiHoc',
        method: 'POST',
        json: { hocVienId: student.id, thang: month },
      });
      setHistoryModal({ student, data: res.data });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!periodValid) return;
    let live = true;
    // Every comment of the period, page by page: the club writes more than one page of them.
    const readAll = async (): Promise<Record<string, unknown>[]> => {
      const all: Record<string, unknown>[] = [];
      for (let page = 0; page < COMMENT_PAGES; page += 1) {
        const response = await api.request<{
          data: Record<string, unknown>[];
        }>({
          path: '/nhanXetThang/findMany',
          method: 'POST',
          json: {
            filter: { thang: month },
            sort: byId,
            limit: COMMENT_PAGE,
            offset: page * COMMENT_PAGE,
          },
        });
        all.push(...response.data);
        if (response.data.length < COMMENT_PAGE) break;
      }
      return all;
    };
    readAll()
      .then((comments) => {
        if (!live) return;
        // Several people may have written about one student: the caller's own comment is the one saving changes.
        const shown = new Map<number, Record<string, unknown>>();
        for (const row of comments) {
          const id = Number(row.hocVienId);
          if (!shown.has(id) || row.hlvId === userId) shown.set(id, row);
        }
        setDrafts(
          Object.fromEntries(
            [...shown].map(([id, row]) => [id, text(row.noiDung)]),
          ),
        );
        setSaved(
          Object.fromEntries(
            [...shown].map(([id, row]) => [
              id,
              {
                id: Number(row.id),
                published: row.trangThai === 'da_phat_hanh',
                own: row.hlvId === userId,
              },
            ]),
          ),
        );
        setStatus({});
      })
      .catch(() => {
        if (!live) return;
        setDrafts({});
        setSaved({});
      });
    return () => {
      live = false;
    };
  }, [api, month, periodValid, userId, version]);

  const rows =
    students.loaded.state === 'ready'
      ? students.loaded.rows.filter((r) => r.trangThai === 'dang_hoc')
      : [];

  const save = async (id: number): Promise<void> => {
    const noiDung = (drafts[id] ?? '').trim();
    if (!noiDung) return;
    if (!periodValid) return;
    try {
      await post(api, '/nhanXet/luu', { hocVienId: id, thang: month, noiDung });
      setStatus((s) => ({ ...s, [id]: 'saved' }));
    } catch (cause) {
      setSaveError((s) => ({ ...s, [id]: message(cause) }));
      setStatus((s) => ({ ...s, [id]: 'error' }));
    }
  };
  const exportText = async (): Promise<void> => {
    setError(undefined);
    try {
      const response = (await post(api, '/nhanXet/xuatVanBan', {
        thang: month,
      })) as {
        data: { danhSach: { ma: string; vanBan: string }[] };
      };
      setExported(response.data.danhSach);
    } catch (cause) {
      setError(message(cause));
    }
  };

  return (
    <PageContainer className='mx-auto max-w-4xl'>
      <PageHeader
        title={t('edu.nhanXet.title')}
        description={t('edu.nhanXet.description')}
        actions={
          <Button variant='outline' onClick={() => void exportText()}>
            {t('edu.nhanXet.export')}
          </Button>
        }
      />
      {tabs}
      <div className='grid max-w-xl gap-3 sm:grid-cols-3'>
        <SelectField
          id='nx-kind'
          label={t('edu.nhanXet.kindLabel')}
          value={kind}
          onChange={(value) => setKind(value as typeof kind)}
          options={[
            { value: 'thang', label: t('edu.nhanXet.kind.thang') },
            { value: 'dinhKy', label: t('edu.nhanXet.kind.dinhKy') },
            { value: 'cuoiNam', label: t('edu.nhanXet.kind.cuoiNam') },
          ]}
        />
        {kind === 'thang' ? (
          <TextField
            id='nx-month'
            label={t('edu.nhanXet.month')}
            type='month'
            value={monthValue}
            onChange={setMonthValue}
          />
        ) : (
          <TextField
            id='nx-year'
            label={t('edu.nhanXet.year')}
            type='number'
            value={year}
            onChange={setYear}
          />
        )}
        {kind === 'dinhKy' ? (
          <SelectField
            id='nx-round'
            label={t('edu.nhanXet.round')}
            value={round}
            onChange={setRound}
            options={ROUNDS.map((n) => ({ value: n, label: n }))}
          />
        ) : null}
      </div>
      {kind === 'thang' && canWrite && periodValid ? (
        <ClassDrafts
          key={month}
          month={month}
          onDrafted={() => setVersion((value) => value + 1)}
        />
      ) : null}
      {kind !== 'thang' ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.nhanXet.template')}
        </p>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      {students.loaded.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : rows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.hocVien.empty')}
        </p>
      ) : (
        <ul className='flex flex-col gap-4'>
          {rows.map((student) => {
            const comment = saved[student.id];
            // Withdraw first, then edit. A coach is not held back by a comment somebody else published: saving
            // writes their own.
            const locked = Boolean(
              comment?.published && (comment.own || canPublish),
            );
            return (
              // ui-component-exception: each card is an editor for one student's comment (textarea plus save), not a read-only record row for a DataTable
              <li
                key={student.id}
                className='flex flex-col gap-2 rounded-lg border bg-card p-4 shadow-sm'
              >
                <FeedbackForm
                  className='flex flex-col gap-2'
                  onSubmit={() => save(student.id)}
                >
                  <div className='flex flex-wrap items-center justify-between gap-2 border-b pb-2'>
                    <div className='flex items-center gap-2'>
                      <label
                        htmlFor={`nx-${student.id}`}
                        className='text-base font-bold text-foreground'
                      >
                        {text(student.hoTen)}
                      </label>
                      <span className='rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground'>
                        {text(student.ma)}
                      </span>
                      {comment?.published ? (
                        <StatusBadge tone='success' size='sm'>
                          {t('edu.nhanXet.published')}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <div className='flex items-center gap-1.5'>
                      <Button
                        size='sm'
                        type='button'
                        variant='outline'
                        onClick={() => void openHistory(student)}
                        className='h-7 text-xs font-medium gap-1'
                      >
                        🔍 Xem lịch sử {month}
                      </Button>
                      {canWrite && !locked ? (
                        <Button
                          size='sm'
                          type='button'
                          variant='default'
                          disabled={filling[student.id]}
                          onClick={() => void fillFromLessons(student)}
                          className='h-7 text-xs font-medium gap-1'
                        >
                          {filling[student.id]
                            ? t('edu.nhanXet.filling')
                            : t('edu.nhanXet.fill')}
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <Textarea
                    id={`nx-${student.id}`}
                    value={drafts[student.id] ?? ''}
                    rows={4}
                    placeholder={
                      kind === 'thang'
                        ? t('edu.nhanXet.fillPlaceholder')
                        : t('edu.nhanXet.templateText')
                    }
                    maxLength={3000}
                    disabled={!canWrite || locked}
                    onChange={(event) =>
                      setDrafts((d) => ({
                        ...d,
                        [student.id]: event.target.value,
                      }))
                    }
                  />
                  {comment?.published ? (
                    <div className='flex flex-wrap items-center gap-3 pt-1'>
                      {locked ? (
                        <span className='text-xs text-muted-foreground'>
                          {t('edu.nhanXet.publishedHint')}
                        </span>
                      ) : null}
                      {canPublish ? (
                        <UnpublishButton
                          commentId={comment.id}
                          onDone={() =>
                            setSaved((current) => ({
                              ...current,
                              [student.id]: { ...comment, published: false },
                            }))
                          }
                        />
                      ) : null}
                    </div>
                  ) : null}
                  {canWrite && !locked ? (
                    <div className='flex items-center justify-between pt-1'>
                      <div className='flex items-center gap-3'>
                        <Button size='sm' type='submit'>
                          {t('edu.common.save')}
                        </Button>
                        {status[student.id] === 'saved' ? (
                          <span className='text-xs font-medium text-(--status-success) flex items-center gap-1'>
                            ✅ Đã lưu nhận xét
                          </span>
                        ) : null}
                        {status[student.id] === 'noData' ? (
                          <span
                            role='status'
                            className='text-xs text-muted-foreground'
                          >
                            {t('edu.nhanXet.fillEmpty')}
                          </span>
                        ) : null}
                        {status[student.id] === 'error' ? (
                          <span
                            role='alert'
                            className='text-xs font-medium text-destructive'
                          >
                            {saveError[student.id] ?? t('edu.common.saveError')}
                          </span>
                        ) : null}
                      </div>
                      <span className='text-xs text-muted-foreground'>
                        {(drafts[student.id] ?? '').length}/3000 ký tự
                      </span>
                    </div>
                  ) : null}
                </FeedbackForm>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog
        open={exported !== undefined}
        onOpenChange={(open) => (open ? undefined : setExported(undefined))}
      >
        <DialogContent className='max-h-[80vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle>{t('edu.nhanXet.export')}</DialogTitle>
            <DialogDescription>{t('edu.nhanXet.exportHint')}</DialogDescription>
          </DialogHeader>
          {exported && exported.length === 0 ? (
            <p className='text-sm text-muted-foreground'>
              {t('edu.nhanXet.none')}
            </p>
          ) : null}
          {exported?.map((item) => (
            <div key={item.ma} className='flex flex-col gap-2'>
              <Textarea
                readOnly
                value={item.vanBan}
                rows={8}
                aria-label={item.ma}
              />
              <Button
                size='sm'
                variant='outline'
                onClick={() => void copyText(item.vanBan)}
              >
                {t('edu.nhanXet.copy')}
              </Button>
            </div>
          ))}
        </DialogContent>
      </Dialog>

      <Dialog
        open={historyModal !== null}
        onOpenChange={(open) => (open ? undefined : setHistoryModal(null))}
      >
        <DialogContent className='max-w-2xl max-h-[85vh] overflow-y-auto'>
          <DialogHeader className='border-b pb-3'>
            <DialogTitle className='text-lg font-bold'>
              📋 Lịch Sử Nhận Xét Các Buổi Học ({month})
            </DialogTitle>
            <DialogDescription>
              {historyModal ? (
                <span>
                  Học viên: <strong>{text(historyModal.student.hoTen)}</strong>{' '}
                  ({text(historyModal.student.ma)})
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          {historyModal ? (
            <div className='flex flex-col gap-4 py-2'>
              {/* Thống kê chỉ số */}
              <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
                <div className='rounded-md border bg-muted/40 p-2 text-center'>
                  <span className='block text-xs text-muted-foreground'>
                    Số buổi tham gia
                  </span>
                  <span className='font-bold text-sm text-foreground'>
                    {historyModal.data.thongKe.soBuoiCoMat}/
                    {historyModal.data.thongKe.tongBuoi} buổi
                  </span>
                </div>
                <div className='rounded-md border bg-muted/40 p-2 text-center'>
                  <span className='block text-xs text-muted-foreground'>
                    Số buổi vắng
                  </span>
                  <span
                    className={`font-bold text-sm ${historyModal.data.thongKe.soBuoiVang > 0 ? 'text-destructive' : 'text-(--status-success)'}`}
                  >
                    {historyModal.data.thongKe.soBuoiVang} buổi
                  </span>
                </div>
                <div className='rounded-md border bg-muted/40 p-2 text-center'>
                  <span className='block text-xs text-muted-foreground'>
                    Tỷ lệ làm BTVN
                  </span>
                  <span className='font-bold text-sm text-primary'>
                    {historyModal.data.thongKe.tyLeLamBtvn}%
                  </span>
                </div>
                <div className='rounded-md border bg-muted/40 p-2 text-center'>
                  <span className='block text-xs text-muted-foreground'>
                    Điểm ý thức TB
                  </span>
                  <span className='font-bold text-sm text-(--status-warning)'>
                    {historyModal.data.thongKe.diemYThucTb != null
                      ? `${historyModal.data.thongKe.diemYThucTb}/10`
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Dòng thời gian chi tiết các buổi */}
              <div>
                <h4 className='mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground'>
                  Ghi chú & Nhận xét từng buổi của giáo viên
                </h4>
                {historyModal.data.danhSach.length === 0 ? (
                  <p className='rounded border border-dashed p-4 text-center text-xs text-muted-foreground'>
                    Không có buổi học nào trong giai đoạn này.
                  </p>
                ) : (
                  <div className='flex flex-col gap-2'>
                    {historyModal.data.danhSach.map((buoi) => (
                      <div
                        key={buoi.diemDanhId}
                        className='rounded-lg border bg-card p-3 text-xs flex flex-col gap-1'
                      >
                        <div className='flex items-center justify-between font-medium'>
                          <span className='text-foreground font-semibold'>
                            📅 {buoi.ngay} ({buoi.gioBatDau?.slice(0, 5)}) ·{' '}
                            {buoi.lopTen}
                          </span>
                          <AttendanceStatusBadge
                            status={buoi.trangThai}
                            size='sm'
                          />
                        </div>
                        <div className='flex items-center gap-3 text-muted-foreground text-xs'>
                          <span>
                            BTVN: {buoi.daLamBtvn ? '✅ Đã làm' : '❌ Chưa làm'}
                          </span>
                          {buoi.yThucDiem != null ? (
                            <span>
                              Ý thức: <strong>{buoi.yThucDiem}/10</strong>
                            </span>
                          ) : null}
                        </div>
                        <div className='mt-1 rounded bg-muted/50 p-2 text-foreground font-sans'>
                          💬{' '}
                          {buoi.nhanXet ? (
                            buoi.nhanXet
                          ) : (
                            <em className='text-muted-foreground'>
                              Không có ghi chú riêng
                            </em>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
