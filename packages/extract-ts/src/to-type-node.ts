import type { OpaqueReason, TypeNode } from '@screen-builder/catalog';
import ts from 'typescript';

/** Object types with more fields than this become opaque. */
export const MAX_OBJECT_FIELDS = 12;
/** Object types nested deeper than this become opaque. */
export const MAX_OBJECT_DEPTH = 2;
/** Longest TypeScript text kept on an opaque node. */
const MAX_TS_TEXT = 200;

const F = ts.TypeFlags;
const LIBRARY_TYPES = /node_modules\/(@types\/react|typescript)\//;

interface WalkContext {
  readonly checker: ts.TypeChecker;
  /** Object levels already expanded. */
  readonly depth: number;
  /** Types being walked right now, to stop at recursive types. */
  readonly stack: ReadonlySet<ts.Type>;
}

interface TypeRule {
  readonly name: string;
  readonly test: (type: ts.Type, ctx: WalkContext) => boolean;
  readonly convert: (type: ts.Type, ctx: WalkContext) => TypeNode;
}

/** Converts a TypeScript type to an IR type. Anything that can't be described becomes `opaque`. */
export function toTypeNode(type: ts.Type, checker: ts.TypeChecker): TypeNode {
  return walk(type, { checker, depth: 0, stack: new Set() });
}

function walk(type: ts.Type, ctx: WalkContext): TypeNode {
  if (ctx.stack.has(type)) {
    return opaque(type, ctx, 'too-large');
  }
  const rule = RULES.find((candidate) => candidate.test(type, ctx));
  if (!rule) {
    return opaque(type, ctx, 'unknown');
  }
  return rule.convert(type, { ...ctx, stack: new Set(ctx.stack).add(type) });
}

/** Ordered: the first matching rule wins. */
const RULES: readonly TypeRule[] = [
  { name: 'react-node', test: isReactNode, convert: () => ({ kind: 'node' }) },
  { name: 'boolean', test: (t) => has(t, F.Boolean), convert: () => ({ kind: 'boolean' }) },
  {
    name: 'union',
    test: (t) => t.isUnion(),
    convert: (t, ctx) => convertUnion(t as ts.UnionType, ctx),
  },
  {
    name: 'any',
    test: (t) => has(t, F.Any | F.Unknown),
    convert: (t, ctx) => opaque(t, ctx, 'unknown'),
  },
  {
    name: 'type-parameter',
    test: (t) => has(t, F.TypeParameter),
    convert: (t, ctx) => opaque(t, ctx, 'generic'),
  },
  {
    name: 'string-literal',
    test: (t) => t.isStringLiteral(),
    convert: (t) => ({ kind: 'literal', value: (t as ts.StringLiteralType).value }),
  },
  {
    name: 'number-literal',
    test: (t) => t.isNumberLiteral(),
    convert: (t) => ({ kind: 'literal', value: (t as ts.NumberLiteralType).value }),
  },
  {
    name: 'boolean-literal',
    test: (t) => has(t, F.BooleanLiteral),
    convert: (t, ctx) => ({ kind: 'literal', value: ctx.checker.typeToString(t) === 'true' }),
  },
  { name: 'string', test: isStringLike, convert: () => ({ kind: 'string' }) },
  { name: 'number', test: (t) => has(t, F.NumberLike), convert: () => ({ kind: 'number' }) },
  { name: 'null', test: (t) => has(t, F.Null), convert: () => ({ kind: 'null' }) },
  {
    name: 'callback',
    test: (t) => t.getCallSignatures().length > 0,
    convert: (t, ctx) => opaque(t, ctx, 'callback'),
  },
  {
    name: 'tuple',
    test: (t, ctx) => ctx.checker.isTupleType(t),
    convert: (t, ctx) => opaque(t, ctx, 'unknown'),
  },
  {
    name: 'array',
    test: (t, ctx) => ctx.checker.isArrayType(t),
    convert: (t, ctx) => {
      const [items] = ctx.checker.getTypeArguments(t as ts.TypeReference);
      return { kind: 'array', items: items ? walk(items, ctx) : opaque(t, ctx, 'unknown') };
    },
  },
  {
    name: 'object',
    test: (t) => has(t, F.Object) || t.isIntersection(),
    convert: convertObject,
  },
];

function has(type: ts.Type, flags: ts.TypeFlags): boolean {
  return (type.flags & flags) !== 0;
}

function isReactNode(type: ts.Type): boolean {
  if (type.aliasSymbol?.name === 'ReactNode') {
    return true;
  }
  const name = type.getSymbol()?.name;
  if (name === 'ReactElement' || name === 'ReactPortal') {
    return true;
  }
  return (
    type.isUnion() &&
    type.types.some((member) =>
      ['ReactElement', 'ReactPortal'].includes(member.getSymbol()?.name ?? ''),
    )
  );
}

