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
  /** A short hash of the file's bytes. Send it back with a write to detect changes made since. */
  readonly version: string;
}

export interface SavedScreen {
  readonly name: string;
  readonly spec: Spec;
  /** A short hash of the file's bytes, as in {@link ScreenSummary.version}. */
  readonly version: string;
  /** Problems found when it was loaded. A screen with issues still loads (drafts are allowed). */
  readonly issues: readonly SpecIssue[];
}

export type StoreError =
  | { readonly code: 'invalid_name'; readonly message: string }
  | { readonly code: 'not_found'; readonly message: string }
  | { readonly code: 'invalid_json'; readonly message: string }
  /** The file is not what the writer last read (or exists when it should not): read it again. */
  | {
      readonly code: 'conflict';
      readonly message: string;
      /** The version on disk now, when there is a file. */
      readonly currentVersion?: string;
    }
  /** Another program held the screen too long. Nothing was written: try again. */
  | { readonly code: 'busy'; readonly message: string }
  /** The file or body isn't a spec at all, so it can't be loaded or saved. */
  | {
      readonly code: 'invalid_shape';
      readonly message: string;
      readonly issues: readonly SpecIssue[];
    };

/** Conditions a save checks against the file on disk before it writes. */
export interface SaveOptions {
  /** Write only when the stored file still has this version; otherwise (or when there is none) `conflict`. */
  readonly expectedVersion?: string | undefined;
  /** Write only when there is no file yet; otherwise `conflict`. */
  readonly createOnly?: boolean | undefined;
}

/** What a successful save returns. */
export interface SaveResult {
  readonly issues: readonly SpecIssue[];
  /** The version of the file just written. */
  readonly version: string;
}

/** Reads, writes and lists saved screens. */
export interface ScreensStore {
  list(): Promise<ScreenSummary[]>;
  load(name: string): Promise<Result<SavedScreen, StoreError>>;
  /**
   * Saves after a shape check and the checks in `options`. Catalog issues are returned but don't block the
   * save. Without options it overwrites.
   */
  save(name: string, spec: unknown, options?: SaveOptions): Promise<Result<SaveResult, StoreError>>;
}

/** Checks a spec. The MCP server and builder pass `validate` with their catalog. */
export type Validator = (spec: unknown) => SpecIssue[];
