import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { REPO_ROOT, TEMPLATES_DIR } from './paths.ts';
import { createWorkspace, removeWorkspace, templateFor } from './workspace.ts';

const cleanup: string[] = [];
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function temp(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'workspace-test-'));
  cleanup.push(dir);
  return dir;
}

describe('createWorkspace', () => {
  it('copies the template without node_modules and links the installed ones', async () => {
    const template = await temp();
    await mkdir(path.join(template, 'src'));
    await mkdir(path.join(template, 'node_modules/pkg'), { recursive: true });
    await mkdir(path.join(template, 'dist'));
    await writeFile(path.join(template, 'package.json'), '{}');
    await writeFile(path.join(template, 'src/Screen.tsx'), 'stub');
    await writeFile(path.join(template, 'node_modules/pkg/index.js'), 'x');

    const parent = await temp();
    const dir = await createWorkspace(template, parent);
    expect(path.dirname(dir)).toBe(parent);
    expect(readFileSync(path.join(dir, 'src/Screen.tsx'), 'utf8')).toBe('stub');
    expect(existsSync(path.join(dir, 'dist'))).toBe(false);
    expect(lstatSync(path.join(dir, 'node_modules')).isSymbolicLink()).toBe(true);
    expect(existsSync(path.join(dir, 'node_modules/pkg/index.js'))).toBe(true);

    await removeWorkspace(dir);
    expect(existsSync(dir)).toBe(false);
    expect(existsSync(path.join(template, 'node_modules/pkg/index.js'))).toBe(true);
  });

  it('says to install when the template has no node_modules', async () => {
    const template = await temp();
    await expect(createWorkspace(template, await temp())).rejects.toThrow('pnpm install');
  });
});

describe('templateFor', () => {
  it.each([
    { name: 'mantine', found: true },
    { name: 'shadcn', found: true },
    { name: 'unknown', found: false },
  ])('$name', ({ name, found }) => {
    expect(templateFor(name, TEMPLATES_DIR) !== undefined).toBe(found);
  });
});

describe('the shadcn template', () => {
  const adapter = path.join(REPO_ROOT, 'packages/adapter-shadcn/ui');
  const copy = path.join(TEMPLATES_DIR, 'shadcn/src/components/ui');

  it.each(readdirSync(adapter))('keeps %s equal to the adapter component', (file) => {
    expect(readFileSync(path.join(copy, file), 'utf8')).toBe(
      readFileSync(path.join(adapter, file), 'utf8'),
    );
  });
});
