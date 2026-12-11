import { describe, expect, it } from 'vitest';
import { toTsx } from './export-tsx.ts';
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
