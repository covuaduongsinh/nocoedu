/**
 * Pure parser for the decompressed `gzipSnapshot` inside a Lark Base `.base` export file.
 *
 * No Node or DOM dependencies so the browser can unpack a `.base` file locally (sending only the filtered attendance
 * rows to the server) while server/unit tests run the exact same code.
 */

export class LarkBaseParseError extends Error {
  constructor(
    readonly code:
      'INVALID_JSON' | 'MISSING_SNAPSHOT' | 'INVALID_SNAPSHOT' | 'EMPTY_BASE',
    message: string,
  ) {
    super(message);
    this.name = 'LarkBaseParseError';
  }
}

export interface LarkBaseFieldDef {
  readonly id: string;
  readonly name: string;
  readonly type: number;
  readonly linkTableId: string | null;
  readonly options: ReadonlyMap<string, string>;
}

export interface ParsedLarkTable {
  readonly id: string;
  readonly name: string;
  readonly primaryFieldId: string | null;
  readonly fields: readonly LarkBaseFieldDef[];
  readonly fieldById: ReadonlyMap<string, LarkBaseFieldDef>;
  /** Raw recordMap entries (`recordId -> { [fieldId]: cell }`), deduplicated across snapshot chunks. */
  readonly records: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
}

export interface LarkBaseTableSummary {
  readonly id: string;
  readonly name: string;
  readonly recordCount: number;
  readonly fieldNames: readonly string[];
  readonly isAttendanceCandidate: boolean;
  readonly detectedYear: number | null;
}

export interface ParsedLarkBase {
  readonly baseName: string;
  readonly baseToken: string;
  readonly timezone: string;
  readonly tables: readonly LarkBaseTableSummary[];
  readonly tableById: ReadonlyMap<string, ParsedLarkTable>;
}

/** One normalized attendance row extracted from a `.base` table and sent to the preview/commit API. */
export interface LarkBaseAttendanceRow {
  readonly recordId: string;
  readonly ngay: string | null;
  readonly lopRecId: string | null;
  readonly lopTen: string | null;
  readonly hocVienRecId: string | null;
  readonly hocVienMa: string | null;
  readonly hocVienTen: string | null;
  readonly coMatRaw: string | number | boolean | null;
  readonly lamBtvnRaw: string | number | boolean | null;
  readonly yThucRaw: string | number | null;
  readonly nhanXet: string | null;
  /** The "Ghi chú" column (private note). Never imported as the teacher's comment; only used to repair rows an earlier import filled by mistake. */
  readonly ghiChu: string | null;
  readonly keHoachDay: string | null;
  readonly kienThucMoi: string | null;
  readonly giaoBtvn: string | null;
  readonly keHoachBuoiSau: string | null;
}

export interface ExtractedAttendanceTable {
  readonly tableId: string;
  readonly tableName: string;
  readonly totalInTable: number;
  readonly emptyRowsSkipped: number;
  readonly classes: readonly string[];
  readonly dateMin: string | null;
  readonly dateMax: string | null;
  readonly rows: readonly LarkBaseAttendanceRow[];
}

const ATTENDANCE_TABLE_NAME = /^(\d{4})\s+Nhận xét mỗi buổi$/iu;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const normName = (raw: string): string =>
  raw.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ');

const pad2 = (n: string | number): string => String(n).padStart(2, '0');

/** Convert a timestamp in ms to `YYYY-MM-DD` in Vietnam time (UTC+7). */
export function timestampMsToDateVn(ms: number): string | null {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + 7 * 3_600_000);
  const year = d.getUTCFullYear();
  if (year < 1990 || year > 2100) return null;
  return d.toISOString().slice(0, 10);
}

/** Parse `dd/MM/yyyy` or `YYYY-MM-DD` text into `YYYY-MM-DD`. */
export function parseFlexibleDateText(raw: string): string | null {
  const trimmed = raw.normalize('NFC').trim();
  if (!trimmed) return null;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(trimmed);
  if (isoMatch) {
    const [, y = '', m = '', d = ''] = isoMatch;
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === iso
      ? iso
      : null;
  }
  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u.exec(trimmed);
  if (dmyMatch) {
    const [, d = '', m = '', y = ''] = dmyMatch;
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === iso
      ? iso
      : null;
  }
  return null;
}

/** Unwrap the `{ value, modifiedTime, modifiedUser }` cell wrapper used inside `.base` snapshots. */
function unwrapCell(cell: unknown): unknown {
  if (isRecord(cell) && 'value' in cell) return cell.value;
  return cell;
}

