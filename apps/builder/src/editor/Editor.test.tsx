// @vitest-environment jsdom
import { findNode } from '@screen-builder/spec';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canvasDocument, canvasFrame, canvasQueries } from '../testing/canvas-queries.ts';
import { emptySpec } from '../testing/mantine.ts';
import { renderBuilder } from '../testing/render-builder.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

type Builder = ReturnType<typeof renderBuilder>;

const canvas = canvasQueries;
const status = () => document.querySelector('.status')?.textContent;

/** Selects the main region and clicks "Add <component>" in the component list. */
async function addToMain({ user }: Builder, component: string) {
  await user.click(canvas().getByRole('region', { name: 'Region main' }));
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

describe('the hint in an empty component', () => {
  it('is drawn in an empty Card, not in a component that already shows something', async () => {
    const spec = {
      ...emptySpec('Hints'),
      regions: {
        main: [
          { id: 'n1', component: 'Card' },
          { id: 'n2', component: 'Button', slots: { leftSection: ['+'] } },
          { id: 'n3', component: 'Card', props: { withBorder: true } },
        ],
      },
    };
    const { user } = renderBuilder({ files: { hints: JSON.stringify(spec) } });
    await user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await user.click(await screen.findByRole('option', { name: /^hints/ }));
    await waitFor(() => expect(canvas().getAllByText(/^Empty Card/)).toHaveLength(2));
    expect(canvas().queryByText(/^Empty Button/)).toBeNull();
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
    expect(screen.getByText('onChange').closest('ul')).toBeTruthy();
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
    const options = await canvas().findAllByRole('option');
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

describe('Stack', () => {
  const stackBox = () => canvasDocument().querySelector<HTMLElement>('.stack');

  it('is in the Layout group, is added by its label and shows as Stack on the tab and in the panel', async () => {
    const builder = renderBuilder();
    expect(within(screen.getByRole('region', { name: 'Layout' })).getByText('Stack')).toBeTruthy();
    await addToMain(builder, 'Stack');

    expect(findNode(builder.editor.getState().spec, 'n1')?.node.component).toBe('@stack');
    expect(await canvas().findByText('Stack · n1')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Stack' })).toBeTruthy();
    // A new stack shows its settings: chips for the short lists, a switch for wrap
    expect(screen.getByRole('radio', { name: 'column' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: /^wrap/ })).toBeTruthy();
    // `between` is only a justify value (start, center and end are also align values)
    expect(screen.getByRole('radio', { name: 'between' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: /^grow/ })).toBeTruthy();
  });

  it('shows the default chip as chosen while unset, and clears back to it', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Stack');
    const chip = (name: string) => screen.getByRole('radio', { name });
    const propOf = () =>
      (findNode(builder.editor.getState().spec, 'n1')?.node.props as Record<string, unknown>)
        ?.direction;

    // A new stack stores its direction; unset it to see the default
    builder.editor
      .getState()
      .run({ type: 'setProp', nodeId: 'n1', prop: 'direction', value: undefined });
    await waitFor(() => expect(propOf()).toBeUndefined());
    expect(chip('column').getAttribute('aria-checked')).toBe('true');
    expect(chip('column').getAttribute('data-default')).not.toBeNull();
    expect(chip('column').getAttribute('aria-describedby')).toBeTruthy();
    expect(chip('row').getAttribute('aria-checked')).toBe('false');

    // The default chip is already chosen: clicking it leaves the prop unset
    await builder.user.click(chip('column'));
    expect(propOf()).toBeUndefined();
    expect(chip('column').getAttribute('aria-checked')).toBe('true');

    await builder.user.click(chip('row'));
    expect(propOf()).toBe('row');
    expect(chip('row').getAttribute('aria-checked')).toBe('true');
    expect(chip('column').getAttribute('aria-checked')).toBe('false');
    expect(chip('row').getAttribute('data-default')).toBeNull();

    // Back to the default by clicking its chip, or the chosen chip again
    await builder.user.click(chip('column'));
    expect(propOf()).toBeUndefined();
    await builder.user.click(chip('row'));
    await builder.user.click(chip('row'));
    expect(propOf()).toBeUndefined();
    expect(chip('column').getAttribute('aria-checked')).toBe('true');
  });

  it('spreads its items and lets them share the space, from the props panel', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Stack');
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));
    expect(stackBox()?.style.justifyContent).toBe('flex-start');
    expect(stackBox()?.hasAttribute('data-grow')).toBe(false);

    builder.editor.getState().select({ kind: 'node', id: 'n1' });
    await builder.user.click(await screen.findByRole('radio', { name: 'between' }));
    await builder.user.click(screen.getByRole('switch', { name: /^grow/ }));
    await waitFor(() => expect(stackBox()?.style.justifyContent).toBe('space-between'));
    expect(stackBox()?.hasAttribute('data-grow')).toBe(true);
    expect(stackBox()?.dataset.direction).toBe('column');
    // The wrapper around the item is a direct child of the stack, which the stylesheet makes share the space
    expect(stackBox()?.querySelector('button')?.closest('.node')?.parentElement).toBe(stackBox());
  });

  it('lays its items out with the chosen direction and gap, and undoes the change', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Stack');
    expect(stackBox()?.style.flexDirection).toBe('column');
    expect(stackBox()?.style.gap).toBe('16px');

    await builder.user.click(screen.getByRole('radio', { name: 'row' }));
    builder.editor.getState().run({ type: 'setProp', nodeId: 'n1', prop: 'gap', value: 'lg' });
    await waitFor(() => expect(stackBox()?.style.flexDirection).toBe('row'));
    expect(stackBox()?.style.gap).toBe('24px');

    await builder.user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(stackBox()?.style.gap).toBe('16px'));
    expect(stackBox()?.style.flexDirection).toBe('row');
  });

  it('takes the next component added while it is selected', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Stack');
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));
    expect(findNode(builder.editor.getState().spec, 'n2')?.container).toEqual({
      nodeId: 'n1',
      slot: 'children',
    });
    expect(stackBox()?.querySelector('button')).toBeTruthy();
  });

  it('gives the region the layout spacing as the canvas styles', async () => {
    renderBuilder();
    const canvasElement = canvasDocument().querySelector<HTMLElement>('.canvas');
    expect(canvasElement?.style.getPropertyValue('--region-gap')).toBe('12px');
    expect(canvasElement?.style.getPropertyValue('--region-padding')).toBe('16px');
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
      expect(canvasDocument().querySelector('.bare-overlay .issue-stamp')?.textContent).toBe('1'),
    );
  });
});

