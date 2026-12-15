import { copyText, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Check, Copy, Download, Printer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';

import { BodyPortal } from '#components/body-portal';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { saveBlob } from './download.js';
import { renderPng, svgDataUrl } from './hoc-vien-chi-tiet/phieu-bao/image.js';
import {
  noticeLabels,
  noticeMessage,
} from './hoc-vien-chi-tiet/phieu-bao/labels.js';
import {
  buildNotice,
  currentTermNo,
  type Notice,
} from './hoc-vien-chi-tiet/phieu-bao/model.js';
import { noticeSvg } from './hoc-vien-chi-tiet/phieu-bao/svg.js';
import { termLabel } from './hoc-vien-chi-tiet/terms.js';
import type { Profile } from './hoc-vien-chi-tiet/types.js';
import { post, todayVn, useErrorMessage } from './kit.js';

/**
 * Notices for many students at once (D1-11), from the "Cần thu" tab: the same picture and message as the notice of one
 * student (`hoc-vien-chi-tiet/phieu-bao/`), made for the term each student is on now. The person prints them one after
 * the other (one per page), downloads a picture, copies the message of each child and marks them all as told in one
 * request (`/phieuBao/ghiHangLoat`, which never marks a student twice in a day). The pictures carry no transfer code:
 * the amount is the person's to type, so a notice that needs one is opened from its own dialog.
 */

/** Most students one round takes: what the server marks in one request. */
export const MAX_BULK_NOTICES = 100;
/** Student files read at the same time. */
const PARALLEL = 3;

export interface BulkStudent {
  readonly id: number;
  readonly hoTen: string;
}

type Item =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | {
      readonly state: 'ready';
      readonly notice: Notice;
      readonly svg: string;
      readonly width: number;
      readonly height: number;
      readonly message: string;
    };

export function BulkNoticeDialog(props: {
  readonly students: readonly BulkStudent[];
  readonly onClose: () => void;
  /** Called on closing when students were marked, so the list reads again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const { students } = props;
  const [items, setItems] = useState<ReadonlyMap<number, Item>>(new Map());
  const changed = useRef(false);
  const [note, setNote] = useState<{
    readonly tone: 'success' | 'error';
    readonly text: string;
  } | null>(null);
  const [marking, setMarking] = useState(false);
  const [printing, setPrinting] = useState(false);

  // The student files are read a few at a time; each notice is made as soon as its file arrives.
  const translate = useRef(t);
  useEffect(() => {
    translate.current = t;
  }, [t]);
  useEffect(() => {
    let stale = false;
    const queue = [...students];
    const work = async (): Promise<void> => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const student = next;
        let item: Item = { state: 'error' };
        try {
          const answer = (await post(api, '/hocVien/hoSo360', {
            hocVienId: student.id,
          })) as { data: Profile };
          const kySo = currentTermNo(answer.data);
          const notice =
            kySo === null ? null : buildNotice(answer.data, kySo, todayVn());
          if (notice) {
            const translated = translate.current;
            const picture = noticeSvg(notice, noticeLabels(translated, notice));
            item = {
              state: 'ready',
              notice,
              svg: picture.svg,
              width: picture.width,
              height: picture.height,
              message: noticeMessage(translated, notice),
            };
          }
        } catch {
          item = { state: 'error' };
        }
        if (stale) return;
        setItems((old) => new Map(old).set(student.id, item));
      }
    };
    void Promise.all(Array.from({ length: PARALLEL }, work));
    return () => {
      stale = true;
    };
  }, [api, students]);

  const ready = useMemo(
    () =>
      students.flatMap((student) => {
        const item = items.get(student.id);
        return item?.state === 'ready' ? [{ student, item }] : [];
      }),
    [items, students],
  );
  const settled = students.filter(
    (student) => (items.get(student.id)?.state ?? 'loading') !== 'loading',
  ).length;
  const done = settled === students.length;

  // Printing: the sheet is rendered into the body (shown on paper only) and the print dialog opens once.
  useEffect(() => {
    if (!printing) return undefined;
    const finish = (): void => setPrinting(false);
    window.addEventListener('afterprint', finish, { once: true });
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [printing]);

  const markAll = async (): Promise<void> => {
    if (marking || ready.length === 0) return;
    setMarking(true);
    setNote(null);
    try {
      const answer = (await post(api, '/phieuBao/ghiHangLoat', {
        muc: ready.map(({ student, item }) => ({
          hocVienId: student.id,
          goiHocId: item.notice.term.goiHocId,
        })),
      })) as { data: { moi: number; daCo: number } };
      changed.current = true;
      setNote({
        tone: 'success',
        text: t('edu.phieuBao.bulk.marked', {
          count: answer.data.moi,
          already: answer.data.daCo,
        }),
      });
    } catch (cause) {
      setNote({ tone: 'error', text: errorMessage(cause) });
    } finally {
      setMarking(false);
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (open) return;
          if (changed.current) props.onChanged();
          props.onClose();
        }}
      >
        <DialogContent className='sm:max-w-3xl'>
          <DialogHeader>
            <DialogTitle>{t('edu.phieuBao.bulk.title')}</DialogTitle>
            <DialogDescription>
              {t('edu.phieuBao.bulk.description')}
            </DialogDescription>
          </DialogHeader>
          {done ? null : (
            <p role='status' className='text-sm text-muted-foreground'>
              {t('edu.phieuBao.bulk.preparing', {
                done: settled,
                total: students.length,
              })}
            </p>
          )}
          <ul className='max-h-[50dvh] divide-y overflow-y-auto rounded-lg border'>
            {students.map((student) => (
              <BulkRow
                key={student.id}
                student={student}
                item={items.get(student.id) ?? { state: 'loading' }}
                onNote={setNote}
              />
            ))}
          </ul>
          <p className='text-xs text-muted-foreground'>
            {t('edu.phieuBao.bulk.noQr')}
          </p>
          {note ? (
            <p
              role={note.tone === 'error' ? 'alert' : 'status'}
              className={
                note.tone === 'error'
                  ? 'text-sm text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {note.text}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              variant='outline'
              disabled={ready.length === 0 || printing}
              onClick={() => setPrinting(true)}
            >
              <Printer className='size-3.5' />
              {t('edu.phieuBao.bulk.print', { count: ready.length })}
            </Button>
            <Button
              disabled={ready.length === 0 || marking}
              onClick={() => void markAll()}
            >
              <Check className='size-3.5' />
              {t('edu.phieuBao.bulk.markAll', { count: ready.length })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {printing ? (
        <BodyPortal>
          {/* ui-component-exception: printed report cards are white paper regardless of theme; theme tokens would invert in dark mode */}
          <div data-print-sheet className='hidden bg-white print:block'>
            <style>{'@page { size: A4; margin: 10mm; }'}</style>
            {ready.map(({ student, item }) => (
              <img
                key={student.id}
                src={svgDataUrl(item.svg)}
                width={item.width}
                height={item.height}
                alt={student.hoTen}
                style={{
                  width: '100%',
                  height: 'auto',
                  breakAfter: 'page',
                  breakInside: 'avoid',
                }}
              />
            ))}
          </div>
        </BodyPortal>
      ) : null}
    </>
  );
}