/** Decode any `.base` cell into plain text (using field metadata for selects/auto-numbers/dates). */
export function decodeBaseCellText(
  cell: unknown,
  field?: LarkBaseFieldDef,
): string {
  const val = unwrapCell(cell);
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') {
    if (field && (field.type === 3 || field.type === 4)) {
      return (field.options.get(val) ?? val).trim();
    }
    return val.trim();
  }
  if (typeof val === 'number') {
    if (field?.type === 5) return timestampMsToDateVn(val) ?? '';
    return String(val);
  }
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (Array.isArray(val)) {
    const parts: string[] = [];
    for (const item of val) {
      if (typeof item === 'string') {
        if (field && (field.type === 3 || field.type === 4)) {
          parts.push(field.options.get(item) ?? item);
        } else {
          parts.push(item);
        }
      } else if (typeof item === 'number') {
        parts.push(String(item));
      } else if (isRecord(item)) {
        if (typeof item.text === 'string') parts.push(item.text);
        else if (typeof item.sequence === 'string') parts.push(item.sequence);
        else if (typeof item.number === 'string') parts.push(item.number);
        else if (typeof item.name === 'string') parts.push(item.name);
      }
    }
    return parts.join('').trim();
  }
  if (isRecord(val)) {
    if (typeof val.text === 'string') return val.text.trim();
    if (Array.isArray(val.users)) {
      return val.users
        .map((u) => (isRecord(u) && typeof u.name === 'string' ? u.name : ''))
        .filter(Boolean)
        .join(', ');
    }
  }
  return '';
}

/** Decode scalar (string | number | boolean | null) for attendance status, homework, awareness score. */
function decodeBaseScalar(
  cell: unknown,
  field?: LarkBaseFieldDef,
): string | number | boolean | null {
  const val = unwrapCell(cell);
  if (val === null || val === undefined) return null;
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (field && (field.type === 3 || field.type === 4)) {
      const label = (field.options.get(val) ?? val).trim();
      return label === '' ? null : label;
    }
    const trimmed = val.trim();
    return trimmed === '' ? null : trimmed;
  }
  const text = decodeBaseCellText(cell, field);
  return text === '' ? null : text;
}

/** Decode link record IDs (`rec...`) from a link field (`type: 18` or `21`). */
function decodeBaseLinkIds(cell: unknown): string[] {
  const val = unwrapCell(cell);
  if (!val) return [];
  const ids: string[] = [];
  if (Array.isArray(val)) {
    for (const item of val) {
      if (typeof item === 'string' && item.trim()) ids.push(item.trim());
      else if (isRecord(item)) {
        for (const key of ['record_ids', 'link_record_ids']) {
          const arr = item[key];
          if (Array.isArray(arr)) {
            for (const id of arr) if (typeof id === 'string') ids.push(id);
          }
        }
      }
    }
  } else if (isRecord(val)) {
    for (const key of ['record_ids', 'link_record_ids']) {
      const arr = val[key];
      if (Array.isArray(arr)) {
        for (const id of arr) if (typeof id === 'string') ids.push(id);
      }
    }
  }
  return ids;
}

function decodeBaseDate(
  cell: unknown,
  field?: LarkBaseFieldDef,
): string | null {
  const val = unwrapCell(cell);
  if (typeof val === 'number') return timestampMsToDateVn(val);
  if (typeof val === 'string') {
    if (/^\d{10,}$/u.test(val.trim())) {
      return timestampMsToDateVn(Number(val.trim()));
    }
    return parseFlexibleDateText(val);
  }
  const text = decodeBaseCellText(cell, field);
  return parseFlexibleDateText(text);
}

function findFieldByAliases(
  fields: readonly LarkBaseFieldDef[],
  aliases: readonly string[],
): LarkBaseFieldDef | undefined {
  const wanted = new Set(aliases.map(normName));
  return fields.find((f) => wanted.has(normName(f.name)));
}

function isCandidateAttendanceTable(
  name: string,
  fields: readonly LarkBaseFieldDef[],
): { candidate: boolean; year: number | null } {
  const match = ATTENDANCE_TABLE_NAME.exec(name.normalize('NFC').trim());
  if (match) return { candidate: true, year: Number(match[1]) };
  const hasDate = Boolean(
    findFieldByAliases(fields, [
      'Ngày học - Day format',
      'Ngày học',
      'Ngày',
      'Date',
    ]),
  );
  const hasStudent = Boolean(
    findFieldByAliases(fields, ['Tên HS', 'Học viên', 'Tên học viên']),
  );
  const hasPresent = Boolean(
    findFieldByAliases(fields, ['có mặt', 'Có mặt', 'Trạng thái', 'Điểm danh']),
  );
  return { candidate: hasDate && hasStudent && hasPresent, year: null };
}

