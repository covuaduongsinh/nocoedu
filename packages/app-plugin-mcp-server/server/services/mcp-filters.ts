import type {
  FilterAst,
  FilterConditionNode,
  FilterGroupNode,
  FilterNode,
  FilterOperator,
  SelectAst,
  SortAst,
  SortFieldNode,
} from '@nocobase/repository-input';
import { z } from 'zod';

const SUPPORTED_OPERATORS = [
  'eq',
  'ne',
  'gt',
  'gte',
  'lt',
  'lte',
  'includes',
  'notIncludes',
  'startsWith',
  'endsWith',
  'empty',
  'notEmpty',
  'isTrue',
  'isFalse',
  'dateOn',
  'dateNotOn',
  'dateBefore',
  'dateAfter',
  'dateNotBefore',
  'dateNotAfter',
  'dateBetween',
] as const;

const OPERATOR_MAP: Record<
  (typeof SUPPORTED_OPERATORS)[number],
  FilterOperator
> = {
  eq: '$eq',
  ne: '$ne',
  gt: '$gt',
  gte: '$gte',
  lt: '$lt',
  lte: '$lte',
  includes: '$includes',
  notIncludes: '$notIncludes',
  startsWith: '$startsWith',
  endsWith: '$endsWith',
  empty: '$empty',
  notEmpty: '$notEmpty',
  isTrue: '$isTruly',
  isFalse: '$isFalsy',
  dateOn: '$dateOn',
  dateNotOn: '$dateNotOn',
  dateBefore: '$dateBefore',
  dateAfter: '$dateAfter',
  dateNotBefore: '$dateNotBefore',
  dateNotAfter: '$dateNotAfter',
  dateBetween: '$dateBetween',
};

const ScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

type FilterScalar = string | number | boolean | null;

export interface McpFilterCondition {
  readonly field: string;
  readonly operator: (typeof SUPPORTED_OPERATORS)[number];
  readonly value?: FilterScalar | readonly FilterScalar[];
  readonly insensitive?: boolean;
}

export const FilterConditionSchema: z.ZodType<McpFilterCondition> = z.object({
  field: z.string().min(1).max(120),
  operator: z.enum(SUPPORTED_OPERATORS).default('eq'),
  value: z.union([ScalarSchema, z.array(ScalarSchema).max(20)]).optional(),
  insensitive: z.boolean().optional(),
});

export interface McpFilterGroup {
  readonly logic: 'and' | 'or';
  readonly items: readonly (McpFilterCondition | McpFilterGroup)[];
}

export const FilterGroupSchema: z.ZodType<McpFilterGroup> = z.lazy(() =>
  z.object({
    logic: z.enum(['and', 'or']),
    items: z
      .array(z.union([FilterConditionSchema, FilterGroupSchema]))
      .min(1)
      .max(25),
  }),
);

export type McpFilterInput =
  McpFilterGroup | McpFilterCondition | Readonly<Record<string, FilterScalar>>;

export const McpFilterInputSchema: z.ZodType<McpFilterInput> = z.union([
  FilterGroupSchema,
  FilterConditionSchema,
  z.record(z.string().min(1), ScalarSchema),
]);

export type McpSortInput = readonly (
  | string
  | {
      readonly field: string;
      readonly direction: 'asc' | 'desc';
      readonly nulls?: 'first' | 'last';
    }
)[];

export const McpSortInputSchema: z.ZodType<McpSortInput> = z
  .array(
    z.union([
      z.string().min(1).max(120),
      z.object({
        field: z.string().min(1).max(120),
        direction: z.enum(['asc', 'desc']).default('asc'),
        nulls: z.enum(['first', 'last']).optional(),
      }),
    ]),
  )
  .max(8);

export interface McpIncludeInput {
  readonly relation: string;
  readonly fields?: readonly string[];
  readonly limit?: number;
}

