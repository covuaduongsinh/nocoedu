import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const doc = readFileSync(
  resolve(__dirname, '../../docs/lark/nhap-production.md'),
  'utf8',
);

const bulletOf = (code: string) =>
  doc
    .split('\n')
    .find((line) => line.startsWith('- ') && line.includes(`\`${code}\``)) ??
  '';

describe('docs/lark/nhap-production.md', () => {
  it.each(['TONG_DEAL_DOI_HOC_VIEN', 'PHAT_SACH_DOI_SACH'])(
    'does not tell the reader to fix %s rows in the application',
    (code) => {
      const bullet = bulletOf(code);
      expect(bullet).not.toContain('sửa tay trong ứng dụng');
      expect(bullet).toContain('ứng dụng không sửa hay xoá được');
    },
  );

  it('describes the free trial session of the import', () => {
    expect(doc).toContain('Buổi học test không trừ');
  });
});
