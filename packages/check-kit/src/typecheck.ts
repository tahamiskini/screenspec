import path from 'node:path';
import ts from 'typescript';

/** The name of the in-memory file the checks compile, next to the design system's own files. */
export const VIRTUAL_FILE = '__screen_builder_check__.tsx';

/**
 * TypeScript compiler options in `tsconfig.json` form (`"jsx": "react-jsx"`, `"paths": { ... }`). Relative
 * `paths` targets are resolved from the check's `cwd`.
 */
export type CompilerOptionsJson = Readonly<Record<string, unknown>>;

const DEFAULT_OPTIONS: CompilerOptionsJson = {
  target: 'es2024',
  lib: ['es2024', 'dom', 'dom.iterable'],
  module: 'esnext',
  moduleResolution: 'bundler',
  jsx: 'react-jsx',
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  types: [],
};

/** What compiling the in-memory file found. */
export interface Compiled {
  readonly sourceFile: ts.SourceFile;
  /** Syntax and type problems in the in-memory file. */
  readonly diagnostics: readonly ts.Diagnostic[];
  /** Problems with the compiler options themselves, which have no place in the file. */
  readonly optionProblems: readonly string[];
  /**
   * The module specifiers of default imports whose module has no default export. TypeScript allows these
   * (it gives the module's namespace), but a bundler runs them as `undefined`.
   */
  readonly missingDefaults: readonly string[];
}

/**
 * Type-checks `text` as `<cwd>/__screen_builder_check__.tsx`, so its imports resolve from `cwd` as they
 * would for a file of the design system. Nothing is written: the file is served from memory and every
 * other file is read from disk. Only problems in the in-memory file are returned.
 */
export function compileVirtualFile(
  cwd: string,
  text: string,
  compilerOptions: CompilerOptionsJson = {},
): Compiled {
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    { ...DEFAULT_OPTIONS, ...compilerOptions },
    cwd,
  );
  // `paths` without `baseUrl` is relative to this directory (TypeScript sets it from tsconfig.json's folder)
  (options as { pathsBasePath?: string }).pathsBasePath = cwd;

  const file = path.join(cwd, VIRTUAL_FILE);
  const host = ts.createCompilerHost(options, true);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (fileName, languageVersion, ...rest) =>
    fileName === file
      ? ts.createSourceFile(fileName, text, languageVersion, true, ts.ScriptKind.TSX)
      : getSourceFile.call(host, fileName, languageVersion, ...rest);
  host.fileExists = (fileName) => fileName === file || fileExists.call(host, fileName);
  host.readFile = (fileName) => (fileName === file ? text : readFile.call(host, fileName));

  const program = ts.createProgram([file], options, host);
  const sourceFile = program.getSourceFile(file);
  if (!sourceFile) throw new Error(`Could not create ${VIRTUAL_FILE}`);
  const checker = program.getTypeChecker();
  const missingDefaults = sourceFile.statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) || !statement.importClause?.name) return [];
    if (!ts.isStringLiteral(statement.moduleSpecifier)) return [];
    const module = checker.getSymbolAtLocation(statement.moduleSpecifier);
    if (!module) return [];
    const has = checker
      .getExportsOfModule(module)
      .some((symbol) => symbol.name === 'default' || symbol.name === 'export=');
    return has || module.exports?.has('export=' as ts.__String)
      ? []
      : [statement.moduleSpecifier.text];
  });
  return {
    sourceFile,
    missingDefaults,
    diagnostics: [
      ...program.getSyntacticDiagnostics(sourceFile),
      ...program.getSemanticDiagnostics(sourceFile),
    ],
    optionProblems: [...errors, ...program.getOptionsDiagnostics()].map((problem) =>
      ts.flattenDiagnosticMessageText(problem.messageText, '\n'),
    ),
  };
}

/** A diagnostic's message and the 1-based line it is on. */
export function describeDiagnostic(
  sourceFile: ts.SourceFile,
  diagnostic: ts.Diagnostic,
): { readonly line: number; readonly message: string } {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
  const { line } = sourceFile.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
  return { line: line + 1, message };
}

/** The innermost nodes of `sourceFile` that contain `position`, from the outermost to the innermost. */
export function nodesAt(sourceFile: ts.SourceFile, position: number): ts.Node[] {
  const chain: ts.Node[] = [];
  let current: ts.Node = sourceFile;
  for (;;) {
    chain.push(current);
    const child = current
      .getChildren(sourceFile)
      .find((node) => node.getStart(sourceFile) <= position && position < node.getEnd());
    if (!child) return chain;
    current = child;
  }
}