export const McpIncludeSchema: z.ZodType<McpIncludeInput> = z.object({
  relation: z.string().min(1).max(120),
  fields: z.array(z.string().min(1).max(120)).max(50).optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

function toConditionNode(cond: McpFilterCondition): FilterConditionNode {
  const operator = OPERATOR_MAP[cond.operator];
  const path = cond.field.split('.').filter(Boolean);
  return {
    kind: 'condition',
    path,
    operator,
    ...(cond.value !== undefined ? { value: cond.value } : {}),
    ...(cond.insensitive ? { mode: 'insensitive' as const } : {}),
  };
}

function isFilterGroup(
  node: McpFilterCondition | McpFilterGroup,
): node is McpFilterGroup {
  return 'logic' in node && Array.isArray(node.items);
}

function toGroupOrCondition(
  node: McpFilterCondition | McpFilterGroup,
): FilterNode {
  if (isFilterGroup(node)) {
    const group: FilterGroupNode = {
      kind: 'group',
      logic: node.logic,
      items: node.items.map(toGroupOrCondition),
    };
    return group;
  }
  return toConditionNode(node);
}

export function toFilterAst(
  input: McpFilterInput | undefined,
): FilterAst | undefined {
  if (!input) return undefined;

  let root: FilterGroupNode;
  if (
    'logic' in input &&
    (input.logic === 'and' || input.logic === 'or') &&
    'items' in input &&
    Array.isArray(input.items)
  ) {
    root = {
      kind: 'group',
      logic: input.logic,
      items: input.items.map(toGroupOrCondition),
    };
  } else if (
    'field' in input &&
    typeof input.field === 'string' &&
    'operator' in input
  ) {
    root = {
      kind: 'group',
      logic: 'and',
      items: [toConditionNode(input as McpFilterCondition)],
    };
  } else {
    const entries = Object.entries(input);
    if (entries.length === 0) return undefined;
    root = {
      kind: 'group',
      logic: 'and',
      items: entries.map(([field, value]) =>
        toConditionNode({
          field,
          operator: value === null ? 'empty' : 'eq',
          ...(value === null ? {} : { value: value as FilterScalar }),
        }),
      ),
    };
  }

  return {
    kind: 'filter',
    version: 1,
    root,
  };
}

export function toSortAst(
  input: McpSortInput | undefined,
): SortAst | undefined {
  if (!input || input.length === 0) return undefined;
  const items: SortFieldNode[] = input.map((entry) => {
    if (typeof entry === 'string') {
      const desc = entry.startsWith('-');
      const field = desc || entry.startsWith('+') ? entry.slice(1) : entry;
      return {
        kind: 'field',
        path: field.split('.').filter(Boolean),
        direction: desc ? 'desc' : 'asc',
      };
    }
    return {
      kind: 'field',
      path: entry.field.split('.').filter(Boolean),
      direction: entry.direction,
      ...(entry.nulls ? { nulls: entry.nulls } : {}),
    };
  });

  return {
    kind: 'sort',
    version: 1,
    items,
  };
}

export function toSelectAst(
  fields?: readonly string[],
  includes?: readonly z.infer<typeof McpIncludeSchema>[],
): SelectAst | undefined {
  const hasFields = Boolean(fields && fields.length > 0);
  const hasIncludes = Boolean(includes && includes.length > 0);
  if (!hasFields && !hasIncludes) return undefined;

  return {
    kind: 'select',
    version: 1,
    root: {
      kind: 'selection',
      ...(hasFields ? { fields: [...fields!] } : {}),
      ...(hasIncludes
        ? {
            includes: includes!.map((inc) => ({
              kind: 'include' as const,
              relation: inc.relation,
              select: {
                kind: 'selection' as const,
                ...(inc.fields && inc.fields.length > 0
                  ? { fields: [...inc.fields] }
                  : {}),
              },
              ...(inc.limit !== undefined ? { limit: inc.limit } : {}),
            })),
          }
        : {}),
    },
  };
}

export function serializeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value instanceof Uint8Array) {
    return `[binary ${value.byteLength} bytes]`;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return value;
}

export function parseRecordId(id: string | number): string | number {
  if (typeof id === 'number') return id;
  const trimmed = id.trim();
  if (/^\d+$/.test(trimmed)) {
    const asNumber = Number(trimmed);
    if (Number.isSafeInteger(asNumber)) return asNumber;
  }
  return trimmed;
}