/**
 * Parse the JSON object obtained by gunzipping `outer.gzipSnapshot` from a `.base` file.
 */
export function parseLarkBaseSnapshot(snapshot: unknown): ParsedLarkBase {
  if (!Array.isArray(snapshot) && !isRecord(snapshot)) {
    throw new LarkBaseParseError(
      'INVALID_SNAPSHOT',
      'Snapshot content inside .base file is not a valid array or object.',
    );
  }
  const chunks: readonly unknown[] = Array.isArray(snapshot)
    ? snapshot
    : Object.values(snapshot);

  let baseName = '';
  let baseToken = '';
  let timezone = 'Asia/Bangkok';
  const tableNameById = new Map<string, string>();
  const mergedTables = new Map<
    string,
    {
      id: string;
      primaryFieldId: string | null;
      fieldMap: Map<string, LarkBaseFieldDef>;
      records: Map<string, Readonly<Record<string, unknown>>>;
    }
  >();

  for (const chunk of chunks) {
    if (!isRecord(chunk) || !isRecord(chunk.schema)) continue;
    const schema = chunk.schema;

    if (isRecord(schema.base)) {
      if (!baseName && typeof schema.base.name === 'string') {
        baseName = schema.base.name;
      }
      if (!baseToken && typeof schema.base.token === 'string') {
        baseToken = schema.base.token;
      }
      if (typeof schema.base.timezone === 'string' && schema.base.timezone) {
        timezone = schema.base.timezone;
      }
    }

    if (isRecord(schema.tableMap)) {
      for (const [tid, tInfo] of Object.entries(schema.tableMap)) {
        if (isRecord(tInfo) && typeof tInfo.name === 'string' && tInfo.name) {
          tableNameById.set(tid, tInfo.name);
        }
      }
    }

    if (!isRecord(schema.data) || !isRecord(schema.data.table)) continue;
    const tableObj = schema.data.table;
    const meta = isRecord(tableObj.meta) ? tableObj.meta : {};
    const tableId = typeof meta.id === 'string' ? meta.id : '';
    if (!tableId) continue;

    if (
      typeof meta.name === 'string' &&
      meta.name &&
      !tableNameById.has(tableId)
    ) {
      tableNameById.set(tableId, meta.name);
    }

    let entry = mergedTables.get(tableId);
    if (!entry) {
      entry = {
        id: tableId,
        primaryFieldId:
          typeof tableObj.primaryKey === 'string' ? tableObj.primaryKey : null,
        fieldMap: new Map(),
        records: new Map(),
      };
      mergedTables.set(tableId, entry);
    } else if (
      !entry.primaryFieldId &&
      typeof tableObj.primaryKey === 'string'
    ) {
      entry.primaryFieldId = tableObj.primaryKey;
    }

    if (isRecord(tableObj.fieldMap)) {
      for (const [fid, rawField] of Object.entries(tableObj.fieldMap)) {
        if (!isRecord(rawField) || typeof rawField.name !== 'string') continue;
        const prop = isRecord(rawField.property) ? rawField.property : {};
        const options = new Map<string, string>();
        if (Array.isArray(prop.options)) {
          for (const opt of prop.options) {
            if (
              isRecord(opt) &&
              typeof opt.id === 'string' &&
              typeof opt.name === 'string'
            ) {
              options.set(opt.id, opt.name);
            }
          }
        }
        entry.fieldMap.set(fid, {
          id: fid,
          name: rawField.name,
          type: typeof rawField.type === 'number' ? rawField.type : 1,
          linkTableId:
            typeof prop.tableId === 'string' && prop.tableId
              ? prop.tableId
              : null,
          options,
        });
      }
    }

    if (isRecord(schema.data.recordMap)) {
      for (const [recId, rawRec] of Object.entries(schema.data.recordMap)) {
        if (isRecord(rawRec)) {
          entry.records.set(recId, rawRec);
        }
      }
    }
  }

  if (mergedTables.size === 0) {
    throw new LarkBaseParseError(
      'EMPTY_BASE',
      'No tables were found inside the .base file.',
    );
  }

  const tableById = new Map<string, ParsedLarkTable>();
  const summaries: LarkBaseTableSummary[] = [];

  for (const entry of mergedTables.values()) {
    const name = tableNameById.get(entry.id) ?? entry.id;
    const fields = [...entry.fieldMap.values()];
    const parsedTable: ParsedLarkTable = {
      id: entry.id,
      name,
      primaryFieldId: entry.primaryFieldId,
      fields,
      fieldById: entry.fieldMap,
      records: entry.records,
    };
    tableById.set(entry.id, parsedTable);
    const { candidate, year } = isCandidateAttendanceTable(name, fields);
    summaries.push({
      id: entry.id,
      name,
      recordCount: entry.records.size,
      fieldNames: fields.map((f) => f.name),
      isAttendanceCandidate: candidate,
      detectedYear: year,
    });
  }

  // Sort: attendance candidates (newest year first), then remaining tables by name.
  summaries.sort((a, b) => {
    if (a.isAttendanceCandidate !== b.isAttendanceCandidate) {
      return a.isAttendanceCandidate ? -1 : 1;
    }
    if (a.detectedYear !== b.detectedYear) {
      return (b.detectedYear ?? 0) - (a.detectedYear ?? 0);
    }
    return a.name.localeCompare(b.name, 'vi');
  });

  return {
    baseName: baseName || 'Lark Base',
    baseToken,
    timezone,
    tables: summaries,
    tableById,
  };
}

