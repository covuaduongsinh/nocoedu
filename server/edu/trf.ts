/**
 * The tournament report file of FIDE, TRF-16 (D2-10b): what pairing software (Swiss-Manager, ds-pair) reads to start a
 * tournament. NocoEdu only lists who plays; it neither pairs nor ranks. Pure.
 *
 * Fields are at fixed columns, so every text is reduced to plain ASCII: no accents, no line break and nothing a
 * spreadsheet would read as a formula can enter the file.
 */
export interface TrfPlayer {
  readonly hoTen: string;
  /** Only the year is exported: the file leaves the club. */
  readonly namSinh: number | null;
  readonly fideId: string | null;
}

export interface TrfEvent {
  readonly ten: string;
  readonly diaDiem: string | null;
  /** `YYYY-MM-DD`. */
  readonly ngay: string;
}

/** `Nguyễn Văn Đức` becomes `Nguyen Van Duc`; whatever is not a letter, a digit or simple punctuation is dropped. */
export function plainText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .replace(/\s+/gu, ' ')
    .replace(/[^A-Za-z0-9 .,'()-]/gu, '')
    .replace(/\s+/gu, ' ')
    .replace(/^[ .,'()-]+/u, '')
    .trim();
}

/** The family name first, then a comma, as FIDE writes it: a Vietnamese name begins with the family name. */
export function fideName(hoTen: string): string {
  const [family = '', ...rest] = plainText(hoTen).replace(/,/gu, '').split(' ');
  return rest.length ? `${family}, ${rest.join(' ')}` : family;
}

/** One `001` line. Columns (from 1): rank 5-8, name 15-47, rating 49-52, federation 54-56, FIDE number 58-68,
 * birth 70-79, points 81-84, place 86-89. */
function playerLine(player: TrfPlayer, number: number): string {
  const fideId = /^\d{1,11}$/u.test(player.fideId ?? '') ? player.fideId! : '';
  const born = player.namSinh ? `${player.namSinh}/00/00` : '';
  return [
    '001',
    String(number).padStart(4),
    // Sex and title: NocoEdu does not keep them.
    '    ',
    fideName(player.hoTen).slice(0, 33).padEnd(33),
    '   0',
    'VIE',
    fideId.padStart(11),
    born.padEnd(10),
    ' 0.0',
    String(number).padStart(4),
  ].join(' ');
}

export function buildTrf(
  event: TrfEvent,
  players: readonly TrfPlayer[],
): string {
  const day = event.ngay.replace(/-/gu, '/');
  const lines = [
    `012 ${plainText(event.ten)}`,
    `022 ${plainText(event.diaDiem ?? '')}`,
    '032 VIE',
    `042 ${day}`,
    `052 ${day}`,
    `062 ${players.length}`,
    '072 0',
    '092 Individual',
    ...players.map((player, index) => playerLine(player, index + 1)),
  ];
  return `${lines.join('\r\n')}\r\n`;
}
