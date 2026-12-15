import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';

import type { RosterStudent } from '../diem-danh/roster.js';
import { SelectField } from '../form-parts.js';
import { post, text, useErrorMessage, useRequest } from '../kit.js';

const REASONS = ['tien_bo', 'tinh_than', 'giup_ban'] as const;

interface Lesson {
  readonly bat: boolean;
  readonly toiDa: number;
  readonly daKhen: Readonly<Record<string, number>>;
}

/**
 * Praising a student during the lesson (V-26). Shows nothing while the branch has reward points off, and nothing when
 * the question fails: the register must never depend on it.
 */
export function Praise({
  buoiHocId,
  students,
}: {
  readonly buoiHocId: number;
  readonly students: readonly RosterStudent[];
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Lesson>('/diemThuong/buoi', {
    buoiHocId,
  });
  const [student, setStudent] = useState('');
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [points, setPoints] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (result.state !== 'ready' || !result.data?.bat) return null;
  const { toiDa, daKhen } = result.data;
  const given = student ? (daKhen[student] ?? 0) : 0;

  const send = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/diemThuong/khen', {
        buoiHocId,
        hocVienId: Number(student),
        diem: Number(points),
        lyDo: reason,
      });
      setStudent('');
      setPoints('1');
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Collapsible className='rounded-xl border bg-card p-3'>
      <CollapsibleTrigger className='flex min-h-8 w-full cursor-pointer items-center text-left text-sm font-semibold'>
        {t('edu.diemThuong.praiseTitle')}
      </CollapsibleTrigger>
      <CollapsibleContent className='mt-2 flex flex-col gap-3'>
        <SelectField
          id='khen-hoc-vien'
          label={t('edu.diemThuong.student')}
          value={student}
          onChange={setStudent}
          options={students
            .filter((row) => !row.hocThu && !row.chiDoc)
            .map((row) => ({ value: String(row.id), label: text(row.hoTen) }))}
        />
        <div className='grid grid-cols-2 gap-2'>
          <SelectField
            id='khen-ly-do'
            label={t('edu.diemThuong.why')}
            value={reason}
            onChange={setReason}
            options={REASONS.map((value) => ({
              value,
              label: t(`edu.diemThuong.reason.${value}`),
            }))}
          />
          <SelectField
            id='khen-diem'
            label={t('edu.diemThuong.points')}
            value={points}
            onChange={setPoints}
            options={Array.from({ length: toiDa }, (_, index) => ({
              value: String(index + 1),
              label: `+${index + 1}`,
            }))}
          />
        </div>
        {student ? (
          <p role='status' className='text-xs text-muted-foreground'>
            {t('edu.diemThuong.praised', { count: given, max: toiDa })}
          </p>
        ) : null}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        <Button
          className='min-h-[44px]'
          disabled={busy || !student || given + Number(points) > toiDa}
          onClick={() => void send()}
        >
          {t('edu.diemThuong.praise')}
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
}
