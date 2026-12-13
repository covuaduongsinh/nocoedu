import { describe, expect, it } from 'vitest';

import {
  LarkBaseParseError,
  extractAttendanceFromTable,
  parseFlexibleDateText,
  parseLarkBaseSnapshot,
  timestampMsToDateVn,
} from '../../shared/edu-lark-base.js';

function makeSnapshot() {
  const tableMap = {
    tblLop: { id: 'tblLop', name: 'LopHoc' },
    tblHv: { id: 'tblHv', name: 'HocVien' },
    tblNx2026: { id: 'tblNx2026', name: '2026 Nhận xét mỗi buổi' },
    tblNx2025: { id: 'tblNx2025', name: '2025 Nhận xét mỗi buổi' },
    tblOther: { id: 'tblOther', name: 'Contact' },
  };
  const base = {
    name: 'CLB Mẫu',
    token: 'B123',
    timezone: 'Asia/Bangkok',
  };

  return {
    '0': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblLop', name: '' },
            primaryKey: 'fldLopTen',
            fieldMap: {
              fldLopTen: { name: 'Tên lớp', type: 1 },
              fldCoSo: {
                name: 'cơ sở',
                type: 3,
                property: { options: [{ id: 'optKL', name: 'Kim Liên' }] },
              },
            },
          },
          recordMap: {
            recLop1: {
              fldLopTen: { value: [{ type: 'text', text: 'KL - T35' }] },
              fldCoSo: { value: 'optKL' },
            },
            recLop2: {
              fldLopTen: { value: [{ type: 'text', text: 'VP - T26' }] },
            },
          },
        },
      },
    },
    '1': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblHv', name: '' },
            primaryKey: 'fldHvTen',
            fieldMap: {
              fldHvTen: { name: 'Học viên', type: 1 },
              fldHvId: { name: 'ID Học viên', type: 1005 },
            },
          },
          recordMap: {
            recHv1: {
              fldHvTen: { value: [{ type: 'text', text: 'Học viên Mẫu 01' }] },
              fldHvId: { value: [{ number: '001', sequence: 'HV001' }] },
            },
            recHv2: {
              fldHvTen: { value: [{ type: 'text', text: 'Học viên Mẫu 02' }] },
              fldHvId: { value: [{ number: '002', sequence: 'HV002' }] },
            },
          },
        },
      },
    },
    '2': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblNx2026', name: '' },
            primaryKey: 'fldNgayText',
            fieldMap: {
              fldNgayText: { name: 'Ngày học', type: 1 },
              fldNgayMs: { name: 'Ngày học - Day format', type: 5 },
              fldHs: {
                name: 'Tên HS',
                type: 18,
                property: { tableId: 'tblHv' },
              },
              fldLop: {
                name: 'Lớp',
                type: 18,
                property: { tableId: 'tblLop' },
              },
              fldCoMat: { name: 'có mặt', type: 2 },
              fldBtvn: { name: 'Làm BTVN', type: 2 },
              fldYThuc: { name: 'Ý thức', type: 2 },
              fldNhanXet: { name: 'Nhận xét', type: 1 },
              fldKeHoach: { name: 'Kế hoạch dạy', type: 1 },
              fldKienThuc: { name: 'Kiến thức / lý thuyết mới', type: 1 },
              fldGiaoBtvn: { name: 'Giao BTVN', type: 1 },
              fldKhSau: { name: 'KH buổi sau', type: 1 },
            },
          },
          recordMap: {
            // 2026-12-10 00:00:00+07:00 = 2026-12-09T17:00:00Z
            recAtt1: {
              fldNgayMs: { value: Date.UTC(2026, 11, 9, 17, 0, 0) },
              fldHs: { value: ['recHv1'] },
              fldLop: { value: ['recLop1'] },
              fldCoMat: { value: 1 },
              fldBtvn: { value: 1 },
              fldYThuc: { value: 9 },
              fldNhanXet: { value: [{ type: 'text', text: 'Tập trung tốt' }] },
              fldKeHoach: { value: [{ type: 'text', text: 'Khai cuộc' }] },
              fldKienThuc: { value: [{ type: 'text', text: 'Ghìm quân' }] },
              fldGiaoBtvn: { value: [{ type: 'text', text: 'Bài 1-5' }] },
              fldKhSau: { value: [{ type: 'text', text: 'Đòn xiên' }] },
            },
            // Date falls back to dd/MM/yyyy text field
            recAtt2: {
              fldNgayText: { value: [{ type: 'text', text: '12/12/2026' }] },
              fldHs: { value: ['recHv2'] },
              fldLop: { value: ['recLop2'] },
              fldCoMat: { value: 0 },
              fldBtvn: null,
              fldYThuc: null,
            },
            // Completely blank row should be skipped
            recBlank: {},
          },
        },
      },
    },
    // Duplicate chunk for tblNx2026 with an extra record (simulates chunked snapshot)
    '3': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblNx2026', name: '' },
            fieldMap: {},
          },
          recordMap: {
            recAtt1: {
              fldNgayMs: { value: Date.UTC(2026, 11, 9, 17, 0, 0) },
              fldHs: { value: ['recHv1'] },
              fldLop: { value: ['recLop1'] },
              fldCoMat: { value: 1 },
              fldBtvn: { value: 1 },
              fldYThuc: { value: 9 },
              fldNhanXet: { value: [{ type: 'text', text: 'Tập trung tốt' }] },
              fldKeHoach: { value: [{ type: 'text', text: 'Khai cuộc' }] },
              fldKienThuc: { value: [{ type: 'text', text: 'Ghìm quân' }] },
              fldGiaoBtvn: { value: [{ type: 'text', text: 'Bài 1-5' }] },
              fldKhSau: { value: [{ type: 'text', text: 'Đòn xiên' }] },
            },
          },
        },
      },
    },
    '4': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblNx2025', name: '' },
            fieldMap: {
              fldNgay: { name: 'Ngày học', type: 1 },
            },
          },
          recordMap: {},
        },
      },
    },
    '5': {
      schema: {
        base,
        tableMap,
        data: {
          table: {
            meta: { id: 'tblOther', name: '' },
            fieldMap: {
              fldName: { name: 'Họ và tên PH contact', type: 1 },
            },
          },
          recordMap: { recC1: {} },
        },
      },
    },
  };
}

