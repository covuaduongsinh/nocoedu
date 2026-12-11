import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import type { RecentLesson } from './nam-buoi-doc.js';

const COLOURS: Record<RecentLesson['loai'], string> = {
  co_mat: 'bg-emerald-500',
  vang: 'bg-destructive',
  khong_ro: 'bg-muted-foreground/40',
};

/** One dot a day of class, oldest on the left; the day and what happened are read out and shown on hover. */
export function RecentDots(props: {
  readonly lessons: readonly RecentLesson[] | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!props.lessons || props.lessons.length === 0) return null;
  return (
    <ul className='flex items-center gap-1'>
      {props.lessons.map((lesson) => {
        const label = `${lesson.ngay.split('-').reverse().join('/')}: ${t(`edu.diemDanh.gan.${lesson.loai}`)}`;
        return (
          <li
            key={lesson.ngay}
            title={label}
            aria-label={label}
            className={`size-2.5 rounded-full ${COLOURS[lesson.loai]}`}
          />
        );
      })}
    </ul>
  );
}
