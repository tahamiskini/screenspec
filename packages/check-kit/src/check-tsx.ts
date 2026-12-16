import type { Catalog, CheckResult, ComponentMap, ImportRef } from '@screen-builder/catalog';
import { stackSettings, toTsx } from '@screen-builder/spec';
import ts from 'typescript';
import { importText } from './check-map.ts';
import { SAMPLE_STACKS, sampleScreen, usedComponents } from './sample-screen.ts';
import {
  type CompilerOptionsJson,
  compileVirtualFile,
  describeDiagnostic,
  nodesAt,
} from './typecheck.ts';

/** What {@link checkTsx} needs. */
export interface CheckTsxOptions {
  /** The design system's folder: imports resolve from here, as they do for its own files. */
  readonly cwd: string;
  readonly catalog: Catalog;
  readonly map: ComponentMap<unknown>;
  /** Extra compiler options in `tsconfig.json` form, e.g. `paths` for an alias such as `@/components/ui/*`. */
  readonly compilerOptions?: CompilerOptionsJson;
}

/**
 * Exports the sample screen with the component map's imports and stack emitter, and type-checks the file
 * with the TypeScript compiler (in memory; nothing is written). A problem on an import line is an `import`
 * result for the component, one on a stack element a `stack` result, and anything else an `export` result.
 */
