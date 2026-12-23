import path from 'node:path';
import type { ComponentDef, ComponentDocs, Literal } from '@screen-builder/catalog';
import {
  extractComponent,
  loadProgram,
  type PropsEntry,
  PropsTypesError,
} from '@screen-builder/extract-ts';
import ts from 'typescript';
import type {
  ExportKind,
  InspectedExport,
  LibraryInspection,
  LocatedProviderCandidate,
} from './inspect-types.ts';
import { folderVersion } from './library.ts';
import { type PackageEntry, readPackageEntries } from './package-entries.ts';
import { providerNeeds, suggestProviders } from './suggest.ts';

export type { PackageEntries, PackageEntry } from './package-entries.ts';
export { readPackageEntries } from './package-entries.ts';

/** Options for {@link inspectLibrary}. */
export interface InspectOptions {
  /** What a Storybook says about the components: its example args become `storyArgs`. */
  readonly storybook?: readonly ComponentDocs[];
}

const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
};

/** The module that aliases each component's props, written in memory next to the library. */
const PROPS_FILE = '__screen_builder_inspect__.ts';

/** A value export found in a library, before its props are read. */
interface Found {
  readonly name: string;
  readonly entry: PackageEntry;
  readonly kind: 'named' | 'default';
  readonly valueKind: ExportKind;
  readonly statics: string[];
  readonly exportName: string;
}

const JSX_RETURN = /\b(?:Element|ReactNode|ReactElement|ReactPortal)\b/;

function isComponentType(type: ts.Type, checker: ts.TypeChecker): boolean {
  if (type.getProperty('$$typeof')) return true;
  const calls = type.getCallSignatures();
  if (
    calls.some((signature) =>
      JSX_RETURN.test(checker.typeToString(checker.getReturnTypeOfSignature(signature))),
    )
  ) {
    return true;
  }
  return type
    .getConstructSignatures()
    .some(
      (signature) =>
        checker.getReturnTypeOfSignature(signature).getProperty('render') !== undefined,
    );
}

function valueKindOf(name: string, type: ts.Type, checker: ts.TypeChecker): ExportKind {
  const callable = type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0;
  if (/^[A-Z]/.test(name) && isComponentType(type, checker)) return 'component';
  return callable ? 'function' : 'value';
}

/** `avatar-card.tsx` → `AvatarCard`, for a default export that has no name of its own. */
function pascalCase(text: string): string {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

function defaultName(symbol: ts.Symbol, file: string): string {
  const declaration = symbol.declarations?.[0] as (ts.Declaration & { name?: ts.Node }) | undefined;
  const named = declaration?.name && ts.isIdentifier(declaration.name) ? declaration.name.text : '';
  if (named && named !== 'default') return named;
  if (symbol.name !== 'default') return symbol.name;
  const base = path.basename(file).replace(/\.(?:d\.)?[cm]?tsx?$/, '');
  return pascalCase(base === 'index' ? path.basename(path.dirname(file)) : base);
}

/** The value exports of every entry point, deduplicated by what they refer to (the first one wins). */
function findExports(entries: readonly PackageEntry[]): Found[] {
  const program = ts.createProgram(
    entries.map((entry) => entry.file),
    COMPILER_OPTIONS,
  );
  const checker = program.getTypeChecker();
  const seen = new Set<ts.Symbol>();
  const found: Found[] = [];

  for (const entry of entries) {
    const source = program.getSourceFile(entry.file);
    const moduleSymbol = source && checker.getSymbolAtLocation(source);
    if (!moduleSymbol) continue;
    // Named exports before the default one, so a module that exports a thing both ways is named
    const exported = [...checker.getExportsOfModule(moduleSymbol)].sort(
      (a, b) => Number(a.name === 'default') - Number(b.name === 'default'),
    );
    for (const symbol of exported) {
      const resolved =
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      if (!(resolved.flags & ts.SymbolFlags.Value) || seen.has(resolved)) continue;
      seen.add(resolved);
      const type = checker.getTypeOfSymbol(resolved);
      const kind = symbol.name === 'default' ? 'default' : 'named';
      const name = kind === 'default' ? defaultName(resolved, entry.file) : symbol.name;
      const valueKind = valueKindOf(name, type, checker);
      const statics =
        valueKind === 'component'
          ? checker
              .getPropertiesOfType(type)
              .filter(
                (member) =>
                  /^[A-Z]/.test(member.name) &&
                  isComponentType(checker.getTypeOfSymbol(member), checker),
              )
              .map((member) => member.name)
          : [];
      found.push({ name, entry, kind, valueKind, statics, exportName: symbol.name });
    }
  }
  return found;
}

/** The source of the in-memory module that aliases `ComponentProps<typeof X>` for each component. */
function propsModule(dir: string, components: readonly Found[]): string {
  const lines = components.flatMap((component, index) => {
    const from = `./${path.relative(dir, component.entry.file).split(path.sep).join('/')}`;
    const binding =
      component.kind === 'default' ? `I${index}` : `{ ${component.exportName} as I${index} }`;
    return [
      `import type ${binding} from '${from}';`,
      `export type C${index}Props = ComponentProps<typeof I${index}>;`,
    ];
  });
  return `import type { ComponentProps } from 'react';\n${lines.join('\n')}\n`;
}

/** The props of the components, all in one program. Throws when any of them can't be resolved. */
function loadDefs(dir: string, components: readonly Found[]): ComponentDef[] {
  const entries: PropsEntry[] = components.map((component, index) => ({
    component: `C${index}`,
    module: `./${PROPS_FILE}`,
    propsType: `C${index}Props`,
    symbol: component.name,
  }));
  const loaded = loadProgram({
    cwd: dir,
    entries,
    files: { [PROPS_FILE]: propsModule(dir, components) },
  });
  return entries.map((entry) => extractComponent(loaded, entry));
}

/** The first problem of each component that has one, by index: {@link propsModule} gives each two lines. */
function brokenComponents(error: unknown): Map<number, string> {
  const broken = new Map<number, string>();
  if (!(error instanceof PropsTypesError)) return broken;
  for (const { file, line, message } of error.problems) {
    const index = Math.floor((line - 1) / 2);
    if (file === PROPS_FILE && index >= 0 && !broken.has(index)) {
      broken.set(index, message.split('\n')[0] ?? message);
    }
  }
  return broken;
}

/**
 * Reads the props of the components in one program. When the types of some can't be resolved, those get the
 * reason and the rest are read together again: a program per component takes a minute for a large library.
 * That is still the last resort, for a failure that names no component.
 */
function readProps(
  dir: string,
  components: readonly Found[],
): Map<Found, { def?: ComponentDef; reason?: string }> {
  try {
    const defs = loadDefs(dir, components);
    return new Map(components.map((component, index) => [component, { def: defs[index] }]));
  } catch (error) {
    if (components.length === 1) {
      return new Map(components.map((component) => [component, { reason: firstLine(error) }]));
    }
    const broken = brokenComponents(error);
    const rest = components.filter((_, index) => !broken.has(index));
    const groups = broken.size > 0 ? [rest] : components.map((component) => [component]);
    const result = new Map<Found, { def?: ComponentDef; reason?: string }>();
    for (const [index, reason] of broken) result.set(components[index] as Found, { reason });
    for (const group of groups) {
      if (group.length === 0) continue;
      for (const [component, read] of readProps(dir, group)) result.set(component, read);
    }
    return result;
  }
}

function firstLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  const detail = lines.find((line) => !line.startsWith('Props types could not be resolved'));
  return detail ?? lines[0] ?? 'The props could not be read.';
}

