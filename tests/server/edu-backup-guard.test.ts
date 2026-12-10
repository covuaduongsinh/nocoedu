import { expect } from 'vitest';

import {
  BACKUP_EXCLUDED_TABLES,
  BACKUP_TABLES,
} from '../../server/routes/edu-crm-backup.js';
import { PARENT_REFERENCES } from '../../server/edu/gop-trung.js';
import { CONTACT_DEPENDENTS } from '../../server/routes/edu-lien-he.js';
import { test } from '../helpers/edu.js';

interface Knexish {
  raw: (sql: string, bindings?: unknown[]) => Promise<unknown>;
}

/** The rows of a raw query, whichever driver answered (SQLite: an array; PostgreSQL: `{ rows }`). */
const rowsOf = (result: unknown): Record<string, unknown>[] => {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
};

/**
 * The real tables and foreign keys of the migrated database: every `edu*` table, and every `child -> parent` foreign
 * key between them. Read from the database catalog (SQLite `pragma_foreign_key_list`, PostgreSQL `pg_constraint`),
 * not from the collection definitions, so it sees what the restore will meet.
 */
async function catalog(connection: {
  dialect: string;
  client<T = unknown>(): Promise<T>;
  collections: {
    getPhysical(name: string): Promise<{ schema?: string } | undefined>;
  };
}) {
  const client = await connection.client<Knexish>();
  const result = await readCatalog(connection, client);
  return {
    tables: result.tables.map(logicalName),
    keys: result.keys.map((key) => ({
      child: logicalName(key.child),
      parent: logicalName(key.parent),
    })),
  };
}

/** `edu_hoc_vien` (the physical table) is the collection `eduHocVien`. */
const logicalName = (physical: string): string =>
  physical.replace(/_([a-z0-9])/gu, (_, letter: string) =>
    letter.toUpperCase(),
  );

async function readCatalog(
  connection: {
    dialect: string;
    collections: {
      getPhysical(name: string): Promise<{ schema?: string } | undefined>;
    };
  },
  client: Knexish,
) {
  if (connection.dialect === 'postgres') {
    const schema =
      (await connection.collections.getPhysical('eduCoSo'))?.schema ?? 'public';
    const tables = rowsOf(
      await client.raw(
        `select tablename as name from pg_tables where schemaname = ? and tablename like 'edu%'`,
        [schema],
      ),
    ).map((row) => String(row.name));
    const keys = rowsOf(
      await client.raw(
        `select child.relname as child, parent.relname as parent
           from pg_constraint c
           join pg_class child on child.oid = c.conrelid
           join pg_class parent on parent.oid = c.confrelid
           join pg_namespace ns on ns.oid = child.relnamespace
          where c.contype = 'f' and ns.nspname = ? and child.relname like 'edu%'`,
        [schema],
      ),
    ).map((row) => ({ child: String(row.child), parent: String(row.parent) }));
    return { tables, keys };
  }
  const tables = rowsOf(
    await client.raw(
      `select name from sqlite_master where type = 'table' and name like 'edu%'`,
    ),
  ).map((row) => String(row.name));
  const keys: { child: string; parent: string }[] = [];
  for (const child of tables) {
    for (const row of rowsOf(
      await client.raw(
        `select "table" as parent from pragma_foreign_key_list(?)`,
        [child],
      ),
    ))
      keys.push({ child, parent: String(row.parent) });
  }
  return { tables, keys };
}

test('every edu table is in the backup, in an order a restore can write, or is excluded with a reason', async ({
  connection,
}) => {
  const { tables, keys } = await catalog(connection);
  expect(tables.length).toBeGreaterThan(20);

  const excluded = Object.keys(BACKUP_EXCLUDED_TABLES);
  const listed = new Set<string>(BACKUP_TABLES);
  for (const table of excluded)
    expect(listed.has(table), `${table} is both listed and excluded`).toBe(
      false,
    );

  const missing = tables.filter(
    (table) => !listed.has(table) && !excluded.includes(table),
  );
  expect(
    missing,
    `tables in neither BACKUP_TABLES nor BACKUP_EXCLUDED_TABLES (add them in the change that creates them): ${missing.join(', ')}`,
  ).toEqual([]);

  const gone = [...listed, ...excluded].filter(
    (table) => !tables.includes(table),
  );
  expect(gone, `listed tables that do not exist: ${gone.join(', ')}`).toEqual(
    [],
  );
  expect(new Set(BACKUP_TABLES).size).toBe(BACKUP_TABLES.length);

  // Foreign keys: a parent is written before its children, and no table points at itself (a restore inserts a table in
  // one go, in id order, and cannot defer a key).
  const position = new Map(BACKUP_TABLES.map((table, index) => [table, index]));
  for (const { child, parent } of keys) {
    expect(child, `${child} points at itself`).not.toBe(parent);
    const childAt = position.get(child as never);
    const parentAt = position.get(parent as never);
    if (childAt === undefined || parentAt === undefined) continue;
    expect(
      parentAt,
      `${parent} must come before ${child} in BACKUP_TABLES`,
    ).toBeLessThan(childAt);
  }
});

/** `edu*` tables that have a `phuHuynhId` column (a key or a plain integer), as logical names. */
async function parentColumns(connection: {
  dialect: string;
  client<T = unknown>(): Promise<T>;
  collections: {
    getPhysical(name: string): Promise<{ schema?: string } | undefined>;
  };
}): Promise<string[]> {
  const client = await connection.client<Knexish>();
  if (connection.dialect === 'postgres') {
    const schema =
      (await connection.collections.getPhysical('eduCoSo'))?.schema ?? 'public';
    return rowsOf(
      await client.raw(
        `select table_name as name from information_schema.columns
          where table_schema = ? and table_name like 'edu%' and column_name = 'phu_huynh_id'`,
        [schema],
      ),
    ).map((row) => logicalName(String(row.name)));
  }
  const { tables } = await readCatalog(connection, client);
  const out: string[] = [];
  for (const table of tables)
    if (
      rowsOf(
        await client.raw(`select name from pragma_table_info(?)`, [table]),
      ).some((row) => row.name === 'phu_huynh_id')
    )
      out.push(logicalName(table));
  return out;
}

test('every table that names a parent is in the catalogue of the parent merge', async ({
  connection,
}) => {
  const { keys } = await catalog(connection);
  const catalogued = new Set<string>(
    PARENT_REFERENCES.map((reference) => reference.table),
  );
  const pointing = [
    ...new Set(
      keys
        .filter((key) => key.parent === 'eduPhuHuynh')
        .map((key) => key.child),
    ),
    ...(await parentColumns(connection)),
  ];
  // The real keys exist (the scan reads something), and the plain columns too (`eduLienHe` has no key).
  expect(pointing).toContain('eduHocVienPhuHuynh');
  expect(pointing).toContain('eduLienHe');
  for (const table of new Set(pointing))
    expect(
      catalogued.has(table),
      `${table} names a parent: add it to PARENT_REFERENCES (server/edu/gop-trung.ts) with what a merge does to it`,
    ).toBe(true);
});

test('every table with a foreign key to a contact is cleared by the old-contact purge', async ({
  connection,
}) => {
  const { keys } = await catalog(connection);
  const dependents = [
    ...new Set(
      keys.filter((key) => key.parent === 'eduLienHe').map((key) => key.child),
    ),
  ];
  for (const table of dependents)
    expect(
      CONTACT_DEPENDENTS,
      `${table} points at eduLienHe: /lienHe/donQuaHan must clear it first`,
    ).toContain(table);
});
