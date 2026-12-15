import { execFile } from 'node:child_process';
import type { BuildOutcome } from '../types.ts';

/** The result of one `npm run <script>`. */
export interface ScriptResult {
  readonly ok: boolean;
  /** Combined output, for the build log. */
  readonly log: string;
}

const LIMIT_MS = 5 * 60_000;

/** Runs an npm script of the project in `cwd` and waits for it. Never throws: a failure is a result. */
export function runScript(cwd: string, script: string): Promise<ScriptResult> {
  return new Promise((resolve) => {
    execFile(
      'npm',
      ['run', script],
      { cwd, timeout: LIMIT_MS, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, CI: '1' } },
      (error, stdout, stderr) => {
        const log = `$ npm run ${script}\n${stdout}${stderr}${error && !stdout && !stderr ? `${error.message}\n` : ''}`;
        resolve({ ok: error === null, log });
      },
    );
  });
}

/** What the runner checks itself after the agent: `typecheck` and `build`, with their logs. */
export async function checkProject(cwd: string): Promise<{
  readonly outcome: BuildOutcome;
  readonly typecheckLog: string;
  readonly buildLog: string;
}> {
  const typecheck = await runScript(cwd, 'typecheck');
  const build = await runScript(cwd, 'build');
  return {
    outcome: { typecheck: typecheck.ok, build: build.ok },
    typecheckLog: typecheck.log,
    buildLog: build.log,
  };
}
