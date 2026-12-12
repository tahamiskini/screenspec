import type { DesignSystemSource } from '@screen-builder/catalog';
import { extract, identify } from './adapter.ts';
import { curation } from './curation.ts';

export { entriesFor, extract, identify } from './adapter.ts';
export { curation } from './curation.ts';
export { mantineStack } from './stack.ts';

/** Mantine as a design system source for the CLI. */
export const mantine: DesignSystemSource = { identify, extract, curation };
