import type { EditorStore } from './editor-store.ts';

/** What an editor shortcut does. */
export type HotkeyAction = 'undo' | 'redo' | 'deselect' | 'delete';

/** The parts of a key press that decide its shortcut. */
export type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/**
 * The shortcut a key press stands for: Ctrl or Cmd with Z undoes, with Shift redoes, Escape clears the
 * selection and Delete removes the selected node.
 */
export function hotkeyAction(press: KeyPress): HotkeyAction | undefined {
  const { key, ctrlKey, metaKey, shiftKey, altKey } = press;
  if ((ctrlKey || metaKey) && !altKey && key.toLowerCase() === 'z') {
    return shiftKey ? 'redo' : 'undo';
  }
  if (ctrlKey || metaKey || shiftKey || altKey) return undefined;
  if (key === 'Escape') return 'deselect';
  if (key === 'Delete') return 'delete';
  return undefined;
}

/**
 * Whether typing here belongs to a text field. Checked by shape rather than `instanceof`, because the
 * canvas frame has its own `HTMLElement` class.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = element?.tagName;
  return (
    tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element?.isContentEditable === true
  );
}

/** Runs an action against the editor's current state. */
export function runHotkeyAction(store: EditorStore, action: HotkeyAction): void {
  const state = store.getState();
  switch (action) {
    case 'undo':
      state.undo();
      break;
    case 'redo':
      state.redo();
      break;
    case 'deselect':
      state.select(null);
      break;
    case 'delete':
      if (state.selection?.kind === 'node') {
        state.run({ type: 'removeNode', nodeId: state.selection.id });
      }
      break;
  }
}

/** A `keydown` listener for the builder page and the canvas frame: the same shortcuts in both. */
export function createHotkeyListener(store: EditorStore): (event: KeyboardEvent) => void {
  return (event) => {
    if (isTypingTarget(event.target)) return;
    const action = hotkeyAction(event);
    if (!action) return;
    event.preventDefault();
    runHotkeyAction(store, action);
  };
}
