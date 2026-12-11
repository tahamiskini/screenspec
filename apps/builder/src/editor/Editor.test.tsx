// @vitest-environment jsdom
import { findNode } from '@screen-builder/spec';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderBuilder } from '../testing/render-builder.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Builder = ReturnType<typeof renderBuilder>;

const canvas = () => within(screen.getByRole('main', { name: 'Canvas' }));
const status = () => document.querySelector('.status')?.textContent;

/** Selects the main region and clicks "Add <component>" in the component list. */
async function addToMain({ user }: Builder, component: string) {
  await user.click(screen.getByRole('region', { name: 'Region main' }));
  await user.click(screen.getByRole('button', { name: `Add ${component}` }));
}

/** Types into a field of the props panel. */
async function typeInto({ user }: Builder, label: string, text: string) {
  const field = screen.getByRole('textbox', { name: label });
  await user.clear(field);
  await user.type(field, text);
}

describe('adding and editing', () => {
  it('adds a Title to the canvas, shows its props, and edits its text', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Title');

    // A new Title gets its catalog sample text.
    expect(canvas().getByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Title' })).toBeTruthy();

    await typeInto(builder, 'Text', 'Welcome back');
    expect(canvas().getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  });
});

describe('generated controls', () => {
  it('shows a control per editable prop and lists callbacks as set in code', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Button');

    expect(screen.getByRole('textbox', { name: 'Text' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'variant' })).toBeTruthy();
    // A switch's description sits inside its label, so the name starts with the prop name.
    expect(screen.getByRole('switch', { name: /^fullWidth/ })).toBeTruthy();

    // The curated catalog has no Button callbacks, so Button has nothing to set in code.
    expect(screen.queryByRole('heading', { name: 'Set in code' })).toBeNull();

    // Select has callbacks (a function type becomes "opaque"), which are listed, not editable.
    await builder.user.click(screen.getByRole('button', { name: 'Add Select' }));
    expect(screen.getByRole('heading', { name: 'Set in code' })).toBeTruthy();
    expect(screen.getByText('onChange').closest('.in-code')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: /^onChange/ })).toBeNull();
  });
});

describe('array props', () => {
  it("edits a Select's options one per line and shows them on the canvas", async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Select');

    const field = screen.getByRole('textbox', { name: 'data' });
    await builder.user.clear(field);
    await builder.user.type(field, 'Red{Enter}  Green {Enter}{Enter}Blue');
    await builder.user.tab();

    const node = findNode(builder.editor.getState().spec, 'n1')?.node;
    expect(node?.props?.data).toEqual(['Red', 'Green', 'Blue']);

    await builder.user.click(canvas().getByRole('combobox'));
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Red', 'Green', 'Blue']);
  });

  it('keeps the JSON editor for options that are not all strings', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Select');
    builder.editor
      .getState()
      .run({ type: 'setProp', nodeId: 'n1', prop: 'data', value: [{ value: 'a', label: 'A' }] });
    await waitFor(() =>
      expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'data' }).value).toContain(
        '"label": "A"',
      ),
    );
  });
});

describe('canvas markers', () => {
  it('shows the tab on a selected table cell, which has no wrapper', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Table');
    builder.editor.getState().select({ kind: 'node', id: 'n8' });
    expect(await canvas().findByText('TableTd · n8')).toBeTruthy();
  });

  it('shows the issue stamp on a table part with an issue', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Table');
    builder.editor.getState().run({ type: 'setProp', nodeId: 'n8', prop: 'nope', value: 1 });
    expect(builder.editor.getState().issueCounts.get('n8')).toBeGreaterThan(0);
    await waitFor(() =>
      expect(document.querySelector('.bare-overlay .issue-stamp')?.textContent).toBe('1'),
    );
  });
});

