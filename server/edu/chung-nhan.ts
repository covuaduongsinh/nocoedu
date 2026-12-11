import { randomInt } from 'node:crypto';

import type { DatabaseManager } from '@nocobase/db';

import {
  CERT_CODE_ALPHABET,
  CERT_CODE_LENGTH,
  formatCertificateCode,
  type CertificateStatus,
  type PublicCertificate,
} from '../../shared/edu-chung-nhan.js';
import { resultOf } from './kiem-tra.js';
import { asText } from './names.js';
import { chunksOf, type Row } from './read-all.js';
import { publicName } from './su-kien.js';

/**
 * Rules of the level-up certificates (D4-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * - A certificate is issued on purpose (`/chungNhan/cap`), never by confirming a level-up: one per level-up.
 * - **The row holds no name.** It is read from the student when the certificate is printed or looked up, and always
 *   abbreviated (decision 28): there is no way to show the full name.
 * - The public lookup is **off by default** (`EDU_CERT_PUBLIC_PAGE`); issuing and printing work without it.
 */
export const certPageOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_CERT_PUBLIC_PAGE ?? '').trim().toLowerCase(),
  );

/** The address of decision 28, which forwards to wherever the lookup lives (so a printed code outlives the platform). */
export const DEFAULT_VERIFY_URL = 'https://dsc.edu.vn/xac-thuc';

/**
 * The lookup address printed in the QR: `EDU_CERT_VERIFY_URL` when it is an `http(s)` address, else the default. Any
 * fragment is dropped, because the code goes there.
 */
export function verifyUrl(): { url: string; configured: boolean } {
  const value = (process.env.EDU_CERT_VERIFY_URL ?? '').trim();
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      parsed.hash = '';
      return { url: parsed.href, configured: true };
    }
  } catch {
    // Not an address: the default is used and the staff page says it is not configured.
  }
  return { url: DEFAULT_VERIFY_URL, configured: false };
}

/** The address of one certificate. The code travels after `#`, which a browser keeps across a forwarding. */
export const certificateUrl = (code: string): string =>
  `${verifyUrl().url}#${formatCertificateCode(code)}`;

/** A new random code; each character is drawn on its own. */
export function newCertificateCode(): string {
  let code = '';
  for (let i = 0; i < CERT_CODE_LENGTH; i += 1)
    code += CERT_CODE_ALPHABET[randomInt(CERT_CODE_ALPHABET.length)];
  return code;
}

/**
 * "Nguyễn Minh An" → "N. M. An". A name of one word is cut to its initial too, so the certificate and the lookup never
 * carry a whole name.
 */
export function certificateName(fullName: string): string {
  const name = fullName.normalize('NFC').trim();
  const words = name.split(/\s+/u).filter(Boolean);
  if (words.length >= 2) return publicName(name);
  const initial = [...(words[0] ?? '')][0];
  return initial ? `${initial.toUpperCase()}.` : '';
}

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The key of a student and the level a test covers. */
const passKey = (hocVienId: number, levelKey: string): string =>
  `${hocVienId}:${levelKey}`;

/**
 * Which of these students passed a closed `len_cap` test of the level they moved up **from**. The caller has already
 * checked that it may see the students; the tests are read as they are.
 */
export async function passedLevelTests(
  query: Query,
  students: readonly { hocVienId: number; levelKey: string }[],
): Promise<(hocVienId: number, levelKey: string) => boolean> {
  const passed = new Set<string>();
  const wanted = new Set(
    students.map((one) => passKey(one.hocVienId, one.levelKey)),
  );
  const ids = [...new Set(students.map((one) => one.hocVienId))];
  const marks: Row[] = [];
  for (const part of chunksOf(ids, 400))
    marks.push(
      ...(await query
        .selectFrom('eduKetQuaKiemTra')
        .select(['baiKiemTraId', 'kyNangId', 'hocVienId', 'diem'])
        .where('hocVienId', 'in', part)
        .execute()),
    );
  const testIds = [...new Set(marks.map((mark) => Number(mark.baiKiemTraId)))];
  for (const part of chunksOf(testIds, 400)) {
    const tests = await query
      .selectFrom('eduBaiKiemTra')
      .select(['id', 'levelKey', 'diemDat'])
      .where('id', 'in', part)
      .where('loai', '=', 'len_cap')
      .where('trangThai', '=', 'da_chot')
      .execute();
    if (!tests.length) continue;
    const skills = await query
      .selectFrom('eduBaiKiemTraKyNang')
      .select(['baiKiemTraId', 'kyNangId', 'diemToiDa'])
      .where(
        'baiKiemTraId',
        'in',
        tests.map((test) => Number(test.id)),
      )
      .execute();
    for (const test of tests) {
      const testId = Number(test.id);
      const covered = skills
        .filter((skill) => Number(skill.baiKiemTraId) === testId)
        .map((skill) => ({
          kyNangId: Number(skill.kyNangId),
          diemToiDa: Number(skill.diemToiDa),
        }));
      const byStudent = new Map<number, Map<number, number>>();
      for (const mark of marks) {
        if (Number(mark.baiKiemTraId) !== testId) continue;
        const own =
          byStudent.get(Number(mark.hocVienId)) ?? new Map<number, number>();
        own.set(Number(mark.kyNangId), Number(mark.diem));
        byStudent.set(Number(mark.hocVienId), own);
      }
      for (const [hocVienId, own] of byStudent) {
        const key = passKey(hocVienId, asText(test.levelKey));
        if (wanted.has(key) && resultOf(covered, own, Number(test.diemDat)).dat)
          passed.add(key);
      }
    }
  }
  return (hocVienId, levelKey) => passed.has(passKey(hocVienId, levelKey));
}

/** A certificate row and the full name of its student as what may leave the server: the name abbreviated, no id. */
export function publicCertificate(
  row: Row,
  fullName: string,
): PublicCertificate {
  return {
    ma: formatCertificateCode(asText(row.ma)),
    ten: certificateName(fullName),
    tuCap: asText(row.tuLevelKey) || null,
    denCap: asText(row.denLevelKey),
    ngayLenCap: asText(row.ngayLenCap),
    ngayCap: asText(row.ngayCap),
    trangThai: asText(row.trangThai) as CertificateStatus,
  };
}
