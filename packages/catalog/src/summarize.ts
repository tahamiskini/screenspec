import type { ComponentDef, TypeNode } from './ir.ts';
import { matchType, type TypeHandlers } from './match-type.ts';

/** Longest type text in a summary line. */
const MAX_TYPE_TEXT = 160;

/**
 * One line per prop: `"?enum(filled|light, open) ← StylesApiProps"`. Committed as `raw.json`, so a design
 * system upgrade shows what changed upstream as a small, readable diff.
 */
export function summarize(
  components: readonly ComponentDef[],
): Record<string, Record<string, string>> {
  return Object.fromEntries(
    components.map((component) => [
      component.name,
      Object.fromEntries(
        Object.entries(component.props).map(([name, prop]) => [
          name,
          `${prop.required ? '' : '?'}${typeText(prop.type)} ← ${prop.origin.declaredIn}`,
        ]),
      ),
    ]),
  );
}

export function typeText(type: TypeNode): string {
  const text = matchType(type, TYPE_TEXT);
  return text.length > MAX_TYPE_TEXT ? `${text.slice(0, MAX_TYPE_TEXT)}…` : text;
}

const TYPE_TEXT: TypeHandlers<string> = {
  string: () => 'string',
  number: () => 'number',
  boolean: () => 'boolean',
  null: () => 'null',
  literal: (node) => JSON.stringify(node.value),
  enum: (node) => `enum(${node.values.join('|')}${node.open ? ', open' : ''})`,
  array: (node) => `${typeText(node.items)}[]`,
  object: (node) =>
    `{ ${Object.entries(node.props)
      .map(([key, field]) => `${key}${field.required ? '' : '?'}: ${typeText(field.type)}`)
      .join('; ')} }`,
  record: (node) => `record(${typeText(node.values)})`,
  union: (node) => node.members.map(typeText).join(' | '),
  node: () => 'node',
  ref: (node) => `ref(${node.name})`,
  opaque: (node) => `opaque(${node.reason})`,
};
