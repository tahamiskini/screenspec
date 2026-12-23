import { execFile } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { scrubOutputLines } from '@screen-builder/adapter-generic';
import type { InstallOutput } from '../src/design-systems-api.ts';

/** What an installer is asked to install: the workspace package of one design system folder. */
export interface InstallRequest {
  /** The repository root, where pnpm runs. */
  readonly root: string;
  /** The workspace package name, e.g. `@screen-builder/design-system-acme`. */
  readonly packageName: string;
}

/** Installs a design system folder's dependencies. Injected, so tests don't run pnpm. */
export type Installer = (request: InstallRequest) => Promise<InstallOutput>;

/** Runs a program and returns its exit code and combined output. Injected into {@link createPnpmInstaller}. */
export type Exec = (
  file: string,
  args: readonly string[],
  options: {
    readonly cwd: string;
    readonly timeoutMs: number;
    /** Variables added to the environment. */
    readonly env?: Readonly<Record<string, string>>;
  },
) => Promise<{ readonly code: number; readonly output: string }>;

const INSTALL_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * The lines of pnpm output that are safe to show: credentials are scrubbed, lines that mention `_authToken`,
 * `_auth` or `_password` (an `.npmrc` setting echoed in an error) are removed, and only the last lines are kept.
 */
export function sanitizeOutput(text: string): string[] {
  return scrubOutputLines(text);
}

const run: Exec = (file, args, { cwd, timeoutMs, env }) =>
  new Promise((resolve) => {
    execFile(
      file,
      [...args],
      { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...env } },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
        resolve({
          code,
          output: `${stdout}\n${stderr}${error && code === 1 ? `\n${error.message}` : ''}`,
        });
      },
    );
  });

/**
 * An installer that runs `pnpm install --filter <package>` in the repository, as a child process with the
 * user's own environment and `.npmrc`, so private registries work as they do in the team's apps (ADR 34
 * decision 8). Nothing it prints is returned unless {@link sanitizeOutput} lets it through.
 *
 * pnpm 11 fails an install whose dependencies have build scripts nobody approved, and writes placeholders for
 * them into `pnpm-workspace.yaml`. Install scripts stay blocked (the wizard lists the packages that asked), so
 * the strict failure is turned off for this run and the policy file is put back as it was.
 */
export function createPnpmInstaller(
  exec: Exec = run,
  options: { readonly env?: Readonly<Record<string, string>> } = {},
): Installer {
  return async ({ root, packageName }) => {
    const workspaceFile = path.join(root, 'pnpm-workspace.yaml');
    const before = existsSync(workspaceFile) ? readFileSync(workspaceFile, 'utf8') : undefined;
    const { code, output } = await exec(
      'pnpm',
      [
        'install',
        '--filter',
        packageName,
        // The new folder has to be added to the lockfile, which pnpm refuses by default when CI is set
        '--no-frozen-lockfile',
        '--config.strict-dep-builds=false',
      ],
      { cwd: root, timeoutMs: INSTALL_TIMEOUT_MS, ...options },
    );
    if (before === undefined) rmSync(workspaceFile, { force: true });
    else if (existsSync(workspaceFile) && readFileSync(workspaceFile, 'utf8') !== before) {
      writeFileSync(workspaceFile, before);
    }
    return { ok: code === 0, lines: sanitizeOutput(output) };
  };
}
