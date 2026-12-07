import { Pencil } from 'lucide-react';
import { useRef, useState, type ReactElement, type ReactNode } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

/** The question asked before a value that deserves a second thought is saved. */
export interface CellConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
}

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
  /** `expected` is what the cell held when the editor opened, so the server can refuse to overwrite a newer value. */
  readonly onSave: (value: string, expected: string) => Promise<void>;
  readonly confirmFor?: (value: string) => CellConfirmation | undefined;
  /** A refused edit was abandoned; what the cell shows may be out of date. */
  readonly onDiscardError?: () => void;
  readonly errorText: (cause: unknown) => string;
  /** What the cell shows while it is not being edited. */
  readonly children: ReactNode;
}

/**
 * One cell edited in place: the pencil or a double click opens it, Enter saves, Escape cancels, and a refused value
 * stays in the editor with its message under it. A select saves when an option is picked with the pointer; reached with
 * the keyboard it waits for Enter, because a closed select reports every arrow key as a change.
 */
export function EditableCell(props: EditableCellProps): ReactElement {
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmation, setConfirmation] = useState<CellConfirmation>();
  const opened = useRef(props.value);
  const byKeyboard = useRef(false);
  const confirming = useRef(false);

  const open = (): void => {
    opened.current = props.value;
    byKeyboard.current = false;
    setError(undefined);
    setDraft(props.value);
  };
  const close = (): void => {
    confirming.current = false;
    setConfirmation(undefined);
    setError(undefined);
    setDraft(undefined);
    if (error) props.onDiscardError?.();
  };
  const save = async (next: string): Promise<void> => {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    try {
      await props.onSave(next, opened.current);
      setDraft(undefined);
    } catch (cause) {
      setError(props.errorText(cause));
    } finally {
      setSaving(false);
    }
  };

  const commit = (next: string): void => {
    if (next === opened.current) return close();
    const question = props.confirmFor?.(next);
    if (!question) return void save(next);
    confirming.current = true;
    setConfirmation(question);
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
          className='pointer-fine:opacity-0 pointer-fine:group-hover/cell:opacity-100 pointer-fine:focus-visible:opacity-100'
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
      commit(draft);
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
          onKeyDown={(event) => {
            byKeyboard.current = true;
            keys(event);
          }}
          onPointerDown={() => {
            byKeyboard.current = false;
          }}
          onBlur={() => (error || confirming.current ? undefined : close())}
          onChange={(event) => {
            setDraft(event.target.value);
            if (!byKeyboard.current) commit(event.target.value);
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
      {confirmation ? (
        <AlertDialog
          open
          onOpenChange={(next) => {
            if (!next) close();
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmation.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirmation.description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{confirmation.cancelLabel}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  // `confirming` stays set until the save settles, so the select's blur does not close the editor.
                  setConfirmation(undefined);
                  void save(draft);
                }}
              >
                {confirmation.confirmLabel}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}
