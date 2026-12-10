import type { ComponentDef, TypeNode } from '@screen-builder/catalog';
import { beforeAll, describe, expect, it } from 'vitest';
import { extractComponent } from './extract-component.ts';
import { loadProgram } from './program.ts';

const FIXTURE = `
type ReactNode = string | number | boolean | null | undefined;
type Size = 'xs' | 'sm' | 'md';

interface BaseProps {
  /** Element id */
  id?: string;
}

interface Inner {
  label: string;
  count?: number;
}

export interface FixtureProps<Value extends string = string> extends BaseProps {
  plain: string;
  /** Visual style @default 'filled' */
  closedUnion?: 'filled' | 'light' | 'outline';
  openUnion?: Size | (string & {});
  template?: Size | \`compact-\${Size}\` | (string & {});
  numbers?: 1 | 2 | 3;
  sizeOrNumber?: Size | number;
  single?: 'only';
  flag?: boolean;
  nullable?: string | null;
  onChange?: (value: string) => void;
  icon?: ReactNode;
  list?: string[];
  nested?: Inner;
  map?: Record<string, number>;
  generic?: Value;
  wide?: { a: 1; b: 2; c: 3; d: 4; e: 5; f: 6; g: 7; h: 8; i: 9; j: 10; k: 11; l: 12; m: 13 };
  anything?: unknown;
  /**
   * Color key
   * @default theme.primaryColor
   */
  color?: string;
}
`;

let fixture: ComponentDef;

beforeAll(() => {
  const entry = {
    component: 'Fixture',
    module: './fixture',
    propsType: 'FixtureProps',
    symbol: 'Fixture',
  };
  const loaded = loadProgram({
    cwd: import.meta.dirname,
    entries: [entry],
    files: { 'fixture.ts': FIXTURE },
  });
  fixture = extractComponent(loaded, entry);
});

function typeOf(prop: string): TypeNode | undefined {
  return fixture.props[prop]?.type;
}

describe('extractComponent types', () => {
  it.each<[string, TypeNode]>([
    ['plain', { kind: 'string' }],
    ['closedUnion', { kind: 'enum', values: ['filled', 'light', 'outline'], open: false }],
    ['openUnion', { kind: 'enum', values: ['xs', 'sm', 'md'], open: true }],
    [
      'template',
      {
        kind: 'enum',
        values: ['xs', 'sm', 'md', 'compact-xs', 'compact-sm', 'compact-md'],
        open: true,
      },
    ],
    ['numbers', { kind: 'enum', values: [1, 2, 3], open: false }],
    [
      'sizeOrNumber',
      {
        kind: 'union',
        members: [{ kind: 'enum', values: ['xs', 'sm', 'md'], open: false }, { kind: 'number' }],
      },
    ],
    ['single', { kind: 'literal', value: 'only' }],
    ['flag', { kind: 'boolean' }],
    ['nullable', { kind: 'union', members: [{ kind: 'string' }, { kind: 'null' }] }],
    ['onChange', { kind: 'opaque', reason: 'callback', tsType: '(value: string) => void' }],
    ['icon', { kind: 'node' }],
    ['list', { kind: 'array', items: { kind: 'string' } }],
    [
      'nested',
      {
        kind: 'object',
        props: {
          label: { type: { kind: 'string' }, required: true },
          count: { type: { kind: 'number' }, required: false },
        },
        closed: true,
      },
    ],
    ['map', { kind: 'record', values: { kind: 'number' } }],
    ['generic', { kind: 'string' }],
    ['anything', { kind: 'opaque', reason: 'unknown', tsType: 'unknown' }],
  ])('%s', (prop, expected) => {
    expect(typeOf(prop)).toEqual(expected);
  });

  it('marks objects with too many fields as opaque', () => {
    expect(typeOf('wide')).toMatchObject({ kind: 'opaque', reason: 'too-large' });
  });
});

describe('extractComponent metadata', () => {
  it('reads required and optional props', () => {
    expect(fixture.props.plain?.required).toBe(true);
    expect(fixture.props.flag?.required).toBe(false);
  });

  it('records where each prop is declared', () => {
    expect(fixture.props.plain?.origin).toEqual({ declaredIn: 'FixtureProps', inherited: false });
    expect(fixture.props.id?.origin).toEqual({ declaredIn: 'BaseProps', inherited: true });
  });

  it('reads descriptions and literal defaults from inline @default', () => {
    expect(fixture.props.closedUnion).toMatchObject({
      description: 'Visual style',
      default: { value: 'filled' },
    });
  });

  it('keeps non-literal defaults as expressions', () => {
    expect(fixture.props.color).toMatchObject({
      description: 'Color key',
      default: { expression: 'theme.primaryColor' },
    });
  });

  it('sorts props by name and starts with no slots or examples', () => {
    expect(Object.keys(fixture.props)).toEqual(
      Object.keys(fixture.props).sort((a, b) => a.localeCompare(b)),
    );
    expect(fixture.slots).toEqual({});
    expect(fixture.examples).toEqual([]);
  });
});

describe('loadProgram', () => {
  it('throws a readable error for a props type that does not exist', () => {
    const entry = {
      component: 'Missing',
      module: './fixture',
      propsType: 'MissingProps',
      symbol: 'Missing',
    };
    expect(() =>
      loadProgram({ cwd: import.meta.dirname, entries: [entry], files: { 'fixture.ts': FIXTURE } }),
    ).toThrow(/MissingProps/);
  });
});
