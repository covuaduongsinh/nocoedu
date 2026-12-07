import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';

import type { DataTableRowGroups } from '#components/data-table';

export interface RowGroupSummary {
  readonly value: unknown;
  readonly count: number;
}

/**
 * Collapsible groups for rows the server already sorted by `field`. Counts come from the server, so a header counts
 * the whole group even when the page shows only part of it.
 */
export function useRowGroups<TData>(options: {
  readonly field: string | undefined;
  readonly groups: readonly RowGroupSummary[] | undefined;
  readonly valueOf: (row: TData, field: string) => unknown;
  readonly label: (value: unknown) => ReactNode;
}): DataTableRowGroups<TData> | undefined {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const { field } = options;
  if (!field) return undefined;
  const keyOf = (value: unknown): string =>
    `${field}:${JSON.stringify(value ?? null)}`;

  const header = (row: TData): ReactElement => {
    const value = options.valueOf(row, field);
    const key = keyOf(value);
    const open = !collapsed.has(key);
    const count = options.groups?.find(
      (group) => keyOf(group.value) === key,
    )?.count;
    const Icon = open ? ChevronDown : ChevronRight;
    return (
      <button
        type='button'
        aria-expanded={open}
        className='sticky left-2 flex items-center gap-2 font-semibold'
        onClick={() =>
          setCollapsed((previous) => {
            const next = new Set(previous);
            if (!next.delete(key)) next.add(key);
            return next;
          })
        }
      >
        <Icon className='h-4 w-4' />
        <span>{options.label(value)}</span>
        {count === undefined ? null : (
          <span className='rounded-full bg-background px-2 text-xs text-muted-foreground'>
            {count}
          </span>
        )}
      </button>
    );
  };

  return {
    keyOf: (row) => keyOf(options.valueOf(row, field)),
    header,
    isCollapsed: (key) => collapsed.has(key),
  };
}
