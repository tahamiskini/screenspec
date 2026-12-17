/**
 * The shapes of the design-system routes of the dev API (`/api/design-systems`, ADR 34 decision 5), shared
 * by the dev server (`server/design-systems-api.ts`) and the wizard. Types only, so the browser bundle
 * imports nothing from them.
 */

import type {
  LibraryInspection,
  OpenDecision,
  PartSuggestion,
} from '@screen-builder/adapter-generic/suggest';
import type {
  Catalog,
  CheckResult,
  CurationReport,
  DesignSystemFile,
} from '@screen-builder/catalog';
import type { UpgradeReport } from '@screen-builder/cli/upgrade';

export type {
  AllowedValues,
  ComponentStates,
  DesignSystemDraft,
  ExportKind,
  InspectedExport,
  LibraryInspection,
  LocatedProviderCandidate,
  OpenDecision,
  PartSuggestion,
  ProviderCandidate,
  State,
} from '@screen-builder/adapter-generic/suggest';
export type { UpgradeReport } from '@screen-builder/cli/upgrade';

/**
 * Why a git operation failed (ADR 36 decision 4), as the `code` of a 422 from the git routes: git has no
 * credentials for the host, the host refused them, the repository wasn't found (or isn't visible to the
 * user), the tag doesn't exist or moved, the host can't be reached, the URL is refused, or something else.
 */
export type GitErrorCode =
  | 'git_no_credentials'
  | 'git_refused'
  | 'git_not_found'
  | 'git_unknown_ref'
  | 'git_tag_moved'
  | 'git_network'
  | 'git_invalid_url'
  | 'git_missing'
  | 'git_other';

/** The body of every error response. */
export interface DesignSystemsError {
  readonly code:
    | 'invalid_name'
    | 'invalid_json'
    | 'invalid_body'
    | 'invalid_file'
    | 'not_found'
    | 'name_taken'
    | 'not_a_library'
    | 'unsupported_source'
    | 'install_failed'
    | 'extract_failed'
    | GitErrorCode
    | 'forbidden'
    | 'method_not_allowed';
  readonly message: string;
}

/** Where a design system's components come from, for the list. */
export type SourceSummary =
  | { readonly kind: 'folder'; readonly path: string }
  | { readonly kind: 'npm'; readonly package: string; readonly version: string }
  /** `repository` is `host/owner/repo`, without credentials or `.git`: the list shows `git: <repository>@<ref>`. */
  | {
      readonly kind: 'git';
      readonly repository: string;
      readonly url: string;
      readonly ref: string;
      readonly commit: string;
    }
  /** A hand-written adapter: the catalog's own description of its source, e.g. `npm:<package>`. */
  | { readonly kind: 'catalog'; readonly label: string };

/** How a design system's catalog relates to what is installed now. */
export type SummaryStatus = 'current' | 'changed' | 'no-catalog' | 'error';

/** One row of the design systems list. `GET /api/design-systems` returns an array of these. */
export interface DesignSystemSummary {
  readonly name: string;
  /** Hand-written adapters: read-only. */
  readonly builtIn: boolean;
  readonly source: SourceSummary;
  /** The newest catalog's version. Absent when nothing was extracted yet. */
  readonly catalogVersion?: string;
  /** What is installed now: the folder's version hash or the installed npm version. Absent for built-ins. */
  readonly installedVersion?: string;
  /** Components in the newest catalog. */
  readonly components: number;
  /** True when `installedVersion` and `catalogVersion` differ. */
  readonly changed: boolean;
  readonly status: SummaryStatus;
  /** Why the status is `error`, or what is missing. */
  readonly message?: string;
}

/** `POST /api/design-systems/link`: points at a library folder. Writes nothing. */
export interface LinkRequest {
  readonly name: string;
  /** Absolute, `~/...`, or relative to the repository root. */
  readonly path: string;
}

export interface LinkResponse {
  readonly packageName: string;
  /** The `version` in the library's package.json. */
  readonly version: string;
  /** The version the catalog would be pinned to: `version`, a dash and a hash of the type files. */
  readonly catalogVersion: string;
  /** The folder as an absolute path. */
  readonly folder: string;
  /** The path to write in `design-system.json` (`source.path`): relative to the design system's folder. */
  readonly sourcePath: string;
  /** The `exports` keys of package.json (`.`, `./avatar`, ...). */
  readonly exportKeys: readonly string[];
  /**
   * The file each module specifier (`orbit-ui`, `orbit-ui/avatar`, `orbit-ui/styles.css`) runs from, as an
   * absolute path. The wizard's live preview imports them through the dev server.
   */
  readonly moduleFiles: Readonly<Record<string, string>>;
  /** The first entry point's type file or source, relative to the library folder. */
  readonly typesEntry?: string;
  /** Whether the folder looks like it has a Storybook. */
  readonly hasStorybook: boolean;
  /** For a git clone: what `source` of `design-system.json` records (`GitSource`). */
  readonly git?: { readonly url: string; readonly ref: string; readonly commit: string };
}

