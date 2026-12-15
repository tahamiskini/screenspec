import { type Catalog, err, ok, type Result } from '@screen-builder/catalog';
import type { SaveOptions, ScreensStore } from '@screen-builder/screens-store';
import {
  applyCommandChecked,
  type Command,
  checkShape,
  fillNodeIds,
  type Spec,
  type SpecIssue,
} from '@screen-builder/spec';
import { findCatalog } from './catalog-set.ts';
import { getScreen, type ToolError, validateSpec } from './tools.ts';

/** What a write that happened returns. */
export interface WriteResult {
  /** The screen's version now. Send it with the next write. */
  readonly version: string;
  /** What is still wrong with the screen. Always empty unless the write was a draft. */
  readonly issues: readonly SpecIssue[];
  /** Ids the server gave to added nodes that had none, in the order the nodes were added. */
  readonly createdIds?: readonly string[];
}

const REREAD = 'Call get_screen again for its latest version, then redo your change on top of it.';

/**
 * Saves a whole screen. Without `version` it creates the screen and refuses when one exists; with it,
 * it replaces the screen when the version is still the one on disk. Issues refuse the write unless `draft`.
 */
export async function saveScreen(
  store: ScreensStore,
  catalogs: readonly Catalog[],
  args: { name: string; spec: unknown; version?: string; draft?: boolean },
): Promise<Result<WriteResult, ToolError>> {
  const shape = checkShape(args.spec);
  if (shape.length > 0) {
    return err({
      code: 'invalid_shape',
      message: 'This is not a screen spec, so nothing was written. See issues.',
      issues: shape,
    });
  }
  const { issues } = validateSpec(catalogs, args.spec);
  if (issues.length > 0 && !args.draft) {
    return err(refusedForIssues(issues));
  }
  const options: SaveOptions =
    args.version === undefined ? { createOnly: true } : { expectedVersion: args.version };
  return finish(await store.save(args.name, args.spec, options));
}

/**
 * Changes part of a saved screen with edit commands, applied in order as one change. The first command
 * that can't apply stops the edit and nothing is written.
 */
export async function editScreen(
  store: ScreensStore,
  catalogs: readonly Catalog[],
  args: { name: string; version: string; commands: readonly Command[]; draft?: boolean },
): Promise<Result<WriteResult, ToolError>> {
  const loaded = await getScreen(store, args.name);
  if (!loaded.ok) {
    return loaded;
  }
  const { spec, version } = loaded.value;
  if (version !== args.version) {
    return err({
      code: 'conflict',
      message: `Screen "${args.name}" changed since version ${args.version} was read. ${REREAD}`,
      currentVersion: version,
    });
  }

  const { commands, createdIds } = fillNodeIds(spec, args.commands);
  const catalog = findCatalog(catalogs, `${spec.designSystem.name}@${spec.designSystem.version}`);
  let edited: Spec = spec;
  for (const [step, command] of commands.entries()) {
    const applied = applyCommandChecked(edited, command, catalog.ok ? catalog.value : undefined);
    if (!applied.ok) {
      return err({
        code: 'command_failed',
        message: `Command ${step} (${command.type}) can't be applied: ${applied.error} Nothing was written.`,
        step,
      });
    }
    edited = applied.value;
  }

  const { issues } = validateSpec(catalogs, edited);
  if (issues.length > 0 && !args.draft) {
    return err(refusedForIssues(issues));
  }
  const saved = await finish(await store.save(args.name, edited, { expectedVersion: version }));
  return saved.ok ? ok({ ...saved.value, ...(createdIds.length > 0 && { createdIds }) }) : saved;
}

function refusedForIssues(issues: readonly SpecIssue[]): ToolError {
  return {
    code: 'has_issues',
    message: `The screen has ${issues.length} issue${issues.length === 1 ? '' : 's'}, so nothing was written. Fix them, or pass draft: true to save it anyway.`,
    issues,
  };
}

/** The result of a store save as a tool result, with advice for a conflict. */
async function finish(
  saved: Awaited<ReturnType<ScreensStore['save']>>,
): Promise<Result<WriteResult, ToolError>> {
  if (saved.ok) {
    return ok({ version: saved.value.version, issues: saved.value.issues });
  }
  const { error } = saved;
  return err(
    error.code === 'conflict'
      ? {
          code: 'conflict',
          message: `${error.message} ${error.currentVersion === undefined ? '' : REREAD}`.trim(),
          ...(error.currentVersion !== undefined && { currentVersion: error.currentVersion }),
        }
      : error,
  );
}
