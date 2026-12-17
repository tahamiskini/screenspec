import { execFile } from 'node:child_process';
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
  options: { readonly cwd: string; readonly timeoutMs: number },
) => Promise<{ readonly code: number; readonly output: string }>;

const MAX_LINES = 60;
const INSTALL_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * The lines of pnpm output that are safe to show: lines that mention `_authToken`, `_auth` or `_password`
 * (an `.npmrc` setting echoed in an error) are removed, and only the last lines are kept.
 */
export function sanitizeOutput(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== '' && !/_auth|_password/i.test(line))
    .slice(-MAX_LINES);
}

const run: Exec = (file, args, { cwd, timeoutMs }) =>
  new Promise((resolve) => {
    execFile(
      file,
      [...args],
      { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, env: process.env },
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
 */
export function createPnpmInstaller(exec: Exec = run): Installer {
  return async ({ root, packageName }) => {
    const { code, output } = await exec('pnpm', ['install', '--filter', packageName], {
      cwd: root,
      timeoutMs: INSTALL_TIMEOUT_MS,
    });
    return { ok: code === 0, lines: sanitizeOutput(output) };
  };
}
