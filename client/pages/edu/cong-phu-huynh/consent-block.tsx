import { ApiClientError, useApiClient } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';

import type {
  ConsentPurpose,
  ConsentTerms,
  ParentConsent,
  ParentConsentPage,
} from '../../../../shared/edu-dong-y.js';
import { formatDayVn } from '../format.js';
import { PORTAL_MESSAGE_KEYS, portalRefusal } from './portal-refusal.js';

/** The refusals of a consent answer that have a sentence of their own. */
const OWN_MESSAGES = {
  EDU_CONSENT_TERMS_VERSION: 'edu.errors.EDU_CONSENT_TERMS_VERSION',
  EDU_CONSENT_CHILD_REQUIRED: 'edu.errors.EDU_CONSENT_CHILD_REQUIRED',
} as const;

const reasonOf = (error: unknown): string =>
  error instanceof ApiClientError ? (error.reason ?? '') : '';

const messageKeyOf = (error: unknown): string =>
  OWN_MESSAGES[reasonOf(error) as keyof typeof OWN_MESSAGES] ??
  PORTAL_MESSAGE_KEYS[portalRefusal(error)];

/**
 * The consents of one child in the parent portal (D4-07): each purpose with the wording of the current version, where it
 * stands, and the buttons to agree, decline or withdraw. For a child of 7 or more, "agree" needs the box that says the
 * child agrees too. The wording comes from the server, so the version sent back is the one that was read.
 */
export function ParentConsents({
  hocVienId,
}: {
  readonly hocVienId: number;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const api = useApiClient();
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState<ParentConsentPage>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [childAgrees, setChildAgrees] = useState<
    Partial<Record<ConsentPurpose, boolean>>
  >({});

  useEffect(() => {
    let live = true;
    void api
      .request<{ data: ParentConsentPage }>({
        path: 'congPhuHuynh/dongY',
        method: 'POST',
        json: { hocVienId },
      })
      .then((body) => {
        if (live) setPage(body.data);
      })
      .catch((cause: unknown) => {
        if (live) setError(messageKeyOf(cause));
      });
    return () => {
      live = false;
    };
  }, [api, hocVienId, version]);

  const send = async (path: string, json: object): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const body = await api.request<{ data: ParentConsentPage }>({
        path,
        method: 'POST',
        json,
      });
      setPage(body.data);
      setChildAgrees({});
    } catch (cause) {
      setError(messageKeyOf(cause));
      // New wording: show it, and have the parent read it before answering again.
      if (reasonOf(cause) === 'EDU_CONSENT_TERMS_VERSION') {
        setChildAgrees({});
        setVersion((value) => value + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  const title = t('edu.ph.consent.title');
  const language = locale.startsWith('zh')
    ? 'zh'
    : locale.startsWith('en')
      ? 'en'
      : 'vi';
  const terms: ConsentTerms | undefined = page?.dieuKhoan[language];

  const answer = (item: ParentConsent, dongY: boolean): void => {
    void send('congPhuHuynh/dongY/ghiNhan', {
      hocVienId,
      mucDich: item.mucDich,
      dongY,
      treDongY: dongY && childAgrees[item.mucDich] === true,
      phienBan: page?.phienBan,
    });
  };

  return (
    <section
      aria-label={title}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground'
    >
      <h2 className='text-base font-semibold'>{title}</h2>
      {error ? (
        <p role='alert' className='text-sm font-medium text-destructive'>
          {t(error)}
        </p>
      ) : null}
      {!page || !terms ? (
        error ? (
          <Button
            variant='outline'
            onClick={() => {
              setError(undefined);
              setVersion((value) => value + 1);
            }}
          >
            {t('edu.common.retry')}
          </Button>
        ) : (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        )
      ) : (
        <>
          <p className='text-sm'>{terms.moDau}</p>
          <ul className='flex flex-col gap-4'>
            {page.mucDich.map((item) => {
              const text = terms.mucDich[item.mucDich];
              const agreed = item.trangThai === 'dong_y';
              return (
                <li
                  key={item.mucDich}
                  aria-label={text.tieuDe}
                  className='flex flex-col gap-2 border-t pt-3'
                >
                  <h3 className='text-sm font-semibold'>{text.tieuDe}</h3>
                  <p className='text-sm'>{text.noiDung}</p>
                  <p className='text-sm font-medium'>
                    {t(`edu.ph.consent.state.${item.trangThai}`, {
                      day: item.ngay ? formatDayVn(item.ngay) : '',
                    })}
                  </p>
                  {agreed ? (
                    <Button
                      variant='outline'
                      disabled={busy}
                      onClick={() =>
                        void send('congPhuHuynh/dongY/rutLai', {
                          hocVienId,
                          mucDich: item.mucDich,
                        })
                      }
                    >
                      {t('edu.ph.consent.withdraw')}
                    </Button>
                  ) : (
                    <>
                      {page.canTreDongY ? (
                        <label
                          htmlFor={`consent-child-agrees-${item.mucDich}`}
                          className='flex items-start gap-2 text-sm'
                        >
                          <Checkbox
                            id={`consent-child-agrees-${item.mucDich}`}
                            className='mt-0.5'
                            checked={childAgrees[item.mucDich] === true}
                            onCheckedChange={(checked) =>
                              setChildAgrees((current) => ({
                                ...current,
                                [item.mucDich]: checked === true,
                              }))
                            }
                          />
                          <span>{terms.treDongY}</span>
                        </label>
                      ) : null}
                      <div className='grid grid-cols-2 gap-2'>
                        <Button
                          disabled={
                            busy ||
                            (page.canTreDongY &&
                              childAgrees[item.mucDich] !== true)
                          }
                          onClick={() => answer(item, true)}
                        >
                          {t('edu.ph.consent.agree')}
                        </Button>
                        <Button
                          variant='outline'
                          disabled={busy || item.trangThai === 'tu_choi'}
                          onClick={() => answer(item, false)}
                        >
                          {t('edu.ph.consent.refuse')}
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <p className='text-sm text-muted-foreground'>{terms.quyen}</p>
          <p className='text-sm text-muted-foreground'>{terms.ghiChuPhapLy}</p>
          {language === 'vi' ? null : (
            <Collapsible className='text-sm'>
              <CollapsibleTrigger className='cursor-pointer text-left font-medium underline'>
                {t('edu.ph.consent.binding')}
              </CollapsibleTrigger>
              <CollapsibleContent
                lang='vi'
                className='flex flex-col gap-2 pt-2'
              >
                <p>{page.dieuKhoan.vi.moDau}</p>
                {page.mucDich.map((item) => (
                  <p key={item.mucDich}>
                    <strong>
                      {page.dieuKhoan.vi.mucDich[item.mucDich].tieuDe}:
                    </strong>{' '}
                    {page.dieuKhoan.vi.mucDich[item.mucDich].noiDung}
                  </p>
                ))}
                <p>{page.dieuKhoan.vi.treDongY}</p>
                <p>{page.dieuKhoan.vi.quyen}</p>
              </CollapsibleContent>
            </Collapsible>
          )}
          <p className='text-xs text-muted-foreground'>
            {t('edu.ph.consent.version', { version: page.phienBan })}
          </p>
        </>
      )}
    </section>
  );
}
