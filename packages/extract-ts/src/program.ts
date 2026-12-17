import path from 'node:path';
import ts from 'typescript';

/** Where to find one component's props type. */
export interface PropsEntry {
  /** Catalog name, e.g. "Button" or "TableThead". */
  readonly component: string;
  /** Module that exports the props type, e.g. "@mantine/core". */
  readonly module: string;
  /** Exported props type name, e.g. "ButtonProps". */
  readonly propsType: string;
  /** How the component itself is referenced, e.g. "Button" or "Table.Thead". */
  readonly symbol: string;
}

export interface LoadOptions {
  /** Directory whose `node_modules` resolves the entry modules. */
  readonly cwd: string;
  readonly entries: readonly PropsEntry[];
  /** Extra in-memory files, relative to `cwd`. Used by tests. */
  readonly files?: Readonly<Record<string, string>>;
}

/** A TypeScript program with every entry's props type resolved. */
export interface LoadedProgram {
  readonly checker: ts.TypeChecker;
  readonly propsTypes: ReadonlyMap<string, ts.Type>;
}

const VIRTUAL_FILE = '__screen_builder_props__.ts';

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

/**
 * Builds a virtual module that aliases every props type. Referring to a generic props type without
 * arguments makes TypeScript apply its default type arguments (`SelectProps` → `SelectProps<string>`).
 */
function virtualModule(entries: readonly PropsEntry[]): string {
  const lines = entries.flatMap((entry, index) => [
    `import type { ${entry.propsType} as __${index} } from '${entry.module}';`,
    `export type ${aliasOf(entry)} = __${index};`,
  ]);
  return `${lines.join('\n')}\n`;
}

function aliasOf(entry: PropsEntry): string {
  return `${entry.component}__Props`;
}

/** Loads the entry modules and resolves each entry's props type. Throws on a misconfigured entry. */
export function loadProgram(options: LoadOptions): LoadedProgram {
  const virtualPath = path.join(options.cwd, VIRTUAL_FILE);
  const files = new Map<string, string>([[virtualPath, virtualModule(options.entries)]]);
  for (const [name, text] of Object.entries(options.files ?? {})) {
    files.set(path.join(options.cwd, name), text);
  }

  const host = ts.createCompilerHost(COMPILER_OPTIONS);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (fileName, languageVersion, ...rest) => {
    const text = files.get(fileName);
    return text === undefined
      ? getSourceFile.call(host, fileName, languageVersion, ...rest)
      : ts.createSourceFile(fileName, text, languageVersion, true);
  };
  host.fileExists = (fileName) => files.has(fileName) || fileExists.call(host, fileName);
  host.readFile = (fileName) => files.get(fileName) ?? readFile.call(host, fileName);

  const program = ts.createProgram([virtualPath], COMPILER_OPTIONS, host);
  const source = program.getSourceFile(virtualPath);
  if (!source) {
    throw new Error(`Could not create ${VIRTUAL_FILE}`);
  }
  // The in-memory files too: a props type that doesn't resolve is reported where it is written
  const problems = [...files.keys()]
    .map((name) => program.getSourceFile(name))
    .filter((file): file is ts.SourceFile => file !== undefined)
    .flatMap((file) => program.getSemanticDiagnostics(file));
  if (problems.length > 0) {
    const text = problems
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
      .join('\n');
    throw new Error(`Props types could not be resolved:\n${text}`);
  }

  const checker = program.getTypeChecker();
  const moduleSymbol = checker.getSymbolAtLocation(source);
  const exported = new Map(
    (moduleSymbol ? checker.getExportsOfModule(moduleSymbol) : []).map((s) => [s.name, s]),
  );
  const propsTypes = new Map<string, ts.Type>();
  for (const entry of options.entries) {
    const symbol = exported.get(aliasOf(entry));
    if (!symbol) {
      throw new Error(`No alias for ${entry.component}`);
    }
    propsTypes.set(entry.component, checker.getDeclaredTypeOfSymbol(symbol));
  }
  return { checker, propsTypes };
}
