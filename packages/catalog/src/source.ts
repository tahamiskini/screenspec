import type { Curation } from './curation.ts';
import type { ComponentDef, DesignSystemId } from './ir.ts';

/** What the CLI needs from a design system adapter. */
export interface DesignSystemSource {
  identify(): DesignSystemId;
  /** Reads the given components with every prop, nothing dropped. */
  extract(components: readonly string[]): ComponentDef[];
  readonly curation: Curation;
}
