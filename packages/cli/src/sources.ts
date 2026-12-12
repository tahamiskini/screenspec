import path from 'node:path';
import { mantine } from '@screen-builder/adapter-mantine';
import { shadcn } from '@screen-builder/adapter-shadcn';
import type { DesignSystemSource } from '@screen-builder/catalog';

const REPO_ROOT = path.join(import.meta.dirname, '../../..');

/** A design system the CLI knows, with its default Storybook. */
export interface RegisteredSource {
  readonly source: DesignSystemSource;
  /** Absolute path of the Storybook project that documents it, if any. `--storybook` overrides it. */
  readonly storybook?: string;
}

/** Registered design systems. Adding one means adding an entry here. */
export const SOURCES: Readonly<Record<string, RegisteredSource>> = {
  mantine: { source: mantine, storybook: path.join(REPO_ROOT, 'apps/storybook') },
  shadcn: { source: shadcn },
};
