import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { useRequest } from './kit.js';

interface Same {
  readonly lienHe: readonly { id: number; hoTen: string }[];
  readonly phuHuynh: readonly { id: number; hoTen: string }[];
}

function Found(props: {
  readonly phone: string;
  readonly exceptId: number | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<Same>('/lienHe/trungSo', {
    soDienThoai: props.phone,
  });
  if (result.state !== 'ready') return null;
  const names = [
    ...(result.data.lienHe ?? []).filter((row) => row.id !== props.exceptId),
    ...(result.data.phuHuynh ?? []),
  ].map((row) => row.hoTen);
  return names.length > 0 ? (
    <p role='status' className='text-sm text-amber-700 dark:text-amber-300'>
      {t('edu.tuyenSinh.samePhone', { names: [...new Set(names)].join(', ') })}
    </p>
  ) : null;
}

/** Says who already has the number being typed (V-15). A warning only: two children of one family share a phone. */
export function SamePhoneNotice(props: {
  readonly phone: string;
  readonly exceptId: number | undefined;
}): ReactElement | null {
  const phone = props.phone.trim();
  return phone.replace(/\D/gu, '').length >= 10 ? (
    <Found phone={phone} exceptId={props.exceptId} />
  ) : null;
}
