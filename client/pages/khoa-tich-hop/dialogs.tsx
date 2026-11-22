import { copyText, useToaster } from '@nocobase/app-client';
import { useAuthenticationClient } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Copy, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

import {
  daysToSeconds,
  DEFAULT_DAYS,
  errorCode,
  MAX_DAYS,
  MAX_NAME_LENGTH,
  MIN_DAYS,
  parseDays,
  type KeyRow,
} from './api-keys.js';

/** The page's wording for a Better Auth error code, or the generic message; Better Auth's own text is never shown. */
function useKeyErrorMessage(): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) => {
    const code = errorCode(error);
    const key = code ? `edu.khoaTichHop.errors.${code}` : '';
    const text = key ? t(key) : '';
    return text && text !== key ? text : t('edu.khoaTichHop.errors.generic');
  };
}

/** Name and lifetime of a new key. On success it hands the secret to the page and keeps no copy of it. */
export function CreateKeyDialog(props: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCreated: (name: string, secret: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const client = useAuthenticationClient();
  const message = useKeyErrorMessage();
  const id = useId();
  const [name, setName] = useState('');
  const [days, setDays] = useState(String(DEFAULT_DAYS));
  const [never, setNever] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const trimmed = name.trim();
  const nameError = !trimmed
    ? t('edu.khoaTichHop.nameRequired')
    : trimmed.length > MAX_NAME_LENGTH
      ? t('edu.khoaTichHop.nameTooLong')
      : undefined;
  const parsedDays = parseDays(days);
  const daysError =
    !never && parsedDays === null
      ? t('edu.khoaTichHop.daysInvalid')
      : undefined;

  const reset = () => {
    setName('');
    setDays(String(DEFAULT_DAYS));
    setNever(false);
    setSubmitted(false);
    setError(undefined);
  };
  const close = () => {
    if (busy) return;
    reset();
    props.onClose();
  };

  const submit = async () => {
    setSubmitted(true);
    if (busy || nameError || daysError) return;
    setBusy(true);
    setError(undefined);
    try {
      // "Never expires" leaves `expiresIn` out: `apiKey()` keeps Better Auth's `defaultExpiresIn: null`. Were the
      // server configured otherwise, its refusal is shown here instead.
      const result = await client.apiKey.create({
        name: trimmed,
        ...(never || parsedDays === null
          ? {}
          : { expiresIn: daysToSeconds(parsedDays) }),
      });
      if (result.error || !result.data?.key) {
        setError(message(result.error));
        return;
      }
      const secret = result.data.key;
      reset();
      props.onCreated(trimmed, secret);
    } catch {
      setError(t('edu.khoaTichHop.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={(open) => (open ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('edu.khoaTichHop.createTitle')}</DialogTitle>
          <DialogDescription>
            {t('edu.khoaTichHop.createDescription')}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className='flex flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field data-invalid={submitted && nameError ? true : undefined}>
            <FieldLabel htmlFor={`${id}-name`}>
              {t('edu.khoaTichHop.name')}
            </FieldLabel>
            <Input
              id={`${id}-name`}
              value={name}
              autoComplete='off'
              maxLength={MAX_NAME_LENGTH}
              aria-invalid={submitted && nameError ? true : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldDescription>{t('edu.khoaTichHop.nameHint')}</FieldDescription>
            {submitted && nameError ? (
              <FieldError>{nameError}</FieldError>
            ) : null}
          </Field>
          <Field data-invalid={submitted && daysError ? true : undefined}>
            <FieldLabel htmlFor={`${id}-days`}>
              {t('edu.khoaTichHop.days')}
            </FieldLabel>
            <Input
              id={`${id}-days`}
              type='number'
              inputMode='numeric'
              min={MIN_DAYS}
              max={MAX_DAYS}
              step={1}
              value={days}
              disabled={never}
              aria-invalid={submitted && daysError ? true : undefined}
              onChange={(event) => setDays(event.target.value)}
            />
            <FieldDescription>{t('edu.khoaTichHop.daysHint')}</FieldDescription>
            {submitted && daysError ? (
              <FieldError>{daysError}</FieldError>
            ) : null}
          </Field>
          <div className='flex items-start gap-2'>
            <Checkbox
              id={`${id}-never`}
              checked={never}
              onCheckedChange={(checked) => setNever(checked === true)}
            />
            <div className='flex flex-col gap-1'>
              <Label htmlFor={`${id}-never`}>
                {t('edu.khoaTichHop.neverExpires')}
              </Label>
              <p className='text-sm text-muted-foreground'>
                {t('edu.khoaTichHop.neverExpiresHint')}
              </p>
            </div>
          </div>
          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={close}>
              {t('edu.common.cancel')}
            </Button>
            <Button type='submit' disabled={busy}>
              {busy
                ? t('edu.khoaTichHop.creating')
                : t('edu.khoaTichHop.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The new key, shown once. A click outside does not close it, so the key is not lost by accident; the close button,
 * Escape and "I have copied it" do, and the page then drops the secret.
 */
export function CreatedKeyDialog(props: {
  readonly name: string;
  readonly secret: string;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const id = useId();
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    // The toast names the action only; the key itself is never put in a notification.
    const copied = await copyText(props.secret);
    setCopyFailed(!copied);
    if (copied)
      toaster.show({ type: 'success', title: t('edu.khoaTichHop.copied') });
  };

  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => (open ? null : props.onClose())}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('edu.khoaTichHop.createdTitle')}</DialogTitle>
          <DialogDescription>{props.name}</DialogDescription>
        </DialogHeader>
        <Alert className='border-(--status-warning)/30 bg-(--status-warning-background)'>
          <TriangleAlert className='text-(--status-warning)' />
          <AlertTitle className='text-(--status-warning)'>
            {t('edu.khoaTichHop.createdWarning')}
          </AlertTitle>
          <AlertDescription>
            {t('edu.khoaTichHop.createdHint')}
          </AlertDescription>
        </Alert>
        <div className='flex flex-col gap-2'>
          <Label htmlFor={`${id}-key`}>{t('edu.khoaTichHop.keyLabel')}</Label>
          <div className='flex gap-2'>
            <Input
              id={`${id}-key`}
              readOnly
              value={props.secret}
              spellCheck={false}
              autoComplete='off'
              className='font-mono text-xs'
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button type='button' variant='outline' onClick={() => void copy()}>
              <Copy data-icon='inline-start' />
              {t('edu.khoaTichHop.copy')}
            </Button>
          </div>
          {copyFailed ? (
            <p role='alert' className='text-sm text-destructive'>
              {t('edu.khoaTichHop.copyFailed')}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button type='button' onClick={props.onClose}>
            {t('edu.khoaTichHop.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Confirms and revokes one key: Better Auth deletes it, and a request made with it is refused with 401. */
export function RevokeKeyDialog(props: {
  readonly row: KeyRow;
  readonly onClose: () => void;
  readonly onRevoked: () => void;
  readonly onMissing: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const client = useAuthenticationClient();
  const toaster = useToaster();
  const message = useKeyErrorMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const name = props.row.name ?? '';

  const revoke = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await client.apiKey.delete({ keyId: props.row.id });
      if (result.error) {
        if (errorCode(result.error) === 'KEY_NOT_FOUND') {
          toaster.show({ type: 'error', title: message(result.error) });
          props.onMissing();
          return;
        }
        setError(message(result.error));
        return;
      }
      props.onRevoked();
    } catch {
      setError(t('edu.khoaTichHop.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => (open || busy ? null : props.onClose())}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('edu.khoaTichHop.revokeTitle', { name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('edu.khoaTichHop.revokeDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('edu.common.cancel')}
          </AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={busy}
            onClick={() => void revoke()}
          >
            {busy ? t('edu.khoaTichHop.revoking') : t('edu.khoaTichHop.revoke')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
