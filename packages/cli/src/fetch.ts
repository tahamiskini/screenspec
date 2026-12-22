import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import {
  cloneFolder,
  describeGitUrl,
  fetchHint,
  libraryFolder,
  stagedCloneFolder,
} from '@screen-builder/adapter-generic';
import {
  cloneAt,
  type GitOptions,
  installCloneDependencies,
} from '@screen-builder/adapter-generic/git';
import { err, ok, type Result } from '@screen-builder/catalog';
import { findDesignSystems } from './design-systems.ts';

/** What `fetch` did for one design system. */
export interface FetchOutcome {
  readonly name: string;
  /** `present`: the clone was already at the recorded commit. `cloned`: it was fetched now. `failed`: see `message`. */
  readonly status: 'present' | 'cloned' | 'failed';
  readonly message: string;
}

/** Options of {@link fetchGitSources}. */
export interface FetchOptions extends GitOptions {
  /** Only this design system. Default: every one with a git source. */
  readonly ds?: string;
  /** Installs the clone's dependencies. Default: `pnpm install` inside the clone. Injected in tests. */
  readonly install?: typeof installCloneDependencies;
}

/**
 * Clones every git source of `<root>/design-systems` at its recorded commit into
 * `.screen-builder/sources/<name>/` (gitignored, so a fresh checkout doesn't have them): the tag is fetched
 * and its commit must equal the one in `design-system.json`; a tag that moved is refused. A clone that is
 * already at the recorded commit is left alone. Fails for an unknown design system or one that isn't a
 * git source; every other problem is an outcome with its message.
 */
export async function fetchGitSources(
  root: string,
  options: FetchOptions = {},
): Promise<Result<FetchOutcome[], string>> {
  const found = findDesignSystems(root);
  const names = options.ds ? [options.ds] : Object.keys(found);
  const outcomes: FetchOutcome[] = [];
  for (const name of names) {
    const entry = found[name];
    if (!entry) return err(`There is no design-systems/${name}/design-system.json in ${root}.`);
    if (!entry.file.ok) {
      if (options.ds) return err(entry.file.error);
      continue;
    }
    const { source } = entry.file.value;
    if (source.kind === 'npm') {
      // pnpm installs an npm source with the rest of the workspace; there is nothing for fetch to clone
      const where = `npm ${source.package}@${source.version}`;
      outcomes.push(
        existsSync(path.join(entry.dir, 'node_modules', source.package, 'package.json'))
          ? { name, status: 'present', message: `${name}: ${where} is installed.` }
          : {
              name,
              status: 'failed',
              message: `${name}: ${where} is not installed: run \`pnpm install\`. (fetch has nothing to clone for an npm source.)`,
            },
      );
      continue;
    }
    if (source.kind !== 'git') {
      if (options.ds) return err(`${name} is not a git source: there is nothing to fetch.`);
      continue;
    }
    const where = `${describeGitUrl(source.url)}@${source.ref}`;
    try {
      libraryFolder(entry.dir, entry.file.value);
      outcomes.push({ name, status: 'present', message: `${name}: ${where} is already cloned.` });
      continue;
    } catch {
      // missing or at another commit: fetch it below
    }
    const target = cloneFolder(entry.dir);
    const cloned = await cloneAt(source.url, source.ref, target, {
      expectCommit: source.commit,
      ...(options.env ? { env: options.env } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    });
    if (!cloned.ok) {
      outcomes.push({
        name,
        status: 'failed',
        message: `${name}: ${where}: ${cloned.error.message}`,
      });
      continue;
    }
    // A staged upgrade clone from before the fetch is stale now
    rmSync(stagedCloneFolder(entry.dir), { recursive: true, force: true });
    const installed = await (options.install ?? installCloneDependencies)(target);
    outcomes.push(
      installed.ok
        ? {
            name,
            status: 'cloned',
            message: `${name}: cloned ${where} at ${source.commit.slice(0, 8)}.`,
          }
        : {
            name,
            status: 'failed',
            message: `${name}: cloned ${where}, but installing its dependencies failed:\n${installed.lines.map((line) => `  ${line}`).join('\n')}\n  Fix it, then ${fetchHint(name)} again.`,
          },
    );
  }
  return ok(outcomes);
}
