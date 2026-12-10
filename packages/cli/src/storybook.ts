import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { err, type Result } from '@screen-builder/catalog';
import {
  parseIndex,
  readStorybook,
  type StorybookResult,
  storyFiles,
} from '@screen-builder/storybook-source';

/** Where `index.json` is inside a Storybook project folder, after `storybook build` or `storybook index`. */
export const INDEX_FILE = path.join('storybook-static', 'index.json');

/**
 * Reads a Storybook project: its built `index.json`, then the story files it lists (relative to the
 * project folder).
 */
export function loadStorybook(dir: string): Result<StorybookResult, string> {
  const indexPath = path.join(dir, INDEX_FILE);
  if (!existsSync(indexPath)) {
    return err(
      `No ${INDEX_FILE} in ${dir}. Run \`storybook build\` or \`storybook index -o ${INDEX_FILE}\` there first.`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(indexPath, 'utf8'));
  } catch (error) {
    return err(`${indexPath} is not valid JSON: ${(error as Error).message}`);
  }
  const index = parseIndex(json);
  if (!index.ok) return index;

  const files: Record<string, string> = {};
  for (const file of storyFiles(index.value)) {
    const full = path.join(dir, file);
    if (!existsSync(full)) return err(`index.json lists ${file}, but ${full} does not exist`);
    files[file] = readFileSync(full, 'utf8');
  }
  return readStorybook(index.value, files);
}
