import {
  type DesignSystemDraft,
  openDecisionCounts,
} from '@screen-builder/adapter-generic/suggest';
import { useReducer } from 'react';
import type { LibraryInspection, LinkResponse, NpmInstallResponse } from '../design-systems-api.ts';
import {
  buildDraft,
  type DraftChoices,
  defaultSelection,
  type PropRow,
  type SpacingChoice,
  spacingCandidates,
  type ThemeChoice,
  toDraft,
} from './draft-file.ts';

/** The six steps, with what the rail says under each name. */
export const STEPS = [
  { title: 'Find your library', hint: 'Folder, git or npm' },
  { title: 'Theme and styles', hint: 'Provider and CSS' },
  { title: 'Pick components', hint: 'What designers get' },
  { title: 'Props', hint: 'What designers can set' },
  { title: 'Spacing', hint: 'Rows and columns' },
  { title: 'Check and save', hint: 'Run the checks' },
] as const;

/** A design system's name, as the API accepts it. */
export const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

/** What reading the folder found, and the name and path it was read for. */
export interface Found {
  /** For an npm package, the install's answer, which also lists the blocked install scripts and the peers. */
  readonly link: LinkResponse | NpmInstallResponse;
  readonly inspection: LibraryInspection;
  readonly name: string;
  readonly path: string;
}

/** The result of drawing a component: true, or why it did not draw. */
export type RenderReport = true | string;

/** The wizard's whole state. It lives in the route and is gone when the person leaves. */
export interface WizardState {
  /** The step shown, 1 to 6. */
  readonly step: number;
  readonly name: string;
  /** Where the library comes from: a folder on this machine, a git repository cloned at a tag, or an npm package. */
  readonly source: 'folder' | 'git' | 'npm';
  readonly path: string;
  readonly gitUrl: string;
  /** The tag picked from the repository's list. */
  readonly gitTag: string;
  /** The npm package typed, and the version picked from its list. */
  readonly npmPackage: string;
  readonly npmVersion: string;
  readonly found: Found | undefined;
  readonly selected: readonly string[];
  readonly propChoices: DraftChoices['propChoices'];
  readonly closeChoices: DraftChoices['closeChoices'];
  readonly partChoices: DraftChoices['partChoices'];
  readonly bareParts: NonNullable<DraftChoices['bareParts']>;
  readonly theme: ThemeChoice;
  readonly spacing: SpacingChoice;
  /** The person chose to write a `frame.tsx` instead of using the provider fields. */
  readonly frame: boolean;
  /** The `frame.tsx` the wizard started in the draft folder (absolute path), which the previews draw inside. */
  readonly frameFile: string | undefined;
  /** Counts the person's "Reload" of that file, so the previews import it again. */
  readonly frameVersion: number;
  readonly nextRowId: number;
  /** What the previews reported, valid only for the theme (provider, props, CSS) they were drawn with. */
  readonly renders: {
    readonly themeKey: string;
    readonly results: Readonly<Record<string, RenderReport>>;
  };
}

export type WizardAction =
  | { type: 'name'; name: string }
  | { type: 'source'; source: 'folder' | 'git' | 'npm' }
  | { type: 'path'; path: string }
  | { type: 'git-url'; url: string }
  | { type: 'git-tag'; tag: string }
  | { type: 'npm-package'; package: string }
  | { type: 'npm-version'; version: string }
  | { type: 'found'; found: Found }
  | { type: 'step'; step: number }
  | { type: 'toggle'; key: string; on: boolean }
  | { type: 'select'; keys: readonly string[] }
  | { type: 'select-none' }
  | { type: 'prop'; component: string; prop: string; on: boolean }
  | { type: 'close'; component: string; prop: string; closed: boolean }
  | { type: 'part'; part: string; choice: boolean | undefined }
  | { type: 'bare-part'; part: string; on: boolean }
  | { type: 'provider'; provider: string | undefined }
  | { type: 'row-add' }
  | { type: 'row'; id: number; change: Partial<Pick<PropRow, 'key' | 'value'>> }
  | { type: 'row-remove'; id: number }
  | { type: 'css'; css: string; on: boolean }
  | { type: 'spacing'; spacing: SpacingChoice }
  | { type: 'frame'; frame: boolean }
  | { type: 'frame-file'; file: string }
  | { type: 'frame-reload' }
  | { type: 'report'; themeKey: string; key: string; report: RenderReport };

const EMPTY_THEME: ThemeChoice = { provider: undefined, props: [], css: [] };

/** The state before anything is typed. */
export const INITIAL_STATE: WizardState = {
  step: 1,
  name: '',
  source: 'folder',
  path: '',
  gitUrl: '',
  gitTag: '',
  npmPackage: '',
  npmVersion: '',
  found: undefined,
  selected: [],
  propChoices: {},
  closeChoices: {},
  partChoices: {},
  bareParts: {},
  theme: EMPTY_THEME,
  spacing: { kind: 'flex' },
  frame: false,
  frameFile: undefined,
  frameVersion: 0,
  nextRowId: 1,
  renders: { themeKey: '', results: {} },
};

/** The key a preview's report belongs to: reports of another theme are not about what is drawn now. */
export function themeKey(
  theme: ThemeChoice,
  frame: Pick<WizardState, 'frameFile' | 'frameVersion'>,
): string {
  return JSON.stringify([
    theme.provider,
    theme.props.map(({ key, value }) => [key, value]),
    theme.css,
    frame.frameFile,
    frame.frameVersion,
  ]);
}

function suggestedSpacing(inspection: LibraryInspection): SpacingChoice {
  const layout = spacingCandidates(inspection).find(({ component }) =>
    /^(?:Stack|Flex|Group|Row|Inline|Column)$/.test(component.name),
  );
  return layout
    ? {
        kind: 'component',
        component: layout.component.name,
        gap: layout.gap,
        direction: layout.direction,
      }
    : { kind: 'flex' };
}

