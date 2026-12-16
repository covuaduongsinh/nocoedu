import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Search } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Input } from '#components/ui/input';

import {
  QUICK_SEARCH_MAX,
  QUICK_SEARCH_MIN,
} from '../../../shared/edu-tim-nhanh.js';
import { text, useRequest, useRows } from './kit.js';

interface Hit {
  readonly id: number;
  readonly hoTen?: string;
  readonly ten?: string;
  readonly ma?: string;
  readonly coSoId?: number | null;
  readonly dienThoaiCuoi?: string | null;
}

interface Answer {
  readonly lienHe: readonly Hit[];
  readonly phuHuynh: readonly Hit[];
  readonly hocVien: readonly Hit[];
  readonly lop: readonly Hit[];
}

const GROUPS = ['lienHe', 'phuHuynh', 'hocVien', 'lop'] as const;
type Group = (typeof GROUPS)[number];

/** Where a result opens: the contact on the admissions board, the parent list, the student file, the class. */
function targetOf(group: Group, hit: Hit): string {
  switch (group) {
    case 'lienHe':
      return `/tuyen-sinh?tim=${encodeURIComponent(hit.hoTen ?? '')}`;
    case 'phuHuynh':
      return '/phu-huynh';
    case 'hocVien':
      return `/hoc-vien/${hit.id}`;
    case 'lop':
      return `/lop/${hit.id}`;
  }
}

/**
 * The header button of the quick search (G3, M17), opened by the button or by Ctrl+K / ⌘K: one box over contacts,
 * parents, students and classes. The server reads each group through the caller's own rights, so the button only hides
 * itself for a person who holds none of the four lists.
 */
export function QuickSearchButton(): ReactElement | null {
  const { t } = useTranslation();
  const contacts = useCan({
    resource: { type: 'composite', id: 'edu.tuyenSinh' },
    action: 'view',
  });
  const parents = useCan({
    resource: { type: 'composite', id: 'edu.phuHuynh' },
    action: 'view',
  });
  const students = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'view',
  });
  const classes = useCan({
    resource: { type: 'composite', id: 'edu.lop' },
    action: 'view',
  });
  const allowed = contacts.can || parents.can || students.can || classes.can;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!allowed) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [allowed]);

  if (!allowed) return null;
  return (
    <>
      <Button
        variant='ghost'
        size='icon'
        aria-label={t('edu.timNhanh.nut')}
        title={t('edu.timNhanh.nut')}
        onClick={() => setOpen(true)}
      >
        <Search />
      </Button>
      {open ? <QuickSearchDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function QuickSearchDialog(props: {
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [applied, setApplied] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setApplied(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  const ready = applied.length >= QUICK_SEARCH_MIN;
  const branches = useRows('eduCoSo');
  const branchName = (id: number | null | undefined): string => {
    if (id == null || branches.loaded.state !== 'ready') return '';
    const row = branches.loaded.rows.find((item) => Number(item.id) === id);
    return row ? text(row.ten) : '';
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{t('edu.timNhanh.title')}</DialogTitle>
          <DialogDescription>{t('edu.timNhanh.hint')}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={typed}
          maxLength={QUICK_SEARCH_MAX}
          placeholder={t('edu.timNhanh.placeholder')}
          onChange={(event) => setTyped(event.target.value)}
        />
        {ready ? (
          <Results q={applied} branchName={branchName} onPick={props.onClose} />
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('edu.timNhanh.tooShort')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Results(props: {
  readonly q: string;
  readonly branchName: (id: number | null | undefined) => string;
  readonly onPick: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { result } = useRequest<Answer>('/timNhanh', {
    q: props.q,
    limit: 5,
  });
  if (result.state === 'loading') {
    return <p className='text-sm text-muted-foreground'>…</p>;
  }
  if (result.state === 'error') {
    return (
      <p className='text-sm text-destructive'>{t('edu.timNhanh.error')}</p>
    );
  }
  const answer = result.data;
  const total = GROUPS.reduce((sum, group) => sum + answer[group].length, 0);
  if (total === 0) {
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.timNhanh.empty')}</p>
    );
  }
  return (
    <div className='grid gap-4'>
      {GROUPS.filter((group) => answer[group].length > 0).map((group) => (
        <section key={group} className='grid gap-1'>
          <h3 className='text-xs font-medium text-muted-foreground'>
            {t(`edu.timNhanh.nhom.${group}`)}
          </h3>
          <ul className='grid gap-0.5'>
            {answer[group].map((hit) => (
              // ui-component-exception: a few search hits per group inside a dialog, each a navigation link, no paging, sorting or selection to give a DataTable
              <li key={hit.id}>
                <Link
                  to={targetOf(group, hit)}
                  onClick={props.onPick}
                  className='flex flex-wrap items-baseline gap-x-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted'
                >
                  <span className='font-medium'>{hit.hoTen ?? hit.ten}</span>
                  {hit.ma ? (
                    <span className='text-xs text-muted-foreground'>
                      {hit.ma}
                    </span>
                  ) : null}
                  {hit.dienThoaiCuoi ? (
                    <span className='text-xs text-muted-foreground'>
                      {t('edu.timNhanh.dienThoai', { tail: hit.dienThoaiCuoi })}
                    </span>
                  ) : null}
                  {props.branchName(hit.coSoId) ? (
                    <span className='text-xs text-muted-foreground'>
                      {props.branchName(hit.coSoId)}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
