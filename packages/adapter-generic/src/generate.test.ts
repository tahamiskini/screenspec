import type { DesignSystemFile } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { generateComponentsTs, generatePropsTs } from './generate.ts';
import { kite } from './testing/kite.ts';

const HEADER = [
  '// Generated from design-system.json by `screen-builder extract`.',
  '// Do not edit: changes are overwritten. Change design-system.json instead.',
];

describe('generatePropsTs', () => {
  it('writes a props type per component, with imports grouped by module', () => {
    expect(generatePropsTs(kite, 'kite-ui')).toBe(
      [
        ...HEADER,
        "import type { ComponentProps } from 'react';",
        "import type { Button, Card } from 'kite-ui';",
        "import type Avatar from 'kite-ui/avatar';",
        '',
        'export type ButtonProps = ComponentProps<typeof Button>;',
        'export type AvatarProps = ComponentProps<typeof Avatar>;',
        'export type CardProps = ComponentProps<typeof Card>;',
        'export type CardSectionProps = ComponentProps<typeof Card.Section>;',
        '',
      ].join('\n'),
    );
  });

  it.each<[string, DesignSystemFile['components'], string[]]>([
    [
      'a default and a named import from one module need two statements',
      [
        { name: 'A', import: { from: 'm', name: 'A', kind: 'default' } },
        { name: 'B', import: { from: 'm', name: 'B' } },
      ],
      ["import type A from 'm';", "import type { B } from 'm';"],
    ],
    [
      'names are sorted and written once',
      [
        { name: 'Z', import: { name: 'Z' } },
        { name: 'A', import: { name: 'A' } },
        { name: 'ZPart', import: { name: 'Z', member: 'Part' } },
      ],
      ["import type { A, Z } from 'kite-ui';"],
    ],
    [
      'a module defaults to the package, an explicit one is used as given',
      [
        { name: 'A', import: { from: 'kite-ui/a', name: 'A' } },
        { name: 'B', import: { name: 'B' } },
      ],
      ["import type { B } from 'kite-ui';", "import type { A } from 'kite-ui/a';"],
    ],
  ])('%s', (_label, components, imports) => {
    const text = generatePropsTs({ ...kite, components }, 'kite-ui');
    expect(text.split('\n').slice(3, 3 + imports.length)).toEqual(imports);
  });

  it('puts a long list of names on one line each', () => {
    const names = [
      'AlphaComponent',
      'BetaComponent',
      'GammaComponent',
      'DeltaComponent',
      'Epsilon',
    ];
    const text = generatePropsTs(
      { ...kite, components: names.map((name) => ({ name, import: { name } })) },
      'kite-ui',
    );
    expect(text).toContain(
      'import type {\n  AlphaComponent,\n  BetaComponent,\n  DeltaComponent,\n',
    );
    expect(text).toContain("  GammaComponent,\n} from 'kite-ui';");
  });
});

describe('generateComponentsTs', () => {
  it('imports every component, the provider, CSS, the JSON and the frame', () => {
    expect(generateComponentsTs(kite, 'kite-ui', { hasFrame: true, name: 'kite' })).toBe(
      [
        ...HEADER,
        '/// <reference types="@screen-builder/adapter-generic/css-inline" />',
        "import { createComponentMap } from '@screen-builder/adapter-generic/map';",
        "import { Button, Card, ThemeProvider } from 'kite-ui';",
        "import Avatar from 'kite-ui/avatar';",
        "import css0 from 'kite-ui/styles.css?inline';",
        "import designSystem from './design-system.json' with { type: 'json' };",
        "import * as frame from './frame.tsx';",
        '',
        'export const componentMap = createComponentMap(',
        '  designSystem,',
        '  { Button, Avatar, Card, CardSection: Card.Section },',
        "  { name: 'kite', packageName: 'kite-ui', provider: ThemeProvider, frame },",
        ');',
        '',
        "export const frameCss = [css0].join('\\n');",
        '',
      ].join('\n'),
    );
  });

  it('leaves out the frame, provider and CSS a design system does not have', () => {
    const { theme: _theme, ...bare } = kite;
    const text = generateComponentsTs(bare, 'kite-ui', { hasFrame: false, name: 'plain' });
    expect(text).not.toContain('frame.tsx');
    expect(text).not.toContain(', frame }');
    expect(text).not.toContain('ThemeProvider');
    expect(text).not.toContain('?inline');
    expect(text).toContain("{ name: 'plain', packageName: 'kite-ui' }");
    expect(text).toContain("export const frameCss = '';");
  });

  it('numbers several CSS files and puts a default provider import with the named ones', () => {
    const text = generateComponentsTs(
      {
        ...kite,
        theme: {
          provider: { import: { from: 'kite-ui/avatar', name: 'Theme', kind: 'default' } },
          css: ['kite-ui/a.css', 'kite-ui/b.css'],
        },
      },
      'kite-ui',
      { hasFrame: false, name: 'kite' },
    );
    expect(text).toContain("import css0 from 'kite-ui/a.css?inline';");
    expect(text).toContain("import css1 from 'kite-ui/b.css?inline';");
    expect(text).toContain("export const frameCss = [css0, css1].join('\\n');");
    expect(text).toContain(
      "import Avatar from 'kite-ui/avatar';\nimport Theme from 'kite-ui/avatar';",
    );
  });

  it('wraps a long call', () => {
    const names = [
      'AlphaComponentName',
      'BetaComponentName',
      'GammaComponentName',
      'DeltaComponentName',
      'EpsilonComponentName',
    ];
    const { theme: _theme, ...bare } = kite;
    const text = generateComponentsTs(
      { ...bare, components: names.map((name) => ({ name, import: { name } })) },
      'kite-ui',
      { hasFrame: false, name: 'kite' },
    );
    expect(text).toContain(
      '  {\n    AlphaComponentName,\n    BetaComponentName,\n    GammaComponentName,\n    DeltaComponentName,\n    EpsilonComponentName,\n  },\n',
    );
  });
});