describe('inline wrappers', () => {
  it('makes a full-width Button take the row instead of sitting in an inline wrapper', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Button');
    const wrapper = () => canvas().getByRole('button', { name: 'Continue' }).closest('.node');
    expect(wrapper()?.hasAttribute('data-inline')).toBe(true);

    builder.editor
      .getState()
      .run({ type: 'setProp', nodeId: 'n1', prop: 'fullWidth', value: true });
    await waitFor(() => expect(wrapper()?.hasAttribute('data-inline')).toBe(false));
  });
});

describe('text in slots that also take components', () => {
  it('edits, removes, adds and undoes the text of a table cell', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Table');
    builder.editor.getState().select({ kind: 'node', id: 'n8' });
    const text = () => findNode(builder.editor.getState().spec, 'n8')?.node.slots?.children;
    const starter = text()?.filter((item) => typeof item === 'string');
    expect(starter?.length).toBeGreaterThan(0);

    const field = await screen.findByRole('textbox', { name: 'Text 1 in children' });
    await builder.user.clear(field);
    await builder.user.type(field, 'Grace');
    expect(canvas().getByText('Grace')).toBeTruthy();

    await builder.user.click(screen.getByRole('button', { name: 'Remove text 1 in children' }));
    expect(text()).toEqual([]);
    expect(screen.queryByRole('textbox', { name: 'Text 1 in children' })).toBeNull();

    await builder.user.click(screen.getByRole('button', { name: 'Add text' }));
    expect(screen.getByRole('textbox', { name: 'Text 1 in children' })).toBeTruthy();

    builder.editor.getState().undo();
    builder.editor.getState().undo();
    expect(text()?.[0]).toBe('Grace');
  });
});

