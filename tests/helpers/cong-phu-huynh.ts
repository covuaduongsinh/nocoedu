import { hashToken } from '../../server/edu/btvn.js';

let query: any;

/** The database {@link withDigits} reads the parent's number from; set it when a test arranges its school. */
export function readNumbersFrom(q: unknown): void {
  query = q;
}

/**
 * The body of a request as a parent's browser sends it: opening a link (`moLink` with a token alone) also gives the
 * last four digits of that parent's phone number (V-18). Every other body is returned as it is.
 */
export async function withDigits(
  path: string,
  body: unknown,
): Promise<unknown> {
  const input = body as { token?: unknown };
  if (path !== '/congPhuHuynh/moLink' || Object.keys(input).join() !== 'token')
    return body;
  const token = String(input.token);
  const link = await query
    .selectFrom('eduLinkPhuHuynh')
    .select('phuHuynhId')
    .where('tokenHash', '=', hashToken(token))
    .executeTakeFirst();
  const parent =
    link &&
    (await query
      .selectFrom('eduPhuHuynh')
      .select('soDienThoai')
      .where('id', '=', Number(link.phuHuynhId))
      .executeTakeFirst());
  return {
    token,
    bonSo: String(parent?.soDienThoai ?? '0000')
      .replace(/\D/gu, '')
      .slice(-4),
  };
}
