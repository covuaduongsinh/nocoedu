import { useTranslation } from '@nocobase/i18n/client';

import { useRequest } from './kit.js';

interface Size {
  readonly lopId: number;
  readonly dangHoc: number;
  readonly toiDa: number | null;
}

/**
 * How full the classes are (V-21), for a class picker: `label` adds "x/y" to the name of a class with a size, and
 * `warning` is what to say under the picker when the chosen class is full. A full class can still be chosen.
 */
export function useClassSizes(): {
  readonly label: (lopId: number, name: string) => string;
  readonly warning: (lopId: string | number) => string | null;
} {
  const { t } = useTranslation();
  const { result } = useRequest<{ rows?: readonly Size[] }>('/lop/siSo', {});
  const rows = result.state === 'ready' ? (result.data.rows ?? []) : [];
  const find = (id: number) => rows.find((row) => row.lopId === id);
  return {
    label: (lopId, name) => {
      const size = find(lopId);
      return size?.toiDa == null
        ? name
        : `${name} (${size.dangHoc}/${size.toiDa})`;
    },
    warning: (lopId) => {
      const size = find(Number(lopId));
      return size?.toiDa != null && size.dangHoc >= size.toiDa
        ? t('edu.lop.full', { count: size.dangHoc, max: size.toiDa })
        : null;
    },
  };
}