describe('inline wrappers', () => {
  it('makes a full-width Button take the row instead of sitting in an inline wrapper', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Button');
    const wrapper = () => canvas().getByRole('button').closest('.node');
    expect(wrapper()?.hasAttribute('data-inline')).toBe(true);

    builder.editor
      .getState()
      .run({ type: 'setProp', nodeId: 'n1', prop: 'fullWidth', value: true });
    await waitFor(() => expect(wrapper()?.hasAttribute('data-inline')).toBe(false));
  });
});

describe('save and reload', () => {
  it('saves a screen and a fresh builder opens it with the same spec', async () => {
    const first = renderBuilder();
    await addToMain(first, 'Title');
    await typeInto(first, 'Text', 'Hello');
    await addToMain(first, 'Button');
    await typeInto(first, 'Text', 'Go');
    expect(canvas().getByRole('button', { name: 'Go' })).toBeTruthy();

    await typeInto(first, 'Screen file name', 'hello');
    await first.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(status()).toBe('Saved'));

    const saved = await first.store.load('hello');
    expect(saved.ok).toBe(true);
    if (!saved.ok) {
      return;
    }
    cleanup();

    const second = renderBuilder({ store: first.store });
    await second.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await second.user.click(await screen.findByRole('option', { name: 'hello' }));

    await waitFor(() => expect(status()).toBe('Opened hello'));
    expect(canvas().getByRole('heading', { name: 'Hello' })).toBeTruthy();
    expect(canvas().getByRole('button', { name: 'Go' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Screen file name' })).toHaveProperty(
      'value',
      'hello',
    );
    // Opening is not an edit: nothing to save, and saving again would write the same file.
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(status()).not.toBe('Unsaved changes');

    await second.user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(status()).toBe('Opened hello');
    const reloaded = await second.store.load('hello');
    expect(reloaded.ok && reloaded.value.spec).toEqual(saved.value.spec);
  });

  it('shows "Unsaved changes" when a saved screen is edited again', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Title');
    await typeInto(builder, 'Screen file name', 'draft');
    await builder.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(status()).toBe('Saved'));

    await typeInto(builder, 'Text', 'Changed');
    expect(status()).toBe('Unsaved changes');
  });
});

describe('undo and redo', () => {
  it('undoes and redoes an add', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Button');
    const added = () => canvas().queryByRole('button', { name: 'Continue' });
    expect(added()).toBeTruthy();

    await builder.user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(added()).toBeNull();

    await builder.user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(added()).toBeTruthy();
  });
});

describe('placement', () => {
  it('marks a component unavailable, with the reason, when it cannot go where the next add lands', () => {
    renderBuilder();
    const tr = screen.getByRole('button', { name: 'Add TableTr' });
    expect(tr.getAttribute('aria-disabled')).toBe('true');
    expect(tr.getAttribute('aria-description')).toMatch(/TableTr must be placed directly inside/);
  });
});

describe('export', () => {
  it('downloads the screen as TSX with the component in it, even with unsaved changes', async () => {
    const downloads: { filename: string; blob: Blob }[] = [];
    let current: Blob | undefined;
    const createObjectURL = vi.fn((blob: Blob) => {
      current = blob;
      return 'blob:export';
    });
    const revokeObjectURL = vi.fn();
    const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push({ filename: this.download, blob: current as Blob });
    });

    try {
      const builder = renderBuilder();
      await addToMain(builder, 'Button');
      await typeInto(builder, 'Text', 'Go');

      await builder.user.click(screen.getByRole('button', { name: 'Export' }));
      await builder.user.click(await screen.findByRole('menuitem', { name: 'TSX (.tsx)' }));

      expect(click).toHaveBeenCalledOnce();
      expect(downloads[0]?.filename).toBe('untitled.tsx');
      const text = await downloads[0]?.blob.text();
      expect(text).toContain("import { Button } from '@mantine/core';");
      expect(text).toContain('<Button');
      expect(text).toContain('Go');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:export');
    } finally {
      click.mockRestore();
      Object.assign(URL, original);
    }
  });
});
