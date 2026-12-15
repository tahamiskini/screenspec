import { applyCommand, type Command, type Spec, type SpecIssue } from '@screen-builder/spec';
import { createStore } from 'zustand/vanilla';

/** Typing in one field within this time merges into one undo step. */
export const MERGE_WINDOW_MS = 1000;

/** What is selected on the canvas: a node, an empty region, or nothing. */
export type Selection =
  | { readonly kind: 'node'; readonly id: string }
  | { readonly kind: 'region'; readonly name: string }
  | null;

/** A screen file as the editor last saw it. */
export interface LoadedFile {
  readonly name: string;
  readonly version: string;
}

export interface EditorState {
  readonly spec: Spec;
  /** Validation issues for `spec`, recomputed whenever it changes. */
  readonly issues: readonly SpecIssue[];
  /** Issue count per node id, so each canvas node can subscribe to its own number. */
  readonly issueCounts: ReadonlyMap<string, number>;
  /** The saved file name, e.g. "login". Empty for a screen never saved. */
  readonly screenName: string;
  readonly selection: Selection;
  readonly past: readonly Spec[];
  readonly future: readonly Spec[];
  /** The spec as last saved, opened or created, to know about unsaved changes. */
  readonly savedSpec: Spec;
  /**
   * The file this editor last read or wrote: its name and version. The next save sends the version, so it
   * can't overwrite a change made on disk since. Undefined for a screen never saved.
   */
  readonly loaded: LoadedFile | undefined;
  /** The field the last edit changed, and when, for undo merging. */
  readonly lastEdit: { readonly key: string; readonly at: number } | null;

  /** The only way to change the spec. */
  run(command: Command): void;
  undo(): void;
  redo(): void;
  select(selection: Selection): void;
  /** Replaces the screen, e.g. after opening a file or starting a new one. Clears history. */
  open(screenName: string, spec: Spec, version?: string): void;
  /** The current spec is now the file `screenName` at `version`. */
  markSaved(screenName: string, version: string): void;
  setScreenName(screenName: string): void;
}

export type EditorStore = ReturnType<typeof createEditorStore>;

export interface EditorOptions {
  /** The saved file name the screen starts with. Empty (the default) for a screen never saved. */
  readonly screenName?: string;
  /** The version of that saved file, when the screen was opened from one. */
  readonly version?: string;
  /** Checks the spec after every change. */
  readonly validate?: (spec: Spec) => SpecIssue[];
  /** Injectable so tests control undo merging. */
  readonly now?: () => number;
}

/** One store per editor. */
export function createEditorStore(
  spec: Spec,
  {
    validate = () => [],
    now = Date.now,
    screenName: initialName = '',
    version,
  }: EditorOptions = {},
) {
  /** Every spec change goes through this, so issues never go stale. */
  const withSpec = (next: Spec) => {
    const issues = validate(next);
    const issueCounts = new Map<string, number>();
    for (const issue of issues) {
      if (issue.nodeId) {
        issueCounts.set(issue.nodeId, (issueCounts.get(issue.nodeId) ?? 0) + 1);
      }
    }
    return { spec: next, issues, issueCounts };
  };

  return createStore<EditorState>()((set, get) => ({
    ...withSpec(spec),
    screenName: initialName,
    selection: null,
    past: [],
    future: [],
    savedSpec: spec,
    loaded: version === undefined ? undefined : { name: initialName, version },
    lastEdit: null,

    run(command) {
      const state = get();
      const next = applyCommand(state.spec, command);
      if (next === state.spec) {
        return;
      }
      const key = mergeKey(command);
      const at = now();
      const merge =
        key !== null &&
        state.lastEdit?.key === key &&
        at - state.lastEdit.at < MERGE_WINDOW_MS &&
        state.past.length > 0;
      set({
        ...withSpec(next),
        past: merge ? state.past : [...state.past, state.spec],
        future: [],
        lastEdit: key === null ? null : { key, at },
        selection: selectionAfter(command, state.selection),
      });
    },

    undo() {
      const { past, spec: current, future } = get();
      const previous = past[past.length - 1];
      if (previous) {
        set({
          ...withSpec(previous),
          past: past.slice(0, -1),
          future: [current, ...future],
          lastEdit: null,
        });
      }
    },

    redo() {
      const { past, spec: current, future } = get();
      const [next, ...rest] = future;
      if (next) {
        set({ ...withSpec(next), past: [...past, current], future: rest, lastEdit: null });
      }
    },

    select: (selection) => set({ selection }),

    open: (screenName, opened, version) =>
      set({
        ...withSpec(opened),
        screenName,
        selection: null,
        past: [],
        future: [],
        savedSpec: opened,
        loaded: version === undefined ? undefined : { name: screenName, version },
        lastEdit: null,
      }),

    markSaved: (screenName, version) =>
      set({ screenName, savedSpec: get().spec, loaded: { name: screenName, version } }),

    setScreenName: (screenName) => set({ screenName }),
  }));
}

/** Whether the current spec differs from the saved one. */
export function isDirty(state: Pick<EditorState, 'spec' | 'savedSpec'>): boolean {
  return state.spec !== state.savedSpec;
}

/** Edits that merge when repeated: typing in the same field of the same node. */
function mergeKey(command: Command): string | null {
  switch (command.type) {
    case 'setProp':
      return `prop:${command.nodeId}:${command.prop}`;
    case 'setSlotText':
      return `slot:${command.nodeId}:${command.slot}`;
    case 'setSlotItemText':
      return `slot:${command.nodeId}:${command.slot}:${command.index}`;
    case 'setName':
      return 'name';
    default:
      return null;
  }
}

function selectionAfter(command: Command, selection: Selection): Selection {
  if (command.type === 'batch') {
    // From the last command back, so the first one (the node the user asked for) wins.
    return command.commands.reduceRight<Selection>(
      (current, inner) => selectionAfter(inner, current),
      selection,
    );
  }
  if (command.type === 'addNode' && command.node.id) {
    return { kind: 'node', id: command.node.id };
  }
  if (
    command.type === 'removeNode' &&
    selection?.kind === 'node' &&
    selection.id === command.nodeId
  ) {
    return null;
  }
  return selection;
}
