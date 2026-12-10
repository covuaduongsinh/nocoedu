import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback } from 'react';

/** Long enough to read and act on: the family's link stopped working and nobody else will say so. */
const SHOWN_MS = 20_000;

/**
 * Tells the staff that tying a child to a parent ended that parent's portal link (`thuHoiLinkCong` in the answer of
 * `/phuHuynh/taoMoi` and `/lienHe/henHocThu`). Any other answer shows nothing.
 */
export function useLinkEndedNotice(): (answer: unknown) => void {
  const toaster = useToaster();
  const { t } = useTranslation();
  return useCallback(
    (answer: unknown) => {
      const data = (answer as { data?: { thuHoiLinkCong?: boolean } } | null)
        ?.data;
      if (data?.thuHoiLinkCong !== true) return;
      toaster.show({
        type: 'warning',
        title: t('edu.phLink.endedByChild'),
        description: t('edu.phLink.endedByChildHint'),
        duration: SHOWN_MS,
      });
    },
    [toaster, t],
  );
}
