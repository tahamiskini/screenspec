import type { DesignSystemFile, ImportRef } from '@screen-builder/catalog';
import { refText, toImportRef } from './import-ref.ts';

const HEADER = [
  '// Generated from design-system.json by `screen-builder extract`.',
  '// Do not edit: changes are overwritten. Change design-system.json instead.',
];

const WIDTH = 100;

/** Imports from one module: the default import's local name and the named ones. */
interface ModuleImports {
  readonly defaults: Set<string>;
  readonly named: Set<string>;
}

function groupImports(refs: readonly ImportRef[]): Map<string, ModuleImports> {
  const modules = new Map<string, ModuleImports>();
  for (const ref of refs) {
    const imports = modules.get(ref.from) ?? {
      defaults: new Set<string>(),
      named: new Set<string>(),
    };
    (ref.kind === 'default' ? imports.defaults : imports.named).add(ref.name);
    modules.set(ref.from, imports);
  }
  return modules;
}

/** `import { A, B } from 'm';`, one name per line when that is wider than 100 columns. `head` is what precedes the braces. */
function namedStatement(head: string, names: readonly string[], from: string): string {
  const line = `${head} { ${names.join(', ')} } from '${from}';`;
  if (line.length <= WIDTH) return line;
  return [`${head} {`, ...names.map((name) => `  ${name},`), `} from '${from}';`].join('\n');
}

/** The import statements for the refs: modules in order, each module's default imports then its named ones. */
function importStatements(refs: readonly ImportRef[], keyword: 'import' | 'import type'): string[] {
  const modules = groupImports(refs);
  return [...modules.keys()].sort().flatMap((from) => {
    const { defaults, named } = modules.get(from) as ModuleImports;
    const names = [...named].sort();
    const [first, ...others] = [...defaults].sort();
    // A type-only import can't have a default and named bindings together
    const together = keyword === 'import' && first !== undefined && names.length > 0;
    return [
      ...(first === undefined
        ? []
        : [
            together
              ? namedStatement(`import ${first},`, names, from)
              : `${keyword} ${first} from '${from}';`,
          ]),
      ...others.map((local) => `${keyword} ${local} from '${from}';`),
      ...(names.length > 0 && !together ? [namedStatement(keyword, names, from)] : []),
    ];
  });
}

/**
 * `props.ts` for a design system: one `<Name>Props` type per component, `ComponentProps<typeof X>`, so
 * `extract-ts` reads every props type the same way, whatever the library exports. `packageName` is the
 * library's package, the default module of each import.
 */
export function generatePropsTs(file: DesignSystemFile, packageName: string): string {
  const refs = file.components.map((entry) => toImportRef(entry.import, packageName));
  const lines = [
    ...HEADER,
    "import type { ComponentProps } from 'react';",
    ...importStatements(refs, 'import type'),
    '',
    ...file.components.map(
      (entry, index) =>
        `export type ${entry.name}Props = ComponentProps<typeof ${refText(refs[index] as ImportRef)}>;`,
    ),
    '',
  ];
  return lines.join('\n');
}

/** What {@link generateComponentsTs} needs to know about the folder. */
export interface ComponentsTsOptions {
  /** Whether the folder has a `frame.tsx`, which is then imported and passed to the map. */
  readonly hasFrame: boolean;
  /** The design system's name: its folder name. */
  readonly name: string;
}

/**
 * `components.ts` for a design system: explicit imports of every component (never `export *`), the theme
 * provider, the frame and the CSS, and `componentMap` and `frameCss` built from them. The builder loads it
 * lazily. It refers to `./frame.tsx` (which exports `Frame` and optionally `entries`) when `hasFrame`.
 */
export function generateComponentsTs(
  file: DesignSystemFile,
  packageName: string,
  { hasFrame, name }: ComponentsTsOptions,
): string {
  const refs = file.components.map((entry) => toImportRef(entry.import, packageName));
  const provider = file.theme?.provider;
  const providerRef = provider ? toImportRef(provider.import, packageName) : undefined;
  const css = file.theme?.css ?? [];

  const renders = file.components.map((entry, index) => {
    const text = refText(refs[index] as ImportRef);
    return text === entry.name ? entry.name : `${entry.name}: ${text}`;
  });
  const options = [
    `name: ${quote(name)}`,
    `packageName: ${quote(packageName)}`,
    ...(providerRef ? [`provider: ${refText(providerRef)}`] : []),
    ...(hasFrame ? ['frame'] : []),
  ];

  const lines = [
    ...HEADER,
    '/// <reference types="@screen-builder/adapter-generic/css-inline" />',
    "import { createComponentMap } from '@screen-builder/adapter-generic/map';",
    ...importStatements([...refs, ...(providerRef ? [providerRef] : [])], 'import'),
    ...css.map((specifier, index) => `import css${index} from ${quote(`${specifier}?inline`)};`),
    "import designSystem from './design-system.json' with { type: 'json' };",
    ...(hasFrame ? ["import * as frame from './frame.tsx';"] : []),
    '',
    wrapCall('export const componentMap = createComponentMap(', [
      'designSystem',
      objectLiteral(renders),
      objectLiteral(options),
    ]),
    '',
    `export const frameCss = ${css.length > 0 ? `[${css.map((_, index) => `css${index}`).join(', ')}].join('\\n')` : "''"};`,
    '',
  ];
  return lines.join('\n');
}

function quote(text: string): string {
  return `'${text.replace(/[\\']/g, '\\$&')}'`;
}

/** `{ a, b }` on one line when it fits in 100 columns, else one member per line. */
function objectLiteral(members: readonly string[]): string {
  const line = `{ ${members.join(', ')} }`;
  if (line.length <= WIDTH - 2) return line;
  return ['{', ...members.map((member) => `    ${member},`), '  }'].join('\n');
}

function wrapCall(head: string, args: readonly string[]): string {
  const line = `${head}${args.join(', ')});`;
  if (line.length <= WIDTH && !line.includes('\n')) return line;
  return [head, ...args.map((arg) => `  ${arg},`), ');'].join('\n');
}
