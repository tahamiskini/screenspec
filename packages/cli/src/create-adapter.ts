import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { inspectLibrary, readPackageEntries } from '@screen-builder/adapter-generic/inspect';
import {
  type DesignSystemDraft,
  defaultRules,
  type InspectedExport,
  type OpenDecision,
  openDecisions,
  suggestParts,
} from '@screen-builder/adapter-generic/suggest';
import { DESIGN_SYSTEM_NAME, writeDesignSystemFolder } from '@screen-builder/adapter-generic/write';
import {
  type ComponentDef,
  type ComponentEntry,
  type DesignSystemFile,
  err,
  ok,
  type Result,
} from '@screen-builder/catalog';
import { listCatalogIds } from '@screen-builder/screens-store';
import { designSystemsFolder, regenerate } from './design-systems.ts';
import { pathFrom } from './paths.ts';

/** What `create-adapter` wrote and what is left for a person to decide. */
export interface CreatedAdapter {
  /** Absolute path of `design-systems/<name>`. */
  readonly dir: string;
  /** The library's package name. */
  readonly packageName: string;
  /** Names of the components written to `design-system.json`. */
  readonly components: readonly string[];
  /** Components left out because their props could not be read, with why. */
  readonly skipped: readonly { readonly name: string; readonly reason: string }[];
  readonly decisions: readonly OpenDecision[];
  /** Problems the inspection reported, e.g. React's types not found next to the library. */
  readonly problems: readonly string[];
  /** The files written, relative to `dir`. */
  readonly files: readonly string[];
}

/** What `create-adapter` needs. */
export interface CreateAdapterOptions {
  /** The repository root: `design-systems/` and `catalogs/` are in it. */
  readonly root: string;
  readonly catalogsDir: string;
  readonly name: string;
  /** The library's folder, absolute or relative to the working directory. */
  readonly folder: string;
}

/** The file name of the list of open decisions, next to `design-system.json`. */
export const TODO_FILE = 'TODO.md';

function importOf(entry: InspectedExport, packageName: string): ComponentEntry['import'] {
  return {
    ...(entry.module === packageName ? {} : { from: entry.module }),
    name: entry.name,
    ...(entry.kind === 'default' ? { kind: 'default' as const } : {}),
  };
}

/** The text of `TODO.md`: one line per decision the file leaves open, grouped by component. */
export function todoText(name: string, decisions: readonly OpenDecision[]): string {
  const lines = [
    `# ${name}: decisions still open`,
    '',
    'Written by `screen-builder create-adapter`. `design-system.json` exposes every readable prop of every',
    'component the library exports. Edit that file (or use the builder at /design-systems) to decide these,',
    'then delete this file.',
    '',
  ];
  if (decisions.length === 0) return `${lines.join('\n')}Nothing is open.\n`;
  const byComponent = new Map<string, OpenDecision[]>();
  for (const decision of decisions) {
    byComponent.set(decision.component, [...(byComponent.get(decision.component) ?? []), decision]);
  }
  for (const [component, items] of byComponent) {
    lines.push(`## ${component}`, '');
    for (const item of items) lines.push(`- [ ] ${item.kind}: ${item.message}`);
    lines.push('');
  }
  return `${lines.join('\n')}\n`.replace(/\n{3,}$/, '\n');
}

/**
 * Writes `design-systems/<name>/` for a library folder (ADR 34): `design-system.json` with every component
 * the library exports whose props could be read, `package.json`, `tsconfig.json`, the generated `props.ts`
 * and `components.ts`, and a `TODO.md` listing what the file leaves open. Runs no install and no extract.
 * Refuses a name that is not valid or is taken.
 */