describe('narrow window', () => {
  it('keeps the layout switch usable by name when it shrinks to icons, and Save in reach', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    renderBuilder();

    const sidebar = screen.getByRole('radio', { name: 'Sidebar' });
    expect(sidebar.textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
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
    await second.user.click(await screen.findByRole('option', { name: /^hello/ }));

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

describe('a screen changed on disk', () => {
  const saved = JSON.stringify({ ...emptySpec('Hello'), name: 'Hello' });

  /** Opens the saved screen "hello", then edits its title text, so the editor has unsaved changes. */
  async function openAndEdit(builder: Builder, edit = true) {
    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await builder.user.click(await screen.findByRole('option', { name: /^hello/ }));
    await waitFor(() => expect(status()).toBe('Opened hello'));
    if (edit) {
      await addToMain(builder, 'Title');
      await typeInto(builder, 'Text', 'Mine');
    }
  }

  /** What an agent does over MCP: saves the file with a different spec. */
  const agentSaves = (builder: Builder) =>
    builder.store.save('hello', { ...emptySpec('Hello'), name: 'Agent' });

  it('refuses to overwrite it on save, says so, and reloads on request', async () => {
    const builder = renderBuilder({ files: { hello: saved } });
    await openAndEdit(builder);
    await agentSaves(builder);

    await builder.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(status()).toBe('This screen changed on disk. Reload it to see the latest version.'),
    );
    const onDisk = await builder.store.load('hello');
    expect(onDisk.ok && onDisk.value.spec.name).toBe('Agent');
    // The user's edit is still in the editor.
    expect(canvas().getByRole('heading', { name: 'Mine' })).toBeTruthy();

    await builder.user.click(await screen.findByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(status()).toBe('Reloaded hello'));
    expect(canvas().queryByRole('heading', { name: 'Mine' })).toBeNull();
    expect(builder.editor.getState().spec.name).toBe('Agent');
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();

    // After the reload a save works again.
    await addToMain(builder, 'Title');
    await builder.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(status()).toBe('Saved'));
  });

  it('shows a change made while the window was away, keeping unsaved edits', async () => {
    const builder = renderBuilder({ files: { hello: saved } });
    await openAndEdit(builder);
    await agentSaves(builder);

    // The window regains focus: TanStack Query refetches the screen.
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(status()).toBe('This screen changed on disk. Reload it to see the latest version.');
    expect(canvas().getByRole('heading', { name: 'Mine' })).toBeTruthy();
    expect(builder.editor.getState().spec.name).toBe('Hello');
  });

  it('does not warn about its own save', async () => {
    const builder = renderBuilder({ files: { hello: saved } });
    await openAndEdit(builder);
    await builder.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(status()).toBe('Saved'));
    window.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
    expect(status()).toBe('Saved');
  });

  it('does not overwrite another screen that has the name typed for a new one', async () => {
    const builder = renderBuilder({ files: { hello: saved } });
    await addToMain(builder, 'Title');
    await typeInto(builder, 'Screen file name', 'hello');
    await builder.user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(status()).toMatch(/already exists/));
    const onDisk = await builder.store.load('hello');
    expect(onDisk.ok && onDisk.value.spec.name).toBe('Hello');
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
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
    const reason = document.getElementById(tr.getAttribute('aria-describedby') ?? '');
    expect(reason?.textContent).toMatch(/TableTr must be placed directly inside/);
  });
});

describe('drag and drop', () => {
  /**
   * jsdom has no layout, so every box is zero. This gives the canvas parts the boxes of a page: nodes
   * stacked in a column inside the main region, and the drag ghost where its source is.
   */
  function stubLayout(boxes: Record<string, [number, number, number, number]>) {
    const box = ([left, top, width, height]: [number, number, number, number]) =>
      ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
      }) as DOMRect;
    const measure = function (this: Element) {
      const key =
        this.getAttribute('data-dnd-node') ??
        this.getAttribute('data-dnd-region') ??
        (this.classList.contains('drag-ghost') ? 'ghost' : null);
      const found = key ? boxes[key] : undefined;
      return box(found ?? [0, 0, 0, 0]);
    };
    // The canvas is in the frame, whose window has its own Element class.
    const frameWindow = canvasFrame().contentWindow as Window & typeof globalThis;
    const spies = [
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(measure),
      vi.spyOn(frameWindow.Element.prototype, 'getBoundingClientRect').mockImplementation(measure),
    ];
    return {
      mockRestore: () => {
        for (const spy of spies) spy.mockRestore();
      },
    };
  }

  it('moves a node down with the keyboard: lift with Space, arrows, drop with Space', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Title');
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));
    const order = () =>
      (builder.editor.getState().spec.regions.main ?? []).map((item) =>
        typeof item === 'string' ? item : item.id,
      );
    expect(order()).toEqual(['n1', 'n2']);

    const spy = stubLayout({
      main: [0, 0, 400, 400],
      n1: [10, 40, 100, 30],
      n2: [10, 100, 100, 30],
      ghost: [10, 100, 100, 30],
    });
    try {
      // n2 (the Button) is selected after its add, so its move handle is on the canvas.
      const handle = canvas().getByRole('button', { name: 'Move Button n2' });
      handle.focus();
      await builder.user.keyboard(' ');
      expect(screen.getByRole('status').textContent).toMatch(/Picked up Button/);
      // Four steps of 25px up from the Button's top (100) puts its top edge above the Title's midpoint.
      await builder.user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
      expect(screen.getByRole('status').textContent).toBe('Button over region main, position 1.');
      await builder.user.keyboard(' ');
    } finally {
      spy.mockRestore();
    }
    expect(order()).toEqual(['n2', 'n1']);
    expect(screen.getByRole('status').textContent).toBe(
      'Moved Button into region main, position 1.',
    );

    await builder.user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(order()).toEqual(['n1', 'n2']);
  });
});

