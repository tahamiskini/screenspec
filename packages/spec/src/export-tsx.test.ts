import type { StackEmitter } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { type ImportTable, toTsx } from './export-tsx.ts';
import { fixtureImports, loginSpec, mixedSpec } from './testing/fixture-catalog.ts';
import type { Spec } from './types.ts';

const golden = (name: string) => `./__golden__/tsx/${name}.tsx`;

/** Text JSX can't hold as is, a long opening tag, and a component the map doesn't know. */
const awkward: Spec = {
  ...loginSpec(),
  name: '2nd draft */ screen',
  regions: {
    header: [
      {
        id: 'n1',
        component: 'Button',
        props: {
          variant: 'outline',
          color: 'say "hi"',
          gradient: { from: 'a very long color name', to: "another one that's long" },
        },
        slots: { children: ['{braces} & <angles>'] },
      },
      { id: 'n2', component: 'Missing' },
      ' padded ',
    ],
    main: [],
  },
};

describe('toTsx', () => {
  it.each<[string, Spec]>([
    ['login', loginSpec()],
    ['mixed', mixedSpec],
    ['awkward', awkward],
  ])('writes %s', async (name, spec) => {
    await expect(toTsx(spec, fixtureImports)).toMatchFileSnapshot(golden(name));
  });

  it('writes parts as members of their parent', () => {
    expect(toTsx(mixedSpec, fixtureImports)).toContain('<Table.Tr label={\'Row "1"\'} />');
  });

  it.each([
    ['Login', 'LoginScreen'],
    ['Team members', 'TeamMembersScreen'],
    ['Settings screen', 'SettingsScreen'],
    ['2nd draft', 'Screen2ndDraftScreen'],
  ])('names %s as %s', (name, expected) => {
    expect(toTsx({ ...loginSpec(), name }, fixtureImports)).toContain(
      `export function ${expected}()`,
    );
  });
});

const column = (
  props: Record<string, string | boolean> = {},
  children: Spec['regions'][string] = ['Hi'],
): Spec['regions'][string] => [{ id: 's', component: '@stack', props, slots: { children } }];

describe('toTsx regions and stacks', () => {
  it('writes each region as a flex column with the layout gap and padding', () => {
    const code = toTsx(loginSpec([]), fixtureImports);
    expect(code).toContain(
      "display: 'flex',\n          flexDirection: 'column',\n          gap: 12,\n          padding: 16,",
    );
  });

  it('keeps inline components at their own width in a region, like the canvas', () => {
    const imports: ImportTable = {
      ...fixtureImports,
      Button: { import: { from: '@mantine/core', name: 'Button' }, inline: true },
    };
    const code = toTsx(
      loginSpec([{ component: 'Button' }, { component: 'Title', props: { order: 1 } }]),
      imports,
    );
    expect(code).toContain("<Button style={{ alignSelf: 'flex-start' }} />");
    expect(code).not.toContain('<Title order={1} style');
    // Only directly in a region: inside a component it flows as it does in the DOM
    const nested = toTsx(
      loginSpec([{ component: 'Card', slots: { children: [{ component: 'Button' }] } }]),
      imports,
    );
    expect(nested).not.toContain('alignSelf');
  });

  it.each<[string, Record<string, string | boolean>, string]>([
    ['the defaults', {}, "style={{ display: 'flex', flexDirection: 'column', gap: 16 }}"],
    ['no gap', { gap: 'none' }, "style={{ display: 'flex', flexDirection: 'column' }}"],
    [
      'a wrapping row aligned to the end',
      { direction: 'row', gap: 'xs', align: 'end', wrap: true },
      "style={{ display: 'flex', flexDirection: 'row', gap: 4, alignItems: 'flex-end', flexWrap: 'wrap' }}",
    ],
    [
      'wrap on a column is ignored',
      { wrap: true },
      "style={{ display: 'flex', flexDirection: 'column', gap: 16 }}",
    ],
    [
      'justify between',
      { direction: 'row', justify: 'between' },
      "style={{ display: 'flex', flexDirection: 'row', gap: 16, justifyContent: 'space-between' }}",
    ],
    [
      'justify center and end',
      { justify: 'center' },
      "style={{ display: 'flex', flexDirection: 'column', gap: 16, justifyContent: 'center' }}",
    ],
    [
      'justify end',
      { justify: 'end' },
      "style={{ display: 'flex', flexDirection: 'column', gap: 16, justifyContent: 'flex-end' }}",
    ],
  ])('falls back to a styled div for %s', (_case, props, line) => {
    expect(toTsx(loginSpec(column(props)), fixtureImports)).toContain(line);
  });

  it('wraps each child in a div that shares the space when the fallback stack grows', () => {
    const code = toTsx(
      loginSpec(
        column({ direction: 'row', grow: true }, [{ component: 'Button' }, { component: 'Card' }]),
      ),
      fixtureImports,
    );
    expect(code).toContain(
      [
        "<div style={{ display: 'flex', flexDirection: 'row', gap: 16 }}>",
        "          <div style={{ flex: '1 1 0', minWidth: 0 }}>",
        '            <Button />',
        '          </div>',
        "          <div style={{ flex: '1 1 0', minWidth: 0 }}>",
        '            <Card />',
        '          </div>',
        '        </div>',
      ].join('\n'),
    );
  });

  it('shares the height in a growing column', () => {
    const code = toTsx(loginSpec(column({ grow: true }, ['Hi'])), fixtureImports);
    expect(code).toContain("<div style={{ flex: '1 1 0', minHeight: 0 }}>");
  });

  it('uses the design system emitter, with its imports, at the exact pixel gap', () => {
    const emitter: StackEmitter = ({ direction, gap }) => ({
      tag: direction === 'row' ? 'Group' : 'Stack',
      attributes: [`gap={${gap}}`],
      imports: [{ from: '@acme/ui', name: direction === 'row' ? 'Group' : 'Stack' }],
    });
    const code = toTsx(
      loginSpec(
        column({ gap: 'lg' }, [
          {
            id: 'r',
            component: '@stack',
            props: { direction: 'row' },
            slots: { children: [{ component: 'Button' }] },
          },
        ]),
      ),
      fixtureImports,
      emitter,
    );
    expect(code).toContain("import { Group, Stack } from '@acme/ui';");
    expect(code).toContain('<Stack gap={24}>');
    expect(code).toContain('<Group gap={16}>');
    expect(code).not.toContain('<div style={{ display');
  });
});
