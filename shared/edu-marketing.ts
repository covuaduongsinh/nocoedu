/** Marketing campaigns (D2-09): the words shared by the server and the page. */
export const CHIEN_DICH_TRANG_THAI = ['dang_chay', 'tam_dung', 'xong'] as const;
export type ChienDichTrangThai = (typeof CHIEN_DICH_TRANG_THAI)[number];

/** The windows the performance report offers, in days. */
export const MARKETING_SO_NGAY = [30, 90, 180] as const;

/** The key a campaign is recognised by: the `utm_campaign` of its links, ignoring case and spaces around it. */
export const utmKey = (value: string): string => value.trim().toLowerCase();

/** A link to `page` carrying the marks of a campaign; `null` when `page` is not a web address. */
export function utmLink(
  page: string,
  marks: { source: string; medium: string; campaign: string },
): string | null {
  let url: URL;
  try {
    url = new URL(page.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const entries: [string, string][] = [
    ['utm_source', marks.source],
    ['utm_medium', marks.medium],
    ['utm_campaign', marks.campaign],
  ];
  for (const [key, value] of entries) {
    if (value.trim()) url.searchParams.set(key, value.trim());
  }
  return url.toString();
}
