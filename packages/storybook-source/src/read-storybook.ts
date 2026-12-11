import { err, type Literal, ok, type Result } from '@screen-builder/catalog';
import type { IndexStory } from './index-json.ts';
import { parseStoryFile, type Skipped } from './story-file.ts';

/** One component as documented in Storybook, with its own stories or as a subcomponent. */
export interface StorybookComponent {
  /** Catalog name: "Button", or "CardSection" for `Card.Section`. */
  readonly name: string;
  /** The component as written in the story file, e.g. "Card.Section". */
  readonly symbol: string;
  /** The title without its last segment: "Inputs" for "Inputs/Button". Absent for a one-level title. */
  readonly category?: string;
  readonly description?: string;
  /** Id of the component's first story. */
  readonly story: string;
  /** Story files the component was read from. */
  readonly files: readonly string[];
  readonly examples: readonly StoryExample[];
}

/** One story's args: the file's shared args with the story's own on top. */
export interface StoryExample {
  /** Display name, e.g. "Full Width". */
  readonly name: string;
  /** Story id, e.g. "buttons-button--full-width". */
  readonly story: string;
  /** Plain values only. Whether an arg is a prop or a slot is decided against the catalog later. */
  readonly args: Readonly<Record<string, Literal>>;
}

export interface StorybookResult {
  /** Components in the order their first story appears in the index. */
  readonly components: readonly StorybookComponent[];
  /** Everything left out because it couldn't be read statically. */
  readonly skipped: readonly Skipped[];
}

/**
 * Turns a Storybook's stories into components with categories, descriptions and examples.
 * `files` maps each story's `importPath` to the file's text; see `storyFiles`.
 */
export function readStorybook(
  stories: readonly IndexStory[],
  files: Readonly<Record<string, string>>,
): Result<StorybookResult, string> {
  const byFile = new Map<string, IndexStory[]>();
  for (const story of stories) {
    byFile.set(story.importPath, [...(byFile.get(story.importPath) ?? []), story]);
  }

  const components = new Map<string, Mutable<StorybookComponent>>();
  const skipped: Skipped[] = [];

  for (const [file, fileStories] of byFile) {
    const source = files[file];
    if (source === undefined) return err(`Story file not provided: ${file}`);

    const parsed = parseStoryFile(
      file,
      source,
      fileStories.map((story) => story.exportName),
    );
    skipped.push(...parsed.skipped);
    if (!parsed.component || !parsed.symbol) continue;

    const first = fileStories[0];
    if (!first) continue;
    const examples = fileStories.flatMap((story) => {
      const own = parsed.stories[story.exportName];
      return own ? [{ name: story.name, story: story.id, args: { ...parsed.args, ...own } }] : [];
    });

    const category = categoryOf(first.title);
    const add = (entry: Mutable<StorybookComponent>) => {
      const existing = components.get(entry.name);
      if (!existing) {
        components.set(entry.name, entry);
        return;
      }
      existing.files = [...existing.files, ...entry.files];
      existing.examples = [...existing.examples, ...entry.examples];
      if (existing.description === undefined && entry.description !== undefined) {
        existing.description = entry.description;
      }
    };
    add({
      name: parsed.component,
      symbol: parsed.symbol,
      ...(category !== undefined ? { category } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description } : {}),
      story: first.id,
      files: [file],
      examples,
    });
    // Parts are documented on their parent's page: same category and story, no examples of their own
    for (const part of parsed.subcomponents) {
      add({
        ...part,
        ...(category !== undefined ? { category } : {}),
        story: first.id,
        files: [file],
        examples: [],
      });
    }
  }

  return ok({ components: [...components.values()], skipped });
}

/** "Inputs" for "Inputs/Button", "Forms/Inputs" for "Forms/Inputs/TextInput". */
export function categoryOf(title: string): string | undefined {
  const segments = title.split('/').map((segment) => segment.trim());
  return segments.length > 1 ? segments.slice(0, -1).join('/') : undefined;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
