import { openBrowser, runSteps } from '@screen-builder/screenshot';
import type { RunRecord } from '../run-record.ts';
import type { Task } from '../task.ts';
import { serveDirectory } from './static-server.ts';

/** Runs a task's behaviour checks in the built app. `undefined` when the task has none. */
export async function scoreBehaviour(dist: string, task: Task): Promise<RunRecord['behaviour']> {
  if (task.behaviour.length === 0) return undefined;
  const browser = await openBrowser();
  if (!browser.ok) throw new Error(browser.error);
  const server = await serveDirectory(dist);
  try {
    const failures: string[] = [];
    for (const { name, steps } of task.behaviour) {
      const result = await runSteps(browser.value, server.url, steps);
      if (!result.ok) failures.push(`${name}: ${result.error}`);
    }
    const total = task.behaviour.length;
    return { passed: total - failures.length, total, failures };
  } finally {
    await server.close();
    await browser.value.close();
  }
}