export function checkTsx({ cwd, catalog, map, compilerOptions }: CheckTsxOptions): CheckResult[] {
  const sample = sampleScreen(catalog, map);
  const results: CheckResult[] = [...sample.results];
  const used = [...usedComponents(sample.spec)].filter((name) => map.components[name]);
  const tsx = toTsx(sample.spec, map.components, map.stack);
  const { sourceFile, diagnostics, optionProblems, missingDefaults } = compileVirtualFile(
    cwd,
    tsx,
    compilerOptions,
  );

  const byTag = new Map<string, string>();
  const byImport = new Map<string, string[]>();
  for (const name of used) {
    const ref = map.components[name]?.import;
    if (!ref) continue;
    byTag.set(tagText(ref), name);
    const key = `${ref.from}\0${ref.name}`;
    byImport.set(key, [...(byImport.get(key) ?? []), name]);
  }
  const stackImports = new Set<string>();
  const stackShapes = SAMPLE_STACKS.map((props) => {
    const element = map.stack?.(stackSettings(props));
    for (const ref of element?.imports ?? []) stackImports.add(`${ref.from}\0${ref.name}`);
    return element;
  });
  const isStackElement = (element: ts.Node): boolean => {
    const text = element.getText(sourceFile).replace(/\s+/g, ' ');
    if (!map.stack)
      return (
        text.startsWith('<div') && text.includes('flexDirection') && !text.includes('gridArea')
      );
    return stackShapes.some(
      (shape) =>
        shape !== undefined &&
        text.startsWith(`<${shape.tag}`) &&
        shape.attributes.every((attribute) => text.includes(attribute.replace(/\s+/g, ' '))),
    );
  };

  for (const problem of optionProblems) {
    results.push({
      stage: 'export',
      status: 'fail',
      message: `The compiler options are not valid: ${problem}`,
      fix: 'Fix the compilerOptions passed to the check (for example the paths mapping).',
    });
  }

  for (const from of missingDefaults) {
    for (const [key, components] of byImport) {
      if (!key.startsWith(`${from}\0`)) continue;
      for (const component of components) {
        if (map.components[component]?.import.kind !== 'default') continue;
        results.push({
          stage: 'import',
          component,
          status: 'fail',
          message: `'${from}' has no default export, so the default import of ${component} would be undefined.`,
          fix: importFix(1192, from, '', 'the component map'),
        });
      }
    }
  }

  for (const diagnostic of diagnostics) {
    const { line, message } = describeDiagnostic(sourceFile, diagnostic);
    const text = `Line ${line} of the exported sample screen: ${message}`;
    const chain = nodesAt(sourceFile, diagnostic.start ?? 0);
    const declaration = chain.find(ts.isImportDeclaration);
    if (declaration && ts.isStringLiteral(declaration.moduleSpecifier)) {
      const from = declaration.moduleSpecifier.text;
      const span = sourceFile.text.slice(
        diagnostic.start,
        (diagnostic.start ?? 0) + (diagnostic.length ?? 0),
      );
      const names = [...byImport.entries()]
        .filter(
          ([key]) =>
            key.startsWith(`${from}\0`) && (span.startsWith("'") || key.endsWith(`\0${span}`)),
        )
        .flatMap(([, components]) => components);
      const stack = [...stackImports].some(
        (key) => key.startsWith(`${from}\0`) && (span.startsWith("'") || key.endsWith(`\0${span}`)),
      );
      if (names.length === 0) {
        results.push({
          stage: stack ? 'stack' : 'import',
          status: 'fail',
          message: text,
          fix: importFix(
            diagnostic.code,
            from,
            span,
            stack ? 'the stack emitter' : 'the component map',
          ),
        });
      }
      for (const component of names) {
        results.push({
          stage: 'import',
          component,
          status: 'fail',
          message: text,
          fix: importFix(diagnostic.code, from, span, 'the component map'),
        });
      }
      continue;
    }
    const element = [...chain]
      .reverse()
      .map((node) => (ts.isJsxClosingElement(node) ? node.parent.openingElement : node))
      .find((node) => ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node));
    if (element && isStackElement(element)) {
      results.push({
        stage: 'stack',
        status: 'fail',
        message: text,
        fix: 'Change what the stack emitter writes (the tag and its attributes) so the element type-checks, or the spacing component and its prop names in design-system.json.',
      });
      continue;
    }
    const tag =
      element && (ts.isJsxOpeningElement(element) || ts.isJsxSelfClosingElement(element))
        ? byTag.get(element.tagName.getText(sourceFile))
        : undefined;
    results.push({
      stage: 'export',
      ...(tag ? { component: tag } : {}),
      status: 'fail',
      message: text,
      fix: tag
        ? `Check the props and content that a new ${tag} starts with (its starter in the component map) and the props the curation keeps.`
        : 'Check the component map and the curation: the sample screen is written from them.',
    });
  }

  const failed = (stage: CheckResult['stage'], component?: string) =>
    results.some(
      (r) =>
        r.status === 'fail' &&
        r.stage === stage &&
        (component === undefined || r.component === component),
    );
  for (const name of used) {
    if (failed('import', name)) continue;
    results.push({
      stage: 'import',
      component: name,
      status: 'pass',
      message: `${name} imports and type-checks as ${importText(map.components[name]?.import as ImportRef)}.`,
    });
  }
  if (!failed('export')) {
    results.push({
      stage: 'export',
      status: 'pass',
      message: `The sample screen (${used.length} components) exports to TSX that type-checks.`,
    });
  }
  if (!failed('stack')) {
    results.push({
      stage: 'stack',
      status: 'pass',
      message: 'The stack emitter writes a row and a column that type-check.',
    });
  }
  return results;
}

/** How a component is written as a tag, e.g. `Table.Tr`. */
function tagText(ref: ImportRef): string {
  return ref.member ? `${ref.name}.${ref.member}` : ref.name;
}

/** What to do about a TypeScript problem on an import. */
export function importFix(code: number, from: string, span: string, where: string): string {
  if (code === 2307) {
    return `Install '${from}' where the design system is, add a "paths" entry for it, or correct the module in ${where}.`;
  }
  if (code === 2305 || code === 2724 || code === 2614) {
    return `'${from}' has no export ${span}. Correct the name in ${where}, or the module it is imported from.`;
  }
  if (code === 1192 || code === 2613) {
    return `'${from}' has no default export. Import it as a named export in ${where}, or correct the module.`;
  }
  return `Correct the import from '${from}' in ${where}.`;
}
