import {
  type Catalog,
  type ComponentDef,
  matchType,
  type SlotDef,
  type TypeNode,
} from '@screen-builder/catalog';
import { withBuiltins } from './builtins.ts';
import { LAYOUTS } from './layouts.ts';

/** A JSON Schema document or subschema (draft 2020-12). */
export type JsonSchema = { readonly [key: string]: unknown } | boolean;

/**
 * A JSON Schema (draft 2020-12) for screen specs written against one catalog, for tools that don't use this
 * validator. It accepts and rejects the same specs as `validate`, except for what JSON Schema can't say:
 * containment rules (allowed parents, a parent's allowed children) and duplicate ids.
 */
export function toJsonSchema(own: Catalog): { readonly [key: string]: unknown } {
  const catalog = withBuiltins(own);
  const { name, version } = catalog.designSystem;
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `Screen spec for ${name} ${version}`,
    type: 'object',
    required: ['specVersion', 'designSystem', 'name', 'layout', 'regions'],
    properties: {
      specVersion: { const: 1 },
      designSystem: {
        type: 'object',
        required: ['name', 'version'],
        properties: { name: { const: name }, version: { const: version } },
      },
      name: { type: 'string', minLength: 1 },
      layout: { enum: Object.keys(LAYOUTS) },
      regions: { type: 'object' },
    },
    // Each layout allows only its own regions
    anyOf: Object.values(LAYOUTS).map((layout) => ({
      properties: {
        layout: { const: layout.id },
        regions: {
          type: 'object',
          properties: Object.fromEntries(layout.regions.map((region) => [region, items(ITEM)])),
          additionalProperties: false,
        },
      },
    })),
    $defs: {
      item: { anyOf: [{ type: 'string' }, { $ref: '#/$defs/node' }] },
      node: nodeSchema(Object.keys(catalog.components)),
      ...Object.fromEntries(
        Object.values(catalog.components).map((def) => [
          `component:${def.name}`,
          componentSchema(def, catalog),
        ]),
      ),
      ...Object.fromEntries(
        Object.entries(catalog.types).map(([type, node]) => [
          `type:${type}`,
          typeSchema(node, catalog),
        ]),
      ),
    },
  };
}

const ITEM = { $ref: '#/$defs/item' };

function componentRef(name: string): JsonSchema {
  return { $ref: `#/$defs/${pointerEscape(`component:${name}`)}` };
}

/**
 * Any component node. Each node is checked against its own component's schema only, picked by its
 * `component` name, so checking stays fast with deep trees and Ajv's `allErrors`.
 */
function nodeSchema(names: readonly string[]): JsonSchema {
  return {
    type: 'object',
    required: ['component'],
    properties: { component: { enum: names } },
    allOf: names.map((name) => ({
      if: { properties: { component: { const: name } } },
      // biome-ignore lint/suspicious/noThenProperty: `if`/`then` is JSON Schema, not a promise
      then: componentRef(name),
    })),
  };
}

function items(item: JsonSchema): JsonSchema {
  return { type: 'array', items: item };
}

function componentSchema(def: ComponentDef, catalog: Catalog): JsonSchema {
  const requiredProps = Object.entries(def.props)
    .filter(([, prop]) => prop.required)
    .map(([name]) => name);
  const requiredSlots = Object.entries(def.slots)
    .filter(([, slot]) => slot.required)
    .map(([name]) => name);
  return {
    ...(def.description ? { description: def.description } : {}),
    type: 'object',
    required: [
      'component',
      ...(requiredProps.length > 0 ? ['props'] : []),
      ...(requiredSlots.length > 0 ? ['slots'] : []),
    ],
    properties: {
      id: { type: 'string' },
      component: { const: def.name },
      props: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(def.props).map(([name, prop]) => [
            name,
            // Callbacks and other opaque props are set in code, never in a spec
            prop.type.kind === 'opaque'
              ? false
              : described(typeSchema(prop.type, catalog), prop.description),
          ]),
        ),
        required: requiredProps,
        additionalProperties: false,
      },
      slots: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(def.slots).map(([name, slot]) => [name, slotSchema(slot, catalog)]),
        ),
        required: requiredSlots,
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  };
}

function slotSchema(slot: SlotDef, catalog: Catalog): JsonSchema {
  const item =
    slot.accepts === 'text'
      ? { type: 'string' }
      : slot.accepts === 'any'
        ? ITEM
        : {
            anyOf: slot.accepts.components
              .filter((name) => name in catalog.components)
              .map(componentRef),
          };
  return {
    type: 'array',
    items: item,
    ...(slot.required ? { minItems: 1 } : {}),
    ...(slot.multiple ? {} : { maxItems: 1 }),
    ...(slot.description ? { description: slot.description } : {}),
  };
}

/** The schema for a prop type, matching `acceptsValue`. */
function typeSchema(type: TypeNode, catalog: Catalog): JsonSchema {
  const of = (node: TypeNode) => typeSchema(node, catalog);
  return matchType<JsonSchema>(type, {
    string: () => ({ type: 'string' }),
    number: () => ({ type: 'number' }),
    boolean: () => ({ type: 'boolean' }),
    null: () => ({ type: 'null' }),
    literal: (node) => ({ const: node.value }),
    enum: (node) =>
      node.open ? { anyOf: [{ enum: node.values }, { type: 'string' }] } : { enum: node.values },
    array: (node) => ({ type: 'array', items: of(node.items) }),
    object: (node) => {
      const required = Object.entries(node.props)
        .filter(([, field]) => field.required)
        .map(([name]) => name);
      return {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(node.props).map(([name, field]) => [name, of(field.type)]),
        ),
        ...(required.length > 0 ? { required } : {}),
        ...(node.closed ? { additionalProperties: false } : {}),
      };
    },
    record: (node) => ({ type: 'object', additionalProperties: of(node.values) }),
    union: (node) => ({ anyOf: node.members.map(of) }),
    node: () => false,
    // The validator accepts anything for a reference it can't resolve, so the schema does too
    ref: (node) =>
      node.name in catalog.types ? { $ref: `#/$defs/${pointerEscape(`type:${node.name}`)}` } : true,
    opaque: () => true,
  });
}

function described(schema: JsonSchema, description: string | undefined): JsonSchema {
  return typeof schema === 'boolean' || !description ? schema : { ...schema, description };
}

/** Escapes a name for use in a JSON Pointer. */
function pointerEscape(name: string): string {
  return name.replaceAll('~', '~0').replaceAll('/', '~1');
}