/** `string`, a template literal (`compact-${Size}`), or `string & {}` (any string, with suggestions). */
function isStringLike(type: ts.Type, ctx: WalkContext): boolean {
  return has(type, F.String | F.TemplateLiteral) || isOpenString(type, ctx.checker);
}

function isOpenString(type: ts.Type, checker: ts.TypeChecker): boolean {
  if (!type.isIntersection()) {
    return false;
  }
  const hasString = type.types.some((member) => has(member, F.String));
  const hasEmptyObject = type.types.some(
    (member) =>
      has(member, F.Object) &&
      checker.getPropertiesOfType(member).length === 0 &&
      member.getCallSignatures().length === 0 &&
      checker.getIndexInfosOfType(member).length === 0,
  );
  return hasString && hasEmptyObject;
}

function convertUnion(type: ts.UnionType, ctx: WalkContext): TypeNode {
  const members = type.types.filter((member) => !has(member, F.Undefined | F.Void | F.Never));
  const values: (string | number)[] = [];
  let open = false;
  let hasNumber = false;
  let hasNull = false;
  const booleans = new Set<boolean>();
  const others: TypeNode[] = [];

  for (const member of members) {
    if (member.isStringLiteral() || member.isNumberLiteral()) {
      values.push(member.value);
    } else if (isStringLike(member, ctx)) {
      open = true;
    } else if (has(member, F.Number)) {
      hasNumber = true;
    } else if (has(member, F.BooleanLiteral)) {
      booleans.add(ctx.checker.typeToString(member) === 'true');
    } else if (has(member, F.Null)) {
      hasNull = true;
    } else {
      others.push(walk(member, ctx));
    }
  }

  const parts: TypeNode[] = [];
  const enumValues = hasNumber ? values.filter((value) => typeof value === 'string') : values;
  if (enumValues.length > 0) {
    parts.push(
      enumValues.length === 1 && !open
        ? { kind: 'literal', value: enumValues[0] as string | number }
        : { kind: 'enum', values: enumValues, open },
    );
  } else if (open) {
    parts.push({ kind: 'string' });
  }
  if (hasNumber) {
    parts.push({ kind: 'number' });
  }
  if (booleans.size === 2) {
    parts.push({ kind: 'boolean' });
  } else if (booleans.size === 1) {
    parts.push({ kind: 'literal', value: [...booleans][0] as boolean });
  }
  parts.push(...others);
  if (hasNull) {
    parts.push({ kind: 'null' });
  }

  const unique = dedupe(parts);
  if (unique.length === 0) {
    return opaque(type, ctx, 'unknown');
  }
  return unique.length === 1 ? (unique[0] as TypeNode) : { kind: 'union', members: unique };
}

function dedupe(nodes: readonly TypeNode[]): TypeNode[] {
  const seen = new Set<string>();
  return nodes.filter((node) => {
    const key = JSON.stringify(node);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function convertObject(type: ts.Type, ctx: WalkContext): TypeNode {
  const { checker } = ctx;
  const fields = checker.getPropertiesOfType(type);
  const indexInfos = checker.getIndexInfosOfType(type);

  if (fields.length === 0 && indexInfos[0]) {
    return { kind: 'record', values: walk(indexInfos[0].type, ctx) };
  }
  const fromLibrary = fields.some((field) =>
    field.declarations?.some((declaration) =>
      LIBRARY_TYPES.test(declaration.getSourceFile().fileName),
    ),
  );
  if (fields.length > MAX_OBJECT_FIELDS || ctx.depth >= MAX_OBJECT_DEPTH || fromLibrary) {
    return opaque(type, ctx, 'too-large');
  }

  const props: Record<string, { type: TypeNode; required: boolean }> = {};
  for (const field of fields) {
    props[field.name] = {
      type: walk(checker.getTypeOfSymbol(field), { ...ctx, depth: ctx.depth + 1 }),
      required: (field.flags & ts.SymbolFlags.Optional) === 0,
    };
  }
  return { kind: 'object', props, closed: true };
}

/**
 * The text of each opaque type. Many props share a few very large types (every StyleX prop in a library),
 * and TypeScript writes one out in full, often megabytes, before it is cut: without this a library of 190
 * components took a minute to read.
 */
const TYPE_TEXTS = new WeakMap<ts.Type, string>();

function typeText(type: ts.Type, checker: ts.TypeChecker): string {
  const known = TYPE_TEXTS.get(type);
  if (known !== undefined) return known;
  const full = checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
  const text = full.length > MAX_TS_TEXT ? `${full.slice(0, MAX_TS_TEXT)}…` : full;
  TYPE_TEXTS.set(type, text);
  return text;
}

function opaque(type: ts.Type, ctx: WalkContext, reason: OpaqueReason): TypeNode {
  return { kind: 'opaque', reason, tsType: typeText(type, ctx.checker) };
}
