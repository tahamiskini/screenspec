import type { CheckResult, ImportRef } from '@screen-builder/catalog';
import { importText } from './check-map.ts';
import { importFix } from './check-tsx.ts';
import { type CompilerOptionsJson, compileVirtualFile, describeDiagnostic } from './typecheck.ts';

/** What {@link checkImports} needs. */
export interface CheckImportsOptions {
  /** The design system's folder: imports resolve from here. */
  readonly cwd: string;
  /** The import of each component, by catalog name. */
  readonly imports: Readonly<Record<string, ImportRef>>;
  readonly compilerOptions?: CompilerOptionsJson;
}

/**
 * Checks that every import resolves and exports what it names, by compiling a file that imports each one
 * and refers to it (`Card.Section` for a member). One `import` result per component.
 */
export function checkImports({
  cwd,
  imports,
  compilerOptions,
}: CheckImportsOptions): CheckResult[] {
  const entries = Object.entries(imports);
  const lines = [
    ...entries.map(([, ref], index) =>
      ref.kind === 'default'
        ? `import c${index} from '${ref.from}';`
        : `import { ${ref.name} as c${index} } from '${ref.from}';`,
    ),
    ...entries.map(([, ref], index) => `void c${index}${ref.member ? `.${ref.member}` : ''};`),
  ];
  const { sourceFile, diagnostics, optionProblems, missingDefaults } = compileVirtualFile(
    cwd,
    `${lines.join('\n')}\n`,
    compilerOptions,
  );

  const problems = new Map<string, string[]>();
  const stray: CheckResult[] = optionProblems.map((problem) => ({
    stage: 'import',
    status: 'fail',
    message: `The compiler options are not valid: ${problem}`,
    fix: 'Fix the compilerOptions passed to the check (for example the paths mapping).',
  }));
  entries.forEach(([name, ref]) => {
    if (ref.kind !== 'default' || !missingDefaults.includes(ref.from)) return;
    problems.set(name, [
      `'${ref.from}' has no default export.\n${importFix(1192, ref.from, ref.name, `the import of ${name}`)}`,
    ]);
  });
  for (const diagnostic of diagnostics) {
    const { line, message } = describeDiagnostic(sourceFile, diagnostic);
    const entry = entries[(line - 1) % Math.max(entries.length, 1)];
    if (!entry) continue;
    const [name, ref] = entry;
    problems.set(name, [
      ...(problems.get(name) ?? []),
      `${message}\n${importFix(diagnostic.code, ref.from, ref.name, `the import of ${name}`)}`,
    ]);
  }
  return [
    ...stray,
    ...entries.map(([name, ref]): CheckResult => {
      const found = problems.get(name);
      if (!found) {
        return {
          stage: 'import',
          component: name,
          status: 'pass',
          message: `${name}: ${importText(ref)} resolves.`,
        };
      }
      const [message = '', fix] = (found[0] ?? '').split('\n');
      return {
        stage: 'import',
        component: name,
        status: 'fail',
        message: `${name}: ${importText(ref)} does not resolve: ${message}`,
        ...(fix ? { fix } : {}),
      };
    }),
  ];
}