export function createAdapter(options: CreateAdapterOptions): Result<CreatedAdapter, string> {
  const { root, catalogsDir, name } = options;
  if (!DESIGN_SYSTEM_NAME.test(name)) {
    return err(
      `"${name}" is not a usable name: start with a letter, then lower-case letters, digits and dashes (^[a-z][a-z0-9-]*$).`,
    );
  }
  const dir = path.join(designSystemsFolder(root), name);
  if (existsSync(dir)) return err(`design-systems/${name} already exists. Pick another name.`);
  if (listCatalogIds(catalogsDir).some((id) => id.startsWith(`${name}@`))) {
    return err(`There is already a design system named ${name} (a catalog in catalogs/).`);
  }
  const folder = path.resolve(options.folder);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    return err(`${folder} is not a folder.`);
  }

  let packageName: string;
  let inspection: ReturnType<typeof inspectLibrary>;
  try {
    packageName = readPackageEntries(folder).packageName;
    inspection = inspectLibrary(folder);
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }

  const providers = new Set(inspection.providers.map((provider) => provider.name));
  const candidates = inspection.exports.filter(
    (entry) => entry.valueKind === 'component' && !providers.has(entry.name),
  );
  const chosen = candidates.filter((entry) => entry.propsRead && entry.def);
  const skipped = candidates
    .filter((entry) => !entry.propsRead)
    .map((entry) => ({ name: entry.name, reason: entry.propsReason ?? 'props could not be read' }));
  if (chosen.length === 0) {
    return err(
      `No component with readable props in ${folder}.${inspection.problems.map((problem) => `\n${problem}`).join('')}`,
    );
  }

  const defs: Record<string, ComponentDef> = {};
  for (const entry of chosen) if (entry.def) defs[entry.name] = entry.def;
  const rules = defaultRules(Object.values(defs));
  const provider = inspection.providers.find((candidate) => candidate.kind === 'component');
  const file: DesignSystemFile = {
    source: { kind: 'folder', path: pathFrom(dir, folder, root) },
    components: chosen.map(
      (entry): ComponentEntry => ({
        name: entry.name,
        import: importOf(entry, packageName),
        ...(entry.def && 'children' in entry.def.props ? { preview: { text: entry.name } } : {}),
      }),
    ),
    curation: {
      props: {
        dropInheritedFrom: rules.dropInheritedFrom,
        keepInherited: [],
        dropMatching: rules.dropMatching,
      },
      overrides: {},
    },
    ...(provider || inspection.cssFiles.length > 0
      ? {
          theme: {
            ...(provider
              ? {
                  provider: {
                    import: {
                      ...(provider.module === packageName ? {} : { from: provider.module }),
                      name: provider.name,
                      ...(provider.importKind === 'default' ? { kind: 'default' as const } : {}),
                    },
                  },
                }
              : {}),
            ...(inspection.cssFiles.length > 0 ? { css: [...inspection.cssFiles] } : {}),
          },
        }
      : {}),
    spacing: { kind: 'flex' },
  };

  const draft: DesignSystemDraft = {
    file,
    defs,
    suggestedParts: suggestParts(
      inspection.exports
        .filter((entry) => entry.valueKind === 'component')
        .map((entry) => ({ name: entry.name, statics: entry.statics })),
    ).filter((part) => chosen.some((entry) => entry.name === part.owner)),
  };
  const decisions = openDecisions(draft);

  mkdirSync(dir, { recursive: true });
  writeDesignSystemFolder(dir, name, packageName, file);
  const generated = regenerate(dir);
  if (!generated.ok) return generated;
  writeFileSync(path.join(dir, TODO_FILE), todoText(name, decisions));

  return ok({
    dir,
    packageName,
    components: chosen.map((entry) => entry.name),
    skipped,
    decisions,
    problems: inspection.problems,
    files: ['design-system.json', 'package.json', 'tsconfig.json', ...generated.value, TODO_FILE],
  });
}

/** The lines `create-adapter` prints: what was written, what is open, and the commands to run next. */
export function formatCreated(name: string, created: CreatedAdapter, cwd: string): string[] {
  const shown = path.relative(cwd, created.dir) || created.dir;
  const lines = [
    `Wrote ${shown}/ (${created.files.join(', ')})`,
    `  ${created.components.length} components from ${created.packageName}: ${created.components.join(', ')}`,
  ];
  for (const skip of created.skipped) lines.push(`  left out ${skip.name}: ${skip.reason}`);
  for (const problem of created.problems) lines.push(`  warning: ${problem}`);
  lines.push(
    created.decisions.length > 0
      ? `  ${created.decisions.length} decisions are open: see ${shown}/${TODO_FILE}`
      : '  No decisions are open.',
    '',
    'Next:',
    '  pnpm install',
    `  pnpm cli extract --ds ${name}`,
    `  pnpm cli check --ds ${name}`,
  );
  return lines;
}
