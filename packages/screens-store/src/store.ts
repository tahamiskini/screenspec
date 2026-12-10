import type { Result } from '@screen-builder/catalog';
import type { Spec, SpecIssue } from '@screen-builder/spec';

/** Allowed screen names. Keeps file paths inside the screens folder. */
export const SCREEN_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** One line of the screen list. */
export interface ScreenSummary {
  /** File name without `.screen.json`, e.g. "login". */
  readonly name: string;
  /** The spec's own `name`, e.g. "Login". */
  readonly title: string;
  /** The layout id, e.g. "single-column". */
  readonly layout: string;
  readonly designSystem: Spec['designSystem'];
  readonly issueCount: number;
}

export interface SavedScreen {
  readonly name: string;
  readonly spec: Spec;
  /** Problems found when it was loaded. A screen with issues still loads (drafts are allowed). */
  readonly issues: readonly SpecIssue[];
}

export type StoreError =
  | { readonly code: 'invalid_name'; readonly message: string }
  | { readonly code: 'not_found'; readonly message: string }
  | { readonly code: 'invalid_json'; readonly message: string }
  /** The file or body isn't a spec at all, so it can't be loaded or saved. */
  | {
      readonly code: 'invalid_shape';
      readonly message: string;
      readonly issues: readonly SpecIssue[];
    };

/** Reads, writes and lists saved screens. */
export interface ScreensStore {
  list(): Promise<ScreenSummary[]>;
  load(name: string): Promise<Result<SavedScreen, StoreError>>;
  /** Saves after a shape check. Catalog issues are returned but don't block the save. */
  save(
    name: string,
    spec: unknown,
  ): Promise<Result<{ readonly issues: readonly SpecIssue[] }, StoreError>>;
}

/** Checks a spec. The MCP server and builder pass `validate` with their catalog. */
export type Validator = (spec: unknown) => SpecIssue[];
