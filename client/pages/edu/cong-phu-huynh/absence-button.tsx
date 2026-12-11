import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { isNoticeOnTime } from '../../../../shared/edu-bao-nghi.js';
import type { ParentLesson } from '../../../../shared/edu-cong-phu-huynh.js';

/**
 * "Báo nghỉ" on one coming lesson of the parent portal (V-18). Two taps, because a parent cannot take it back here:
 * they ask the centre. Past the two hours it is still sent, and says it counts as late before and after.
 */
export function AbsenceButton({
  hocVienId,
  lesson,
  onSent,
}: {
  readonly hocVienId: number;
  readonly lesson: ParentLesson;
  readonly onSent: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const [asking, setAsking] = useState<{ late: boolean }>();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  if (lesson.baoNghi === null) return null;
  if (lesson.baoNghi !== 'co_the')
    return (
      <p className='text-sm font-medium'>
        {t(
          lesson.baoNghi === 'da_bao'
            ? 'edu.ph.absence.sent'
            : 'edu.ph.absence.sentLate',
        )}
      </p>
    );

  const send = async (): Promise<void> => {
    setSending(true);
    setFailed(false);
    try {
      await api.request({
        path: 'congPhuHuynh/baoNghi',
        method: 'POST',
        json: { hocVienId, ngay: lesson.ngay, gioBatDau: lesson.gioBatDau },
      });
      onSent();
    } catch {
      setFailed(true);
      setSending(false);
    }
  };

  return asking ? (
    <div className='flex flex-col gap-2'>
      <p className='text-sm'>
        {t(asking.late ? 'edu.ph.absence.askLate' : 'edu.ph.absence.ask')}
      </p>
      <div className='flex gap-2'>
        <Button size='sm' disabled={sending} onClick={() => void send()}>
          {t('edu.ph.absence.confirm')}
        </Button>
        <Button
          size='sm'
          variant='outline'
          disabled={sending}
          onClick={() => setAsking(undefined)}
        >
          {t('edu.ph.absence.keep')}
        </Button>
      </div>
      {failed ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.ph.absence.failed')}
        </p>
      ) : null}
    </div>
  ) : (
    <Button
      size='sm'
      variant='outline'
      className='self-start'
      onClick={() =>
        setAsking({
          late: !isNoticeOnTime(lesson.ngay, lesson.gioBatDau, new Date()),
        })
      }
    >
      {t('edu.ph.absence.button')}
    </Button>
  );
}
