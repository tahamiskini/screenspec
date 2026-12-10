import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';

/** The `index.json` format versions this package reads. */
export const SUPPORTED_INDEX_VERSIONS: readonly number[] = [5];

/** One story listed in a built Storybook's `index.json`. Docs entries are left out. */
export interface IndexStory {
  /** Story id, e.g. "buttons-button--primary". */
  readonly id: string;
  /** Sidebar path, e.g. "Buttons/Button". */
  readonly title: string;
  /** Display name, e.g. "Primary". */
  readonly name: string;
  /** Story file, relative to the Storybook project, e.g. "./src/Button.stories.tsx". */
  readonly importPath: string;
  /** Named export that defines the story, e.g. "Primary". */
  readonly exportName: string;
  readonly tags: readonly string[];
}

const IndexSchema = z.object({
  v: z.number(),
  entries: z.record(
    z.string(),
    z.looseObject({
      id: z.string(),
      title: z.string(),
      name: z.string(),
      importPath: z.string(),
      type: z.string(),
      exportName: z.string().optional(),
      tags: z.array(z.string()).optional(),
    }),
  ),
});

/** Checks a parsed `index.json` and returns its stories in file order. */
export function parseIndex(json: unknown): Result<IndexStory[], string> {
  const parsed = IndexSchema.safeParse(json);
  if (!parsed.success) {
    return err(`index.json is not a Storybook index: ${z.prettifyError(parsed.error)}`);
  }
  const { v, entries } = parsed.data;
  if (!SUPPORTED_INDEX_VERSIONS.includes(v)) {
    return err(
      `index.json has format version ${v}; supported: ${SUPPORTED_INDEX_VERSIONS.join(', ')}`,
    );
  }
  const stories: IndexStory[] = [];
  for (const entry of Object.values(entries)) {
    if (entry.type !== 'story') continue;
    if (entry.exportName === undefined) {
      return err(`index.json story "${entry.id}" has no exportName`);
    }
    stories.push({
      id: entry.id,
      title: entry.title,
      name: entry.name,
      importPath: entry.importPath,
      exportName: entry.exportName,
      tags: entry.tags ?? [],
    });
  }
  return ok(stories);
}

/** The story files to read, each once, in index order. */
export function storyFiles(stories: readonly IndexStory[]): string[] {
  return [...new Set(stories.map((story) => story.importPath))];
}
