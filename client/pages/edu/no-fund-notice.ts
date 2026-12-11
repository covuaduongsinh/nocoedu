import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback } from 'react';

/** Long enough to read: the money was taken but the cash book does not have it. */
const SHOWN_MS = 20_000;

/**
 * Warns after taking a payment that no fund could receive it (`chuaVaoQuy`, V-03). Any other answer shows nothing.
 */
export function useNoFundNotice(): (answer: unknown) => void {
  const toaster = useToaster();
  const { t } = useTranslation();
  return useCallback(
    (answer: unknown) => {
      const data = (answer as { data?: { chuaVaoQuy?: boolean } } | null)?.data;
      if (data?.chuaVaoQuy !== true) return;
      toaster.show({
        type: 'warning',
        title: t('edu.soQuy.noFundTitle'),
        description: t('edu.soQuy.noFundHint'),
        duration: SHOWN_MS,
      });
    },
    [toaster, t],
  );
}