describe('shared/edu-lark-base parser', () => {
  it('parses tables, deduplicates chunks, and ranks attendance candidates newest first', () => {
    const parsed = parseLarkBaseSnapshot(makeSnapshot());
    expect(parsed.baseName).toBe('CLB Mẫu');
    expect(parsed.baseToken).toBe('B123');
    expect(parsed.tables.map((t) => t.id)).toEqual([
      'tblNx2026',
      'tblNx2025',
      'tblOther',
      'tblHv',
      'tblLop',
    ]);
    expect(parsed.tables[0]?.isAttendanceCandidate).toBe(true);
    expect(parsed.tables[0]?.detectedYear).toBe(2026);
    expect(parsed.tables[0]?.recordCount).toBe(3);
  });

  it('extracts attendance rows with resolved links, VN dates, and filters', () => {
    const parsed = parseLarkBaseSnapshot(makeSnapshot());
    const extracted = extractAttendanceFromTable(parsed, 'tblNx2026');

    expect(extracted.totalInTable).toBe(3);
    expect(extracted.emptyRowsSkipped).toBe(1);
    expect(extracted.dateMin).toBe('2026-12-10');
    expect(extracted.dateMax).toBe('2026-12-12');
    expect(extracted.classes).toEqual(['KL - T35', 'VP - T26']);
    expect(extracted.rows).toHaveLength(2);

    // Sorted newest date first
    expect(extracted.rows[0]).toMatchObject({
      recordId: 'recAtt2',
      ngay: '2026-12-12',
      lopRecId: 'recLop2',
      lopTen: 'VP - T26',
      hocVienRecId: 'recHv2',
      hocVienMa: 'HV002',
      hocVienTen: 'Học viên Mẫu 02',
      coMatRaw: 0,
      lamBtvnRaw: null,
      yThucRaw: null,
    });

    expect(extracted.rows[1]).toMatchObject({
      recordId: 'recAtt1',
      ngay: '2026-12-10',
      lopRecId: 'recLop1',
      lopTen: 'KL - T35',
      hocVienRecId: 'recHv1',
      hocVienMa: 'HV001',
      hocVienTen: 'Học viên Mẫu 01',
      coMatRaw: 1,
      lamBtvnRaw: 1,
      yThucRaw: 9,
      nhanXet: 'Tập trung tốt',
      keHoachDay: 'Khai cuộc',
      kienThucMoi: 'Ghìm quân',
      giaoBtvn: 'Bài 1-5',
      keHoachBuoiSau: 'Đòn xiên',
    });

    const filtered = extractAttendanceFromTable(parsed, 'tblNx2026', {
      tuNgay: '2026-12-11',
      denNgay: '2026-12-13',
      lopTen: 'VP - T26',
    });
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.rows[0]?.recordId).toBe('recAtt2');
  });

  it('reads the comment from "Nhận xét" and keeps "Ghi chú" apart, whatever the column order', () => {
    const snapshot = [
      {
        schema: {
          base: { name: 'CLB Mẫu', token: 'B1' },
          tableMap: { tblNx: { id: 'tblNx', name: '2026 Nhận xét mỗi buổi' } },
          data: {
            table: {
              meta: { id: 'tblNx', name: '' },
              fieldMap: {
                fldGhiChu: { name: 'Ghi chú', type: 1 },
                fldNhanXet: { name: 'Nhận xét', type: 1 },
                fldNgay: { name: 'Ngày học', type: 1 },
                fldCoMat: { name: 'có mặt', type: 2 },
                fldHs: { name: 'Tên HS', type: 1 },
              },
            },
            recordMap: {
              recA: {
                fldGhiChu: { value: [{ type: 'text', text: 'ghi chú riêng' }] },
                fldNhanXet: {
                  value: [{ type: 'text', text: 'nhận xét cho PH' }],
                },
                fldNgay: { value: [{ type: 'text', text: '07/12/2026' }] },
                fldCoMat: { value: 1 },
                fldHs: { value: [{ type: 'text', text: 'Học viên Mẫu' }] },
              },
              recB: {
                fldGhiChu: {
                  value: [{ type: 'text', text: 'chỉ có ghi chú' }],
                },
                fldNgay: { value: [{ type: 'text', text: '07/12/2026' }] },
                fldCoMat: { value: 1 },
                fldHs: { value: [{ type: 'text', text: 'Học viên Mẫu 2' }] },
              },
            },
          },
        },
      },
    ];
    const parsed = parseLarkBaseSnapshot(snapshot);
    const rows = extractAttendanceFromTable(parsed, 'tblNx').rows;
    const a = rows.find((r) => r.recordId === 'recA');
    const b = rows.find((r) => r.recordId === 'recB');
    expect(a).toMatchObject({
      nhanXet: 'nhận xét cho PH',
      ghiChu: 'ghi chú riêng',
    });
    expect(b).toMatchObject({ nhanXet: null, ghiChu: 'chỉ có ghi chú' });
  });

  it('parses real Lark Base array-shaped gzipSnapshot payloads', () => {
    const asArray = Object.values(makeSnapshot());
    const parsed = parseLarkBaseSnapshot(asArray);
    expect(parsed.baseName).toBe('CLB Mẫu');
    expect(parsed.tables[0]?.id).toBe('tblNx2026');
    const extracted = extractAttendanceFromTable(parsed, 'tblNx2026');
    expect(extracted.rows).toHaveLength(2);
  });

  it('rejects invalid or empty snapshots with stable error codes', () => {
    expect(() => parseLarkBaseSnapshot(null)).toThrowError(LarkBaseParseError);
    expect(() => parseLarkBaseSnapshot({})).toThrowError(/No tables/);
  });

  it('parses flexible dates and VN timestamps accurately', () => {
    expect(timestampMsToDateVn(Date.UTC(2026, 11, 9, 17, 0, 0))).toBe(
      '2026-12-10',
    );
    expect(parseFlexibleDateText('5/1/2026')).toBe('2026-01-05');
    expect(parseFlexibleDateText('2026-12-13')).toBe('2026-12-13');
    expect(parseFlexibleDateText('31/02/2026')).toBeNull();
  });
});