/** `POST /api/design-systems/git/tags`: the tags of a repository, newest first, from `git ls-remote`. Writes nothing. */
export interface GitTagsRequest {
  /** `https://…`, `ssh://…` or `git@host:owner/repo.git`. A URL with a user name or token is refused. */
  readonly url: string;
}

export interface GitTagsResponse {
  readonly tags: readonly string[];
}

/**
 * `POST /api/design-systems/git/clone`: clones the repository at a tag (shallow) into
 * `.screen-builder/sources/<name>/`, installs the library's runtime dependencies there, and answers as
 * `link` does for a folder, so the rest of the wizard is unchanged. For a design system that already
 * exists, the clone goes to `.screen-builder/sources/<name>.next/` and the saved one is untouched until the
 * new file is written (`staged`).
 */
export interface GitCloneRequest {
  readonly name: string;
  readonly url: string;
  readonly tag: string;
}

export interface GitCloneResponse extends LinkResponse {
  /** The full SHA the tag pointed at. */
  readonly commit: string;
  /** True when the clone waits beside the saved one, for an upgrade the person hasn't accepted yet. */
  readonly staged: boolean;
  /** What installing the clone's dependencies printed, with anything that could hold credentials removed. */
  readonly install: InstallOutput;
  readonly git: { readonly url: string; readonly ref: string; readonly commit: string };
}

/** `POST /api/design-systems/inspect`: reads the library's exports and props. Writes nothing. */
export interface InspectRequest {
  readonly name: string;
  readonly path: string;
  /** A Storybook project folder (with `storybook-static/index.json`) for sample props and values. */
  readonly storybookDir?: string;
}

export type InspectResponse = LibraryInspection;

/** What the wizard knows that the draft's open decisions depend on. */
export interface DraftDecisions {
  /** Props the person switched on or off, per component. */
  readonly decidedProps?: Readonly<Record<string, readonly string[]>>;
  /** Suggested parts the person rejected, per owner. */
  readonly rejectedParts?: Readonly<Record<string, readonly string[]>>;
  /** The parts the inspection suggested. */
  readonly suggestedParts?: readonly PartSuggestion[];
}

/** `POST /api/design-systems/draft`: builds the catalog the file would give, in memory. Writes nothing. */
export interface DraftRequest {
  readonly name: string;
  readonly file: DesignSystemFile;
  readonly decisions?: DraftDecisions;
}

export interface DraftResponse {
  readonly catalog: Catalog;
  /** Props dropped by reason, and curation rules that matched nothing. */
  readonly report: CurationReport;
  readonly openDecisions: readonly OpenDecision[];
  /** Open decisions per chosen component, zero included. */
  readonly openDecisionCounts: Readonly<Record<string, number>>;
}

/** `POST /api/design-systems/check`: the check kit's results for the draft. Writes nothing. */
export interface CheckRequest {
  readonly name: string;
  readonly file: DesignSystemFile;
}

export interface CheckResponse {
  /** Everything but the `render` stage, which only the browser can check. */
  readonly results: readonly CheckResult[];
  /** Whether any result is a failure. */
  readonly failed: boolean;
}

/** `PUT /api/design-systems/<name>`: writes the folder and the catalog. */
export interface SaveRequest {
  readonly file: DesignSystemFile;
}

/** What `pnpm install` printed, with lines that could hold credentials removed. */
export interface InstallOutput {
  readonly ok: boolean;
  readonly lines: readonly string[];
}

export interface SaveResponse {
  /** The catalog written, e.g. `orbit-ui@0.4.0-1a2b3c4d`. */
  readonly catalogId: string;
  /** False when the folder existed and was updated. */
  readonly created: boolean;
  /** The check kit's results for the saved folder. A failure does not undo the save. */
  readonly results: readonly CheckResult[];
  readonly failed: boolean;
  readonly install: InstallOutput;
  /** Always true: a running MCP server and Vite server need a restart to see a new design system. */
  readonly restartNeeded: true;
}

/** `GET /api/design-systems/<name>`: a saved design system, for the edit page. */
export interface DesignSystemDetail {
  readonly name: string;
  readonly file: DesignSystemFile;
  /** The library's package name, when the folder can be read. */
  readonly packageName?: string;
  /** The library folder as an absolute path, for a folder source. */
  readonly libraryFolder?: string;
  /** Whether a hand-written `frame.tsx` or `adapter.ts` is in the folder. */
  readonly hasFrame: boolean;
  readonly hasAdapter: boolean;
  readonly installedVersion?: string;
  readonly catalogVersion?: string;
  readonly status: SummaryStatus;
  readonly message?: string;
}

/** `POST /api/design-systems/<name>/diff`: what extracting again would change. Writes nothing. */
export interface DiffRequest {
  /** The file being edited. Absent means the saved one. */
  readonly file?: DesignSystemFile;
}

export interface DiffResponse {
  /** The catalog now in `catalogs/`, e.g. `orbit-ui@0.4.0-1a2b3c4d`. */
  readonly before: string;
  /** The catalog a new extraction gives. */
  readonly after: string;
  readonly report: UpgradeReport;
  /** The same report as the CLI's `diff` prints it, line by line. */
  readonly lines: readonly string[];
}
