import { type Catalog, matchType, type TypeHandlers, type TypeNode } from '@screen-builder/catalog';
import type { PropValue } from './types.ts';

/** Whether a prop value fits its type. Opaque types accept anything (they can't be checked). */
export function acceptsValue(value: PropValue, type: TypeNode, catalog: Catalog): boolean {
  return matchType(type, handlers(value, catalog));
}

/** The fixed values a type allows, if it is (or contains) a closed list. Used for error messages. */
export function allowedValues(type: TypeNode): (string | number | boolean)[] | undefined {
  if (type.kind === 'enum' && !type.open) {
    return [...type.values];
  }
  if (type.kind === 'literal') {
    return [type.value];
  }
  if (type.kind === 'union') {
    const values = type.members.flatMap((member) => allowedValues(member) ?? []);
    return values.length > 0 ? values : undefined;
  }
  return undefined;
}

function handlers(value: PropValue, catalog: Catalog): TypeHandlers<boolean> {
  return {
    string: () => typeof value === 'string',
    number: () => typeof value === 'number' && Number.isFinite(value),
    boolean: () => typeof value === 'boolean',
    null: () => value === null,
    literal: (node) => value === node.value,
    enum: (node) =>
      node.values.includes(value as string | number) || (node.open && typeof value === 'string'),
    array: (node) =>
      Array.isArray(value) && value.every((item) => acceptsValue(item, node.items, catalog)),
    object: (node) => {
      if (!isObject(value)) {
        return false;
      }
      const fieldsOk = Object.entries(node.props).every(([key, field]) => {
        const fieldValue = value[key];
        return fieldValue === undefined
          ? !field.required
          : acceptsValue(fieldValue, field.type, catalog);
      });
      const extraKeys = Object.keys(value).some((key) => !(key in node.props));
      return fieldsOk && !(node.closed && extraKeys);
    },
    record: (node) =>
      isObject(value) &&
      Object.values(value).every((item) => acceptsValue(item, node.values, catalog)),
    union: (node) => node.members.some((member) => acceptsValue(value, member, catalog)),
    node: () => false,
    ref: (node) => {
      const target = catalog.types[node.name];
      return target ? acceptsValue(value, target, catalog) : true;
    },
    opaque: () => true,
  };
}

function isObject(value: PropValue): value is { readonly [key: string]: PropValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