function BulkRow(props: {
  readonly student: BulkStudent;
  readonly item: Item;
  readonly onNote: (
    note: { readonly tone: 'success' | 'error'; readonly text: string } | null,
  ) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { student, item, onNote } = props;
  const status =
    item.state === 'ready'
      ? t(`edu.phieuBao.status.${item.notice.status}.title`, {
          count:
            item.notice.status === 'vuot'
              ? item.notice.soBuoiVuot
              : item.notice.conLai,
          term: item.notice.kyTiepTheo
            ? termLabel(t, item.notice.kyTiepTheo)
            : '',
        })
      : item.state === 'error'
        ? t('edu.phieuBao.bulk.failed')
        : t('edu.phieuBao.bulk.loading');
  return (
    <li className='flex flex-wrap items-center justify-between gap-2 px-3 py-2'>
      <div className='min-w-0'>
        <p className='truncate text-sm font-medium'>{student.hoTen}</p>
        <p
          className={
            item.state === 'error'
              ? 'text-xs text-destructive'
              : 'text-xs text-muted-foreground'
          }
        >
          {status}
        </p>
      </div>
      {item.state === 'ready' ? (
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              void copyText(item.message).then(
                (copied) =>
                  onNote(
                    copied
                      ? {
                          tone: 'success',
                          text: t('edu.phieuBao.bulk.copied', {
                            name: student.hoTen,
                          }),
                        }
                      : {
                          tone: 'error',
                          text: t('edu.phieuBao.copyMessageFailed'),
                        },
                  ),
                () =>
                  onNote({
                    tone: 'error',
                    text: t('edu.phieuBao.copyMessageFailed'),
                  }),
              )
            }
          >
            <Copy className='size-3.5' />
            {t('edu.phieuBao.bulk.copy')}
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              void renderPng(item.svg, item.width, item.height).then(
                (blob) =>
                  saveBlob(
                    blob,
                    `phieu-bao-${item.notice.hocVien.ma}-ky-${item.notice.term.kySo}.png`,
                  ),
                () =>
                  onNote({
                    tone: 'error',
                    text: t('edu.phieuBao.renderError'),
                  }),
              )
            }
          >
            <Download className='size-3.5' />
            {t('edu.phieuBao.bulk.download')}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
