import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { captureUrl, openBrowser } from '@screen-builder/screenshot';
import { checkProject } from './checks.ts';
import type { LoadedScreen } from './run-one.ts';
import { serveDirectory } from './static-server.ts';
import { VISUAL_WIDTH } from './visual.ts';
import { createWorkspace, removeWorkspace, templateFor } from './workspace.ts';

/** Builds a task's `Reference.tsx` and photographs it. Throws when it can't: the task has no target then. */
async function photographReference(screen: LoadedScreen, reference: string): Promise<Uint8Array> {
  const template = templateFor(screen.spec.designSystem.name);
  if (!template) throw new Error(`No template for ${screen.spec.designSystem.name}`);
  const workspace = await createWorkspace(template);
  try {
    await writeFile(path.join(workspace, 'src/Screen.tsx'), reference);
    const checks = await checkProject(workspace);
    if (!checks.outcome.typecheck || !checks.outcome.build) {
      throw new Error(
        `The reference of ${screen.name} does not build:\n${checks.typecheckLog}\n${checks.buildLog}`,
      );
    }
    const browser = await openBrowser();
    if (!browser.ok) throw new Error(browser.error);
    const server = await serveDirectory(path.join(workspace, 'dist'));
    try {
      const picture = await captureUrl(browser.value, server.url, VISUAL_WIDTH);
      if (!picture.ok) throw new Error(picture.error);
      return picture.value;
    } finally {
      await server.close();
      await browser.value.close();
    }
  } finally {
    await removeWorkspace(workspace);
  }
}

/** The screens, with a picture to compare with for each one whose task names its reference as the target. */
export async function withTargets(
  screens: ReadonlyMap<string, LoadedScreen>,
): Promise<Map<string, LoadedScreen>> {
  const result = new Map<string, LoadedScreen>();
  for (const [name, screen] of screens) {
    const { target, reference } = screen.task;
    result.set(
      name,
      target === 'reference' && reference !== undefined
        ? { ...screen, target: await photographReference(screen, reference) }
        : screen,
    );
  }
  return result;
}