/** Distinct story arg values per prop name. */
function storyArgsOf(docs: ComponentDocs | undefined): Record<string, Literal[]> | undefined {
  if (!docs) return undefined;
  const args: Record<string, Literal[]> = {};
  for (const example of docs.examples) {
    for (const [prop, value] of Object.entries(example.args)) {
      const values = args[prop] ?? [];
      if (!values.includes(value)) values.push(value);
      args[prop] = values;
    }
  }
  return Object.keys(args).length > 0 ? args : undefined;
}

/** Problems with the folder that break the reading of every component, found before reading any. */
function findProblems(dir: string): string[] {
  const resolved = ts.resolveModuleName(
    'react',
    path.join(dir, 'index.ts'),
    COMPILER_OPTIONS,
    ts.sys,
  );
  return resolved.resolvedModule
    ? []
    : [
        `React's types were not found from ${dir}. Install the library's dependencies there (its node_modules needs react and @types/react), then read it again.`,
      ];
}

/**
 * Reads a library folder the way the wizard needs it (ADR 34): every value exported from its entry
 * points, which of them are components (a callable that returns JSX, a `forwardRef` or `memo` component, or
 * a class with `render`), their props with nothing dropped, their static members that are components
 * (parts), theme provider candidates and CSS files. React's types must resolve from the folder (its own
 * `node_modules`); without them every props type fails with the reason. Throws when the folder has no
 * usable package.json.
 */
export function inspectLibrary(dir: string, options: InspectOptions = {}): LibraryInspection {
  const packageEntries = readPackageEntries(dir);
  const found = packageEntries.entries.length > 0 ? findExports(packageEntries.entries) : [];
  const components = found.filter((entry) => entry.valueKind === 'component');
  const props = components.length > 0 ? readProps(dir, components) : new Map();
  const docs = new Map((options.storybook ?? []).map((doc) => [doc.name, doc]));

  const exports: InspectedExport[] = found
    .map((entry): InspectedExport => {
      const base = {
        name: entry.name,
        module: entry.entry.specifier,
        kind: entry.kind,
        valueKind: entry.valueKind,
        statics: entry.statics,
      };
      if (entry.valueKind !== 'component') return { ...base, propsRead: false };
      const read = props.get(entry) as { def?: ComponentDef; reason?: string };
      const storyArgs = storyArgsOf(docs.get(entry.name));
      return {
        ...base,
        propsRead: read.def !== undefined,
        ...(read.def ? { def: { ...read.def, name: entry.name } } : {}),
        ...(read.reason ? { propsReason: read.reason } : {}),
        ...(storyArgs ? { storyArgs } : {}),
      };
    })
    .sort(
      (a, b) =>
        Number(b.valueKind === 'component') - Number(a.valueKind === 'component') ||
        a.name.localeCompare(b.name),
    );

  const providers: LocatedProviderCandidate[] = suggestProviders(
    exports.map((item) => item.name),
    Object.fromEntries(exports.map((item) => [item.name, item.valueKind])),
  ).flatMap((candidate) => {
    const item = exports.find((export_) => export_.name === candidate.name);
    if (!item) return [];
    const needs = candidate.kind === 'component' ? providerNeeds(item.def) : [];
    return [
      {
        ...candidate,
        module: item.module,
        importKind: item.kind,
        ...(needs.length > 0 ? { needs } : {}),
      },
    ];
  });

  return {
    packageName: packageEntries.packageName,
    version: packageEntries.version,
    catalogVersion: folderVersion(dir),
    exports,
    providers,
    cssFiles: packageEntries.cssFiles,
    problems: findProblems(dir),
    skippedEntries: packageEntries.skipped.map(({ entry, reason }) => ({ entry, reason })),
  };
}
