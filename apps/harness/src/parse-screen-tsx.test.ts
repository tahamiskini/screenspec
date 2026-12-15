import { describe, expect, it } from 'vitest';
import { type ParsedNode, parseScreenTsx } from './index.ts';
import { mantine, shadcn } from './testing/design-systems.ts';

/** The first node of a region, or a failure. */
function first(source: string, design = mantine, region = ''): ParsedNode {
  const item = parseScreenTsx(source, design).screen.regions[region]?.[0];
  if (typeof item !== 'object' || !('component' in item)) throw new Error('No node parsed');
  return item;
}

const screen = (imports: string, body: string) =>
  `${imports}\nexport function Screen() { return (${body}); }`;

describe('parseScreenTsx stacks', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['Stack with defaults', '<Stack>x</Stack>', {}],
    [
      'Group, which centres and wraps by default',
      '<Group />',
      { direction: 'row', align: 'center', wrap: true },
    ],
    [
      'Group with pixel gap and justify',
      '<Group gap={8} align="stretch" justify="space-between" wrap="nowrap" grow />',
      { direction: 'row', gap: 'sm', justify: 'between', grow: true },
    ],
    ['Stack with Mantine size md', '<Stack gap="md" align="flex-end" />', { align: 'end' }],
    ['Stack with a gap off the scale', '<Stack gap="xl" />', { gap: 'xl' }],
  ])('%s', (_name, body, props) => {
    const node = first(screen("import { Group, Stack } from '@mantine/core';", body));
    expect(node.component).toBe('@stack');
    expect(node.props).toEqual(props);
  });

  it('keeps a gap Mantine does not share with the stack scale as px, not as unknown', () => {
    const node = first(screen("import { Stack } from '@mantine/core';", '<Stack gap="lg" />'));
    expect(node.unknownProps).toEqual([]);
    expect(node.gapPx).toBe(20);
  });

  it('reads flex divs from Tailwind classes', () => {
    const node = first(
      screen(
        '',
        '<div className="flex flex-row gap-2 items-center justify-between flex-wrap *:flex-1" />',
      ),
      shadcn,
    );
    expect(node.props).toEqual({
      direction: 'row',
      gap: 'sm',
      align: 'center',
      justify: 'between',
      wrap: true,
      grow: true,
    });
  });

  it('reads flex divs from inline styles', () => {
    const node = first(
      screen(
        '',
        "<div style={{ display: 'flex', flexDirection: 'column', gap: 24, alignItems: 'flex-start' }} />",
      ),
    );
    expect(node.props).toEqual({ gap: 'lg', align: 'start' });
  });

  it('reads per-child flex wrappers as grow and lifts the wrappers', () => {
    const node = first(
      screen(
        "import { Button, Stack } from '@mantine/core';",
        "<Stack gap={8}><div style={{ flex: '1 1 0', minHeight: 0 }}><Button>A</Button></div><div style={{ flex: '1 1 0', minHeight: 0 }}><Button>B</Button></div></Stack>",
      ),
    );
    expect(node.props).toEqual({ gap: 'sm', grow: true });
    expect(node.slots.children).toHaveLength(2);
  });

  it('reads grow wrappers made by a .map loop', () => {
    const node = first(
      screen(
        "import { Card } from '@mantine/core';\nconst cards = ['A', 'B'];",
        "<div style={{ display: 'flex', flexDirection: 'row', gap: 16 }}>{cards.map((c) => (<div key={c} style={{ flex: '1 1 0', minWidth: 0 }}><Card>{c}</Card></div>))}</div>",
      ),
    );
    expect(node.props).toMatchObject({ grow: true });
    expect(node.slots.children).toHaveLength(2);
  });

  it('does not read grow when only some children are wrapped', () => {
    const node = first(
      screen(
        "import { Card } from '@mantine/core';\nconst cards = ['A', 'B'];",
        "<div style={{ display: 'flex', flexDirection: 'row', gap: 16 }}>{cards.map((c) => (<div key={c} style={{ flex: '1 1 0', minWidth: 0 }}><Card>{c}</Card></div>))}<Card>C</Card></div>",
      ),
    );
    expect(node.props).not.toHaveProperty('grow');
  });

  it('treats a div that is not a flex box as transparent', () => {
    const node = first(
      screen("import { Button } from '@mantine/core';", '<div><Button>A</Button></div>'),
    );
    expect(node.component).toBe('Button');
  });
});

describe('parseScreenTsx values', () => {
  it('reads literals, shorthand booleans, arrays and objects, and marks the rest unknown', () => {
    const node = first(
      screen(
        "import { Select } from '@mantine/core';\nconst data = ['a'];",
        "<Select required order={-2} variant='x' label=\"Role\" data={['a', 'b']} comboboxProps={{ withinPortal: false }} defaultValue={pick(data)} />",
      ),
    );
    expect(node.props).toMatchObject({
      required: true,
      order: -2,
      data: ['a', 'b'],
      comboboxProps: { withinPortal: false },
    });
    expect(node.slots.label).toEqual(['Role']);
    expect(node.unknownProps).toEqual(['defaultValue']);
  });

  it('keeps a named slot given as JSX', () => {
    const node = first(
      screen(
        "import { Button, TextInput } from '@mantine/core';",
        '<TextInput leftSection={<Button>Go</Button>} />',
      ),
    );
    expect(node.slots.leftSection).toMatchObject([{ component: 'Button' }]);
  });

  it('keeps tags imported from the design system but missing from the catalog, as written', () => {
    const node = first(screen("import { Flexy } from '@mantine/core';", '<Flexy />'));
    expect(node.component).toBe('Flexy');
  });

  it('follows import aliases and ignores elements from other modules', () => {
    const { screen: parsed } = parseScreenTsx(
      screen(
        "import { Button as Btn } from '@mantine/core';\nimport { Icon } from './icons';",
        '<><Btn>Go</Btn><Icon /></>',
      ),
      mantine,
    );
    expect(parsed.regions['']).toMatchObject([{ component: 'Button' }]);
  });

  it('follows shadcn module paths however the project aliases them', () => {
    const node = first(
      screen("import { Button } from '../components/ui/button';", '<Button>Go</Button>'),
      shadcn,
    );
    expect(node.component).toBe('Button');
  });
});
