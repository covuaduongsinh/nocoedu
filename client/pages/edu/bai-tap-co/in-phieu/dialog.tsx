import { useTranslation } from '@nocobase/i18n/client';
import { Printer } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';

import { BodyPortal } from '#components/body-portal';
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

import { SelectField } from '../../form-parts.js';
import { useRequest } from '../../kit.js';
import type { SetDetail } from '../types.js';
import {
  BOARDS_PER_PAGE,
  buildWorksheet,
  type BoardsPerPage,
} from './model.js';
import { WorksheetSheet } from './sheet.js';

/**
 * Printing a set as an A4 worksheet (D3-07): six boards a page with the answers by default, so a coach prints from the
 * set list in three presses (Print worksheet, Print, the browser's Print). The sheet is rendered into the body only
 * while printing and shown on paper only (`data-print-sheet`, `client/styles.css`).
 */
export function PrintWorksheet(props: {
  readonly setId: number;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const detail = useRequest<SetDetail>('/boBaiTap/chiTiet', {
    id: props.setId,
  });
  const [perPage, setPerPage] = useState<BoardsPerPage>(6);
  const [withAnswers, setWithAnswers] = useState(true);
  const [printing, setPrinting] = useState(false);
  const set = detail.result.state === 'ready' ? detail.result.data : undefined;
  const sheet = useMemo(
    () => (set ? buildWorksheet(set.baiTap, perPage, withAnswers) : undefined),
    [set, perPage, withAnswers],
  );
  const boards = sheet?.pages.reduce((sum, page) => sum + page.length, 0) ?? 0;

  // The print dialog opens once the sheet is in the page, and printing ends when it closes.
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

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => (open ? undefined : props.onClose())}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('edu.baiTapCo.print.title', { name: set?.ten ?? '' })}
            </DialogTitle>
            <DialogDescription>
              {t('edu.baiTapCo.print.hint')}
            </DialogDescription>
          </DialogHeader>
          <div className='flex flex-col gap-4'>
            <SelectField
              id='in-phieu-so-ban'
              label={t('edu.baiTapCo.print.perPage')}
              value={String(perPage)}
              onChange={(value) => {
                const next = BOARDS_PER_PAGE.find(
                  (size) => String(size) === value,
                );
                if (next) setPerPage(next);
              }}
              options={BOARDS_PER_PAGE.map((size) => ({
                value: String(size),
                label: t('edu.baiTapCo.print.boards', { count: size }),
              }))}
            />
            <div className='flex items-center gap-2'>
              <Checkbox
                id='in-phieu-dap-an'
                checked={withAnswers}
                onCheckedChange={(checked) => setWithAnswers(checked === true)}
              />
              <Label htmlFor='in-phieu-dap-an' className='text-sm'>
                {t('edu.baiTapCo.print.withAnswers')}
              </Label>
            </div>
            {detail.result.state === 'error' ? (
              <p role='alert' className='text-sm text-destructive'>
                {t('edu.baiTapCo.loadFailed')}
              </p>
            ) : null}
            {sheet ? (
              <p role='status' className='text-sm'>
                {t('edu.baiTapCo.print.summary', {
                  boards,
                  pages: sheet.pages.length,
                  answers: sheet.answerPages.length,
                })}
              </p>
            ) : null}
            {sheet && sheet.skipped + (set?.anBot ?? 0) > 0 ? (
              <p className='text-sm text-muted-foreground'>
                {t('edu.baiTapCo.print.skipped', {
                  count: sheet.skipped + (set?.anBot ?? 0),
                })}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {t('edu.baiTapCo.close')}
            </Button>
            <Button
              type='button'
              disabled={boards === 0 || printing}
              onClick={() => setPrinting(true)}
            >
              <Printer className='size-3.5' />
              {t('edu.baiTapCo.print.print')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {printing && sheet && set ? (
        <BodyPortal>
          <div data-print-sheet className='hidden print:block'>
            <style>{'@page { size: A4 portrait; margin: 10mm; }'}</style>
            <WorksheetSheet title={set.ten} sheet={sheet} perPage={perPage} />
          </div>
        </BodyPortal>
      ) : null}
    </>
  );
}
