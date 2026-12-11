/** Renewal requests of parents (D4-05): what the server and the screens share. No money anywhere here. */
export const RENEWAL_STATUSES = ['moi', 'da_duyet', 'tu_choi'] as const;
export type RenewalStatus = (typeof RENEWAL_STATUSES)[number];

/** The answers the staff can give to an open request. */
export const RENEWAL_ANSWERS = ['da_duyet', 'tu_choi'] as const;
export type RenewalAnswer = (typeof RENEWAL_ANSWERS)[number];

export const RENEWAL_NOTE_MAX = 500;

/** What the portal shows about one child. */
export interface ParentRenewal {
  /** Whether the child is due for the next term. */
  readonly denHan: boolean;
  /** The day (`YYYY-MM-DD`) the open request was sent, or null when there is none. */
  readonly dangCho: string | null;
  /** The day the centre last answered, while a new request is still refused because of it; else null. */
  readonly daTraLoi: string | null;
}
