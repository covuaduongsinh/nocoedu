import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { SelectField } from './form-parts.js';
import { text, useRows } from './kit.js';

/** Which parent of the club sent this family (V-15). Optional; left out for whoever may not see parents. */
export function ReferrerField(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const { loaded } = useRows('phuHuynh', { newestFirst: true });
  if (loaded.state !== 'ready' || loaded.rows.length === 0) return null;
  return (
    <SelectField
      id='ts-gioi-thieu'
      label={t('edu.tuyenSinh.gioiThieu')}
      value={props.value}
      allowEmpty
      onChange={props.onChange}
      options={loaded.rows.map((row) => ({
        value: String(row.id),
        label: `${text(row.hoTen)} · ${text(row.soDienThoai)}`,
      }))}
    />
  );
}