function readLinkedPrimaryText(
  table: ParsedLarkTable | undefined,
  recId: string,
  preferredAliases: readonly string[],
): string | null {
  if (!table) return null;
  const rec = table.records.get(recId);
  if (!rec) return null;
  const preferred = findFieldByAliases(table.fields, preferredAliases);
  if (preferred) {
    const text = decodeBaseCellText(rec[preferred.id], preferred);
    if (text) return text;
  }
  if (table.primaryFieldId) {
    const primary = table.fieldById.get(table.primaryFieldId);
    const text = decodeBaseCellText(rec[table.primaryFieldId], primary);
    if (text) return text;
  }
  return null;
}

/**
 * Extract normalized attendance rows from a chosen table in the parsed `.base`, resolving linked class and student
 * display names/codes from the linked tables right inside the same `.base` file.
 */
export function extractAttendanceFromTable(
  parsed: ParsedLarkBase,
  tableId: string,
  filters?: {
    readonly tuNgay?: string;
    readonly denNgay?: string;
    readonly lopTen?: string;
  },
): ExtractedAttendanceTable {
  const table = parsed.tableById.get(tableId);
  if (!table) {
    throw new LarkBaseParseError(
      'INVALID_SNAPSHOT',
      `Table "${tableId}" was not found in the .base file.`,
    );
  }

  const fDateFormat = findFieldByAliases(table.fields, [
    'Ngày học - Day format',
    'Ngày',
    'Date',
  ]);
  const fDateText = findFieldByAliases(table.fields, ['Ngày học']);
  const fStudent = findFieldByAliases(table.fields, [
    'Tên HS',
    'Học viên',
    'Tên học viên',
  ]);
  const fClass = findFieldByAliases(table.fields, ['Lớp', 'Tên lớp']);
  const fPresent = findFieldByAliases(table.fields, [
    'có mặt',
    'Có mặt',
    'Trạng thái',
    'Điểm danh',
  ]);
  const fHomework = findFieldByAliases(table.fields, ['Làm BTVN', 'BTVN']);
  const fAwareness = findFieldByAliases(table.fields, [
    'Ý thức',
    'Điểm ý thức',
  ]);
  const fComment = findFieldByAliases(table.fields, ['Nhận xét']);
  const fNote = findFieldByAliases(table.fields, ['Ghi chú']);
  const fPlan = findFieldByAliases(table.fields, ['Kế hoạch dạy']);
  const fNewKnowledge = findFieldByAliases(table.fields, [
    'Kiến thức / lý thuyết mới',
    'Kiến thức mới',
  ]);
  const fAssignHw = findFieldByAliases(table.fields, ['Giao BTVN']);
  const fNextPlan = findFieldByAliases(table.fields, [
    'KH buổi sau',
    'Kế hoạch buổi sau',
  ]);

  const studentTargetTable = fStudent?.linkTableId
    ? parsed.tableById.get(fStudent.linkTableId)
    : undefined;
  const classTargetTable = fClass?.linkTableId
    ? parsed.tableById.get(fClass.linkTableId)
    : undefined;

  const classSet = new Set<string>();
  let dateMin: string | null = null;
  let dateMax: string | null = null;
  let emptyRowsSkipped = 0;
  const allRows: LarkBaseAttendanceRow[] = [];

  for (const [recordId, rec] of table.records.entries()) {
    const ngay =
      (fDateFormat ? decodeBaseDate(rec[fDateFormat.id], fDateFormat) : null) ??
      (fDateText ? decodeBaseDate(rec[fDateText.id], fDateText) : null);

    let hocVienRecId: string | null = null;
    let hocVienTen: string | null = null;
    let hocVienMa: string | null = null;
    if (fStudent) {
      const ids = decodeBaseLinkIds(rec[fStudent.id]);
      if (ids.length > 0) {
        hocVienRecId = ids[0] ?? null;
        if (hocVienRecId && studentTargetTable) {
          hocVienTen = readLinkedPrimaryText(studentTargetTable, hocVienRecId, [
            'Học viên',
            'Họ và tên',
            'Tên học viên',
          ]);
          hocVienMa = readLinkedPrimaryText(studentTargetTable, hocVienRecId, [
            'ID Học viên',
            'Mã học viên',
          ]);
        }
      } else {
        const plain = decodeBaseCellText(rec[fStudent.id], fStudent);
        if (plain) hocVienTen = plain;
      }
    }

    let lopRecId: string | null = null;
    let lopTen: string | null = null;
    if (fClass) {
      const ids = decodeBaseLinkIds(rec[fClass.id]);
      if (ids.length > 0) {
        lopRecId = ids[0] ?? null;
        if (lopRecId && classTargetTable) {
          lopTen = readLinkedPrimaryText(classTargetTable, lopRecId, [
            'Tên lớp',
            'Lớp',
          ]);
        }
      } else {
        const plain = decodeBaseCellText(rec[fClass.id], fClass);
        if (plain) lopTen = plain;
      }
    }

    const coMatRaw = fPresent
      ? decodeBaseScalar(rec[fPresent.id], fPresent)
      : null;

    // Skip completely empty placeholder rows (no student, no class, no attendance value).
    if (
      !hocVienRecId &&
      !hocVienTen &&
      !lopRecId &&
      !lopTen &&
      coMatRaw === null
    ) {
      emptyRowsSkipped += 1;
      continue;
    }

    if (lopTen) classSet.add(lopTen);
    if (ngay) {
      if (!dateMin || ngay < dateMin) dateMin = ngay;
      if (!dateMax || ngay > dateMax) dateMax = ngay;
    }

    const lamBtvnRaw = fHomework
      ? decodeBaseScalar(rec[fHomework.id], fHomework)
      : null;
    const rawYThuc = fAwareness
      ? decodeBaseScalar(rec[fAwareness.id], fAwareness)
      : null;
    const yThucRaw =
      typeof rawYThuc === 'string' || typeof rawYThuc === 'number'
        ? rawYThuc
        : null;
    const readText = (f?: LarkBaseFieldDef): string | null => {
      if (!f) return null;
      const value = decodeBaseCellText(rec[f.id], f);
      return value === '' ? null : value;
    };

    allRows.push({
      recordId,
      ngay,
      lopRecId,
      lopTen,
      hocVienRecId,
      hocVienMa,
      hocVienTen,
      coMatRaw,
      lamBtvnRaw,
      yThucRaw,
      nhanXet: readText(fComment),
      ghiChu: readText(fNote),
      keHoachDay: readText(fPlan),
      kienThucMoi: readText(fNewKnowledge),
      giaoBtvn: readText(fAssignHw),
      keHoachBuoiSau: readText(fNextPlan),
    });
  }

  const tuNgay = filters?.tuNgay?.trim() || '';
  const denNgay = filters?.denNgay?.trim() || '';
  const lopFilter = filters?.lopTen ? normName(filters.lopTen) : '';

  const filtered = allRows.filter((row) => {
    if (tuNgay && (!row.ngay || row.ngay < tuNgay)) return false;
    if (denNgay && (!row.ngay || row.ngay > denNgay)) return false;
    if (lopFilter && normName(row.lopTen ?? '') !== lopFilter) return false;
    return true;
  });

  // Sort newest date first, then class name, then student name.
  filtered.sort((a, b) => {
    const dCmp = (b.ngay ?? '').localeCompare(a.ngay ?? '');
    if (dCmp !== 0) return dCmp;
    const cCmp = (a.lopTen ?? '').localeCompare(b.lopTen ?? '', 'vi');
    if (cCmp !== 0) return cCmp;
    return (a.hocVienTen ?? '').localeCompare(b.hocVienTen ?? '', 'vi');
  });

  return {
    tableId: table.id,
    tableName: table.name,
    totalInTable: table.records.size,
    emptyRowsSkipped,
    classes: [...classSet].sort((a, b) => a.localeCompare(b, 'vi')),
    dateMin,
    dateMax,
    rows: filtered,
  };
}