describe('the canvas frame', () => {
  it('renders a Select dropdown into the frame, not the page', async () => {
    const builder = renderBuilder({ env: 'default' });
    await addToMain(builder, 'Select');
    builder.editor
      .getState()
      .run({ type: 'setProp', nodeId: 'n1', prop: 'data', value: ['Red', 'Green'] });
    await builder.user.click(canvas().getByRole('combobox'));

    // jsdom has no layout, so Mantine keeps the positioned dropdown at display: none.
    const options = await canvas().findAllByRole('option', { hidden: true });
    expect(options.map((option) => option.textContent)).toEqual(['Red', 'Green']);
    const dropdown = options[0]?.closest('.mantine-Select-dropdown');
    // Mantine's Portal puts it straight into its target, the frame's body, outside the canvas.
    expect(dropdown?.parentElement).toBe(canvasDocument().body);
    expect(screen.queryByText('Red')).toBeNull();
  });

  it('writes the design system and canvas styles into the frame only', async () => {
    renderBuilder();
    const styles = canvasDocument().querySelector('style[data-canvas-styles]');
    expect(styles).toBeTruthy();
    expect(document.querySelector('style[data-canvas-styles]')).toBeNull();
    expect(canvasDocument().compatMode).toBe('CSS1Compat');
  });
});

describe('the canvas width', () => {
  const widthSwitch = () => screen.getByRole('radiogroup', { name: 'Canvas width' });
  const frameWidth = () => canvasFrame().style.width;

  it('fits the well to start with, and switches to a device width', async () => {
    const builder = renderBuilder();
    expect(frameWidth()).toBe('100%');
    expect(
      within(widthSwitch()).getByRole('radio', { name: /^Fit/ }).getAttribute('aria-checked'),
    ).toBe('true');

    await builder.user.click(within(widthSwitch()).getByRole('radio', { name: /^Phone/ }));
    expect(frameWidth()).toBe('375px');
    await builder.user.click(within(widthSwitch()).getByRole('radio', { name: /^Tablet/ }));
    expect(frameWidth()).toBe('768px');
    await builder.user.click(within(widthSwitch()).getByRole('radio', { name: /^Desktop/ }));
    expect(frameWidth()).toBe('1280px');
    await builder.user.click(within(widthSwitch()).getByRole('radio', { name: /^Fit/ }));
    expect(frameWidth()).toBe('100%');
  });

  it('is kept for the next start, and is not part of the screen', async () => {
    const first = renderBuilder();
    const specBefore = first.editor.getState().spec;
    await first.user.click(within(widthSwitch()).getByRole('radio', { name: /^Tablet/ }));
    expect(localStorage.getItem('screen-builder:device')).toBe('tablet');
    expect(first.editor.getState().spec).toBe(specBefore);
    cleanup();

    renderBuilder();
    expect(frameWidth()).toBe('768px');
    expect(
      within(widthSwitch())
        .getByRole('radio', { name: /^Tablet/ })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });
});

describe('shortcuts', () => {
  it('undoes and redoes with focus in the canvas frame, and ignores typing in fields', async () => {
    const builder = renderBuilder();
    await addToMain(builder, 'Button');
    const button = () => canvas().queryByRole('button', { name: 'Continue' });
    canvas().getByRole('button', { name: 'Continue' }).focus();

    await builder.user.keyboard('{Control>}z{/Control}');
    expect(button()).toBeNull();
    await builder.user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(button()).toBeTruthy();

    // Delete in a text field of the props panel edits the text, not the screen.
    await builder.user.click(screen.getByRole('textbox', { name: 'Text' }));
    await builder.user.keyboard('{Delete}');
    expect(button()).toBeTruthy();

    canvas().getByRole('button', { name: 'Continue' }).focus();
    await builder.user.keyboard('{Delete}');
    expect(button()).toBeNull();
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