function withChoice<T>(
  record: Readonly<Record<string, Readonly<Record<string, T>>>>,
  key: string,
  inner: string,
  value: T,
) {
  return { ...record, [key]: { ...record[key], [inner]: value } };
}

/** Applies one action. Pure, so it can be tested without React. */
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'name':
      return { ...state, name: action.name };
    case 'source':
      return { ...state, source: action.source };
    case 'path':
      return { ...state, path: action.path };
    case 'git-url':
      return { ...state, gitUrl: action.url, gitTag: '' };
    case 'git-tag':
      return { ...state, gitTag: action.tag };
    case 'npm-package':
      return { ...state, npmPackage: action.package, npmVersion: '' };
    case 'npm-version':
      return { ...state, npmVersion: action.version };
    case 'found': {
      const { inspection } = action.found;
      const provider = inspection.providers.find((candidate) => candidate.kind === 'component');
      return {
        ...state,
        found: action.found,
        selected: defaultSelection(inspection),
        propChoices: {},
        closeChoices: {},
        partChoices: {},
        bareParts: {},
        theme: { provider: provider?.name, props: [], css: [...inspection.cssFiles] },
        frameFile: undefined,
        spacing: suggestedSpacing(inspection),
        renders: { themeKey: '', results: {} },
      };
    }
    case 'step':
      return { ...state, step: Math.min(Math.max(action.step, 1), STEPS.length) };
    case 'toggle':
      return {
        ...state,
        selected: action.on
          ? [...new Set([...state.selected, action.key])]
          : state.selected.filter((key) => key !== action.key),
      };
    case 'select-none':
      return { ...state, selected: [] };
    case 'select':
      return { ...state, selected: [...new Set([...state.selected, ...action.keys])] };
    case 'prop':
      return {
        ...state,
        propChoices: withChoice(state.propChoices, action.component, action.prop, action.on),
      };
    case 'close':
      return {
        ...state,
        closeChoices: withChoice(state.closeChoices, action.component, action.prop, action.closed),
      };
    case 'bare-part':
      return { ...state, bareParts: { ...state.bareParts, [action.part]: action.on } };
    case 'part': {
      const { [action.part]: _removed, ...rest } = state.partChoices;
      return {
        ...state,
        partChoices: action.choice === undefined ? rest : { ...rest, [action.part]: action.choice },
      };
    }
    case 'provider':
      return { ...state, theme: { ...state.theme, provider: action.provider } };
    case 'row-add':
      return {
        ...state,
        nextRowId: state.nextRowId + 1,
        theme: {
          ...state.theme,
          props: [...state.theme.props, { id: state.nextRowId, key: '', value: '' }],
        },
      };
    case 'row':
      return {
        ...state,
        theme: {
          ...state.theme,
          props: state.theme.props.map((row) =>
            row.id === action.id ? { ...row, ...action.change } : row,
          ),
        },
      };
    case 'row-remove':
      return {
        ...state,
        theme: { ...state.theme, props: state.theme.props.filter((row) => row.id !== action.id) },
      };
    case 'css':
      return {
        ...state,
        theme: {
          ...state.theme,
          css: action.on
            ? [...state.theme.css, action.css]
            : state.theme.css.filter((css) => css !== action.css),
        },
      };
    case 'spacing':
      return { ...state, spacing: action.spacing };
    case 'frame':
      return { ...state, frame: action.frame };
    case 'frame-file':
      return { ...state, frameFile: action.file, frameVersion: state.frameVersion + 1 };
    case 'frame-reload':
      return { ...state, frameVersion: state.frameVersion + 1 };
    case 'report': {
      const current = state.renders.themeKey === action.themeKey ? state.renders.results : {};
      if (current[action.key] === action.report) return state;
      return {
        ...state,
        renders: {
          themeKey: action.themeKey,
          results: { ...current, [action.key]: action.report },
        },
      };
    }
  }
}

/** What the wizard derives from its state: the draft file, and the counts the props step shows. */
export interface WizardDerived {
  readonly choices: DraftChoices | undefined;
  readonly model: ReturnType<typeof buildDraft> | undefined;
  readonly draft: DesignSystemDraft | undefined;
  readonly openCounts: Readonly<Record<string, number>>;
  readonly themeKey: string;
  /** Reports of the previews drawn with the current theme. */
  readonly reports: Readonly<Record<string, RenderReport>>;
}

/** Derives everything computable from the state during render (nothing is synced into state). */
export function deriveWizard(state: WizardState): WizardDerived {
  const key = themeKey(state.theme, state);
  const reports = state.renders.themeKey === key ? state.renders.results : {};
  if (!state.found) {
    return {
      choices: undefined,
      model: undefined,
      draft: undefined,
      openCounts: {},
      themeKey: key,
      reports,
    };
  }
  const choices: DraftChoices = {
    link: state.found.link,
    inspection: state.found.inspection,
    selected: state.selected,
    propChoices: state.propChoices,
    closeChoices: state.closeChoices,
    partChoices: state.partChoices,
    bareParts: state.bareParts,
    theme: state.theme,
    spacing: state.spacing,
  };
  const model = buildDraft(choices);
  const draft = toDraft(model);
  return { choices, model, draft, openCounts: openDecisionCounts(draft), themeKey: key, reports };
}

/** The wizard's state and its derived values, with the dispatcher. */
export function useWizard() {
  const [state, dispatch] = useReducer(wizardReducer, INITIAL_STATE);
  return { state, dispatch, derived: deriveWizard(state) };
}
