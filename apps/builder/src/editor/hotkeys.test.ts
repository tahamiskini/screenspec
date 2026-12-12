import { describe, expect, it } from 'vitest';
import { emptySpec } from '../testing/mantine.ts';
import { createEditorStore } from './editor-store.ts';
import { hotkeyAction, isTypingTarget, type KeyPress, runHotkeyAction } from './hotkeys.ts';

const press = (key: string, modifiers: Partial<KeyPress> = {}): KeyPress => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
});

describe('hotkeyAction', () => {
  it.each([
    { name: 'Ctrl+Z', key: press('z', { ctrlKey: true }), action: 'undo' },
    { name: 'Cmd+Z', key: press('z', { metaKey: true }), action: 'undo' },
    {
      name: 'Ctrl+Shift+Z (a capital Z)',
      key: press('Z', { ctrlKey: true, shiftKey: true }),
      action: 'redo',
    },
    { name: 'Escape', key: press('Escape'), action: 'deselect' },
    { name: 'Delete', key: press('Delete'), action: 'delete' },
    { name: 'a plain Z', key: press('z'), action: undefined },
    { name: 'Ctrl+Alt+Z', key: press('z', { ctrlKey: true, altKey: true }), action: undefined },
    { name: 'Shift+Delete', key: press('Delete', { shiftKey: true }), action: undefined },
    { name: 'Ctrl+Escape', key: press('Escape', { ctrlKey: true }), action: undefined },
    { name: 'Backspace', key: press('Backspace'), action: undefined },
  ])('$name', ({ key, action }) => {
    expect(hotkeyAction(key)).toBe(action);
  });
});

describe('isTypingTarget', () => {
  it.each([
    { name: 'an input', target: { tagName: 'INPUT' }, typing: true },
    { name: 'a textarea', target: { tagName: 'TEXTAREA' }, typing: true },
    { name: 'a select', target: { tagName: 'SELECT' }, typing: true },
    { name: 'editable content', target: { tagName: 'DIV', isContentEditable: true }, typing: true },
    { name: 'a button', target: { tagName: 'BUTTON' }, typing: false },
    { name: 'the document', target: {}, typing: false },
    { name: 'nothing', target: null, typing: false },
  ])('$name', ({ target, typing }) => {
    expect(isTypingTarget(target as EventTarget | null)).toBe(typing);
  });
});

describe('runHotkeyAction', () => {
  const store = () => createEditorStore(emptySpec(), { validate: () => [] });

  it('deselects, and deletes only a selected node', () => {
    const editor = store();
    editor.getState().select({ kind: 'region', name: 'main' });
    runHotkeyAction(editor, 'delete');
    expect(editor.getState().selection).toEqual({ kind: 'region', name: 'main' });
    runHotkeyAction(editor, 'deselect');
    expect(editor.getState().selection).toBeNull();
  });
});
