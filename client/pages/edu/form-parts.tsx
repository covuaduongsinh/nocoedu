import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement, type ReactNode } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import { NativeSelect, NativeSelectOption } from '#components/ui/native-select';

import { useErrorMessage } from './kit.js';

export function Field({
  id,
  label,
  hint,
  children,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className='text-xs text-muted-foreground'>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type?: string;
  readonly required?: boolean;
  readonly hint?: string;
  readonly min?: string;
  readonly max?: string;
}): ReactElement {
  return (
    <Field
      id={props.id}
      label={props.label}
      {...(props.hint ? { hint: props.hint } : {})}
    >
      <Input
        id={props.id}
        type={props.type ?? 'text'}
        // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
        min={props.min}
        // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
        max={props.max}
        value={props.value}
        // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
        required={props.required ?? false}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </Field>
  );
}

export function SelectField(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly { value: string; label: string }[];
  readonly allowEmpty?: boolean;
  readonly required?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Field id={props.id} label={props.label}>
      <NativeSelect
        id={props.id}
        value={props.value}
        // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
        required={props.required ?? false}
        onChange={(event) => props.onChange(event.target.value)}
        className='w-full'
      >
        {/* A choice of its own for the empty value ("whole club") is what shows then, not "choose". */}
        {props.allowEmpty ||
        (props.value === '' &&
          !props.options.some((o) => o.value === '' && o.label !== '')) ? (
          <NativeSelectOption value=''>
            {t('edu.common.choose')}
          </NativeSelectOption>
        ) : null}
        {props.options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

/** A dialog around a form: Enter or the save button submits once; the error is shown inside the dialog. */
export function FormDialog(props: {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string;
  readonly onClose: () => void;
  readonly onSubmit: () => Promise<void>;
  /** The text of the submit button; "Save" by default. */
  readonly submitLabel?: string;
  /** Holds the submit button back, e.g. until the figures to confirm are on screen. */
  readonly submitDisabled?: boolean;
  /** When this value changes, the refusal of the last attempt is taken off the form. */
  readonly errorKey?: string;
  /** The form's own wording for a refusal it knows better than the reason code does. */
  readonly errorText?: (cause: unknown) => string | undefined;
  readonly children?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const message = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [errorKey, setErrorKey] = useState(props.errorKey);
  if (errorKey !== props.errorKey) {
    setErrorKey(props.errorKey);
    setError(undefined);
  }
  const submit = async (): Promise<void> => {
    if (busy || props.submitDisabled) return;
    setBusy(true);
    setError(undefined);
    try {
      await props.onSubmit();
      props.onClose();
    } catch (cause) {
      setError(props.errorText?.(cause) ?? message(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => (open ? undefined : props.onClose())}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          {props.description ? (
            <DialogDescription>{props.description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <FeedbackForm
          className='flex flex-col gap-4'
          submitting={busy}
          onSubmit={submit}
        >
          {props.children}
          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {t('edu.common.cancel')}
            </Button>
            <Button type='submit' disabled={busy || props.submitDisabled}>
              {busy
                ? t('edu.common.saving')
                : (props.submitLabel ?? t('edu.common.save'))}
            </Button>
          </DialogFooter>
        </FeedbackForm>
      </DialogContent>
    </Dialog>
  );
}
