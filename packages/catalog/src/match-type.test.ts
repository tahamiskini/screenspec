import { describe, expect, it } from 'vitest';
import type { TypeNode } from './ir.ts';
import { matchType, type TypeHandlers } from './match-type.ts';

const describeType: TypeHandlers<string> = {
  string: () => 'string',
  number: () => 'number',
  boolean: () => 'boolean',
  null: () => 'null',
  literal: (node) => JSON.stringify(node.value),
  enum: (node) => `${node.values.join(' | ')}${node.open ? ' | …' : ''}`,
  array: (node) => `${matchType(node.items, describeType)}[]`,
  object: (node) => `{ ${Object.keys(node.props).join(', ')} }`,
  record: (node) => `Record<string, ${matchType(node.values, describeType)}>`,
  union: (node) => node.members.map((member) => matchType(member, describeType)).join(' | '),
  node: () => 'node',
  ref: (node) => `ref ${node.name}`,
  opaque: (node) => `opaque (${node.reason})`,
};

describe('matchType', () => {
  it.each<[TypeNode, string]>([
    [{ kind: 'string' }, 'string'],
    [{ kind: 'literal', value: 'sm' }, '"sm"'],
    [{ kind: 'enum', values: ['sm', 'md'], open: true }, 'sm | md | …'],
    [{ kind: 'array', items: { kind: 'number' } }, 'number[]'],
    [{ kind: 'union', members: [{ kind: 'string' }, { kind: 'null' }] }, 'string | null'],
    [{ kind: 'opaque', reason: 'callback', tsType: '() => void' }, 'opaque (callback)'],
  ])('dispatches %j to its handler', (node, expected) => {
    expect(matchType(node, describeType)).toBe(expected);
  });

  it('rejects a handler table with a missing kind at compile time', () => {
    const { opaque: _opaque, ...incomplete } = describeType;
    // @ts-expect-error `opaque` handler is missing
    const handlers: TypeHandlers<string> = incomplete;
    expect(Object.keys(handlers)).not.toContain('opaque');
  });
});
