import type { StarterContent } from './component-map.ts';
import type { ComponentOverride } from './curation.ts';
import type { InlineRule, Literal } from './ir.ts';

/**
 * The contents of `design-systems/<name>/design-system.json`: everything a person decides when adding a
 * design system, as data (ADR 34). The folder name is the design system's name.
 */
export interface DesignSystemFile {
  /**
   * Whether the builder offers the design system for new screens. Defaults to true; false for test
   * fixtures. A saved screen that uses it still opens, and the CLI and the check kit still see it.
   */
  readonly listed?: boolean;
  /** Where the component library comes from. */
  readonly source: FolderSource | NpmSource | GitSource;
  /** The components designers get, in display order. */
  readonly components: readonly ComponentEntry[];
  /** Which props are editable, and the per-component exceptions. */
  readonly curation: CurationFile;
  /** The provider and styles the canvas needs. Absent when the library needs neither. */
  readonly theme?: ThemeFile;
  /** How the built-in `@stack` is written. */
  readonly spacing: SpacingFile;
}

/** A library in a local folder. */
export interface FolderSource {
  readonly kind: 'folder';
  /** Relative to the design-system folder, or absolute. */
  readonly path: string;
}

/** A library installed from npm at an exact version. */
export interface NpmSource {
  readonly kind: 'npm';
  readonly package: string;
  readonly version: string;
}

/**
 * A library in a git repository, cloned at a tag into `.screen-builder/sources/<name>/` (ADR 36 decision 4)
 * and used like a folder from there. The URL never holds a user name or token: git's own credential helper
 * or SSH agent sign in.
 */
export interface GitSource {
  readonly kind: 'git';
  /** `https://host/owner/repo.git`, `ssh://git@host/owner/repo.git` or `git@host:owner/repo.git`. */
  readonly url: string;
  /** The tag the clone was made at, e.g. `v1.2.0`. */
  readonly ref: string;
  /** The full SHA the tag pointed at when it was cloned. A tag that moves is refused. */
  readonly commit: string;
}

/** How a component is imported. `from` defaults to the library's package name. */
export interface ImportSpec {
  readonly from?: string;
  /** The export name, or the local name for a default import. */
  readonly name: string;
  /** `Section` for `Card.Section`. */
  readonly member?: string;
  /** Absent means `named`. */
  readonly kind?: 'named' | 'default';
}

/** One component of the library that designers can use. */
export interface ComponentEntry {
  /** The catalog name, e.g. `Button` or `CardSection`. */
  readonly name: string;
  readonly import: ImportSpec;
  /** Group shown in the builder. */
  readonly category?: string;
  /** Whether the component flows inline (a button) rather than taking a full row, or unless which boolean prop is on. */
  readonly inline?: boolean | InlineRule;
  /**
   * Sample props and text for the component list. `false` for a component that only makes sense inside
   * another one. These only decide how the list looks; which props are editable is the curation's job.
   */
  readonly preview?:
    | { readonly props?: Readonly<Record<string, Literal>>; readonly text?: string }
    | false;
  /**
   * Names of other entries that only make sense inside this one. They get `preview: false` and are allowed
   * only inside this component, unless the curation overrides say otherwise.
   */
  readonly parts?: readonly string[];
  /** What a newly added component starts with. */
  readonly starter?: StarterContent;
  /**
   * Draw it in the canvas without the wrapper that carries selection and drag (the handlers go on the
   * component itself, which must pass `ref` and DOM props on). For a component whose styles depend on where
   * it sits in the DOM, such as a card part styled `:last-child`.
   */
  readonly bare?: boolean;
}

/** A `Curation` without the component list, which is {@link DesignSystemFile.components}. */
export interface CurationFile {
  readonly props: {
    readonly dropInheritedFrom: readonly string[];
    readonly keepInherited: readonly string[];
    /** Globs on prop names: `*` matches any run of characters, `?` one character, the rest is literal. */
    readonly dropMatching: readonly string[];
  };
  readonly overrides: Readonly<Record<string, ComponentOverride>>;
}

/** The provider and CSS the canvas frame needs. */
export interface ThemeFile {
  readonly provider?: {
    readonly import: ImportSpec;
    readonly props?: Readonly<Record<string, Literal>>;
  };
  /** Module specifiers of CSS files, e.g. `kite-ui/styles.css`. */
  readonly css?: readonly string[];
}

/** How the built-in `@stack` is written in this design system. */
export type SpacingFile =
  | { readonly kind: 'flex' }
  | {
      readonly kind: 'component';
      readonly import: ImportSpec;
      /** The prop that takes the gap. In px, unless `gapUnit` says what one unit is. */
      readonly gap: string;
      /**
       * Pixels in one unit of the gap prop, for a library whose spacing is a multiple of a theme unit (MUI's
       * `Stack spacing={2}` is 16px because the theme's unit is 8px). The export writes `gap / gapUnit`
       * (4px is `0.5`). Absent: the prop takes px.
       */
      readonly gapUnit?: number;
      /** The prop that takes the direction, when the component has one. */
      readonly direction?: {
        readonly prop: string;
        readonly row: string;
        readonly column: string;
      };
    };
