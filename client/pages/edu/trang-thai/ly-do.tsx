import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import {
  LY_DO_NGHI,
  TRANG_THAI_GHI_CHU_MAX,
} from '../../../../shared/edu-ly-do-nghi.js';
import { SelectField, TextField } from '../form-parts.js';
import { type StatusReason } from './doi-trang-thai.js';

/** Why a student pauses or stops: the reason is required, the note is not. */
export function ReasonFields({
  value,
  onChange,
  idPrefix,
}: {
  readonly value: StatusReason;
  readonly onChange: (value: StatusReason) => void;
  readonly idPrefix: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <SelectField
        id={`${idPrefix}-ly-do`}
        label={t('edu.lyDoNghi.label')}
        value={value.lyDo}
        required
        onChange={(lyDo) => onChange({ ...value, lyDo })}
        options={LY_DO_NGHI.map((key) => ({
          value: key,
          label: t(`edu.lyDoNghi.${key}`),
        }))}
      />
      <TextField
        id={`${idPrefix}-ghi-chu`}
        label={t('edu.lyDoNghi.ghiChu')}
        value={value.ghiChu}
        hint={t('edu.lyDoNghi.ghiChuHint', { max: TRANG_THAI_GHI_CHU_MAX })}
        onChange={(ghiChu) =>
          onChange({
            ...value,
            ghiChu: ghiChu.slice(0, TRANG_THAI_GHI_CHU_MAX),
          })
        }
      />
    </>
  );
}
