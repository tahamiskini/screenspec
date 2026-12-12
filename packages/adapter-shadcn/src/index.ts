import type { DesignSystemSource } from '@screen-builder/catalog';
import { extract, identify } from './adapter.ts';
import { curation } from './curation.ts';

export { entriesFor, extract, identify } from './adapter.ts';
export { curation } from './curation.ts';
export { moduleFor } from './module.ts';
export { shadcnStack } from './stack.ts';

/** shadcn/ui as a design system source for the CLI. */
export const shadcn: DesignSystemSource = { identify, extract, curation };
