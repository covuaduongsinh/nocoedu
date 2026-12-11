import type { ReactElement } from 'react';

/** What a picker says under it when the chosen class is full (V-21). */
export function ClassFullWarning({
  text,
}: {
  readonly text: string | null;
}): ReactElement | null {
  return text ? (
    <p role='status' className='text-sm text-amber-700 dark:text-amber-400'>
      {text}
    </p>
  ) : null;
}
