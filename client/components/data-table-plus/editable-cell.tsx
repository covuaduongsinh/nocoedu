import { Pencil } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

export interface EditableCellProps {
  readonly value: string;
  readonly type: 'text' | 'number' | 'date' | 'select';
  readonly options?: readonly {
    readonly value: string;
    readonly label: string;
  }[];
  /** Translated name of the field, used to label the editor. */
  readonly label: string;
  /** Translated name of the pencil button, unique per cell. */
  readonly editLabel: string;
  readonly onSave: (value: string) => Promise<void>;
  readonly errorText: (cause: unknown) => string;
  /** What the cell shows while it is not being edited. */
  readonly children: ReactNode;
}

/**
 * One cell edited in place: the pencil or a double click opens it, Enter saves, Escape cancels, and a refused value
 * stays in the editor with its message under it. A select saves as soon as another option is chosen.
 */
export function EditableCell(props: EditableCellProps): ReactElement {
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const open = (): void => {
    setError(undefined);
    setDraft(props.value);
  };
  const close = (): void => {
    setError(undefined);
    setDraft(undefined);
  };
  const save = async (next: string): Promise<void> => {
    if (saving) return;
    if (next === props.value) return close();
    setSaving(true);
    setError(undefined);
    try {
      await props.onSave(next);
      close();
    } catch (cause) {
      setError(props.errorText(cause));
    } finally {
      setSaving(false);
    }
  };

  if (draft === undefined) {
    return (
      <div className='group/cell flex items-center gap-1' onDoubleClick={open}>
        {props.children}
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={props.editLabel}
          className='opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100'
          onClick={open}
        >
          <Pencil className='h-3.5 w-3.5' />
        </Button>
      </div>
    );
  }
  const keys = (event: { key: string; preventDefault: () => void }): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      void save(draft);
    }
  };
  return (
    <div
      className='flex min-w-32 flex-col gap-1'
      onClick={(event) => event.stopPropagation()}
    >
      {props.type === 'select' ? (
        <select
          autoFocus
          aria-label={props.label}
          className='h-8 rounded-md border border-input bg-background px-2 text-sm'
          value={draft}
          disabled={saving}
          onKeyDown={keys}
          onBlur={() => (error ? undefined : close())}
          onChange={(event) => {
            setDraft(event.target.value);
            void save(event.target.value);
          }}
        >
          {props.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <Input
          autoFocus
          type={props.type}
          aria-label={props.label}
          aria-invalid={error ? true : undefined}
          className='h-8'
          value={draft}
          readOnly={saving}
          onKeyDown={keys}
          onChange={(event) => setDraft(event.target.value)}
        />
      )}
      {error ? (
        <span role='alert' className='text-xs text-destructive'>
          {error}
        </span>
      ) : null}
    </div>
  );
}
