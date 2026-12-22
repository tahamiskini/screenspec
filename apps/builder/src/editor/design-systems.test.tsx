// @vitest-environment jsdom
import { acmeSpec } from '@screen-builder/spec/testing';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeLastDesignSystem } from '../last-design-system.ts';
import { acme } from '../testing/acme.tsx';
import { canvasQueries } from '../testing/canvas-queries.ts';
import { emptySpec, mantine } from '../testing/mantine.ts';
import { renderBuilder } from '../testing/render-builder.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const canvas = canvasQueries;
const json = (spec: unknown) => JSON.stringify(spec);
const status = () => document.querySelector('.status')?.textContent;

/** Mantine 9.8.0: an older catalog of the installed design system, as an older screen is pinned to. */
const mantine98 = {
  ...mantine,
  id: 'mantine@9.8.0',
  catalog: {
    ...mantine.catalog,
    designSystem: { ...mantine.catalog.designSystem, version: '9.8.0' },
  },
};

const files = {
  login: json(emptySpec('Login')),
  home: json(acmeSpec),
  gone: json({ ...acmeSpec, name: 'Gone', designSystem: { name: 'acme', version: '2.0.0' } }),
  old: json({ ...emptySpec('Old'), designSystem: { name: 'mantine', version: '9.8.0' } }),
};

/** Opens a saved screen from the Open list. */
async function open(builder: ReturnType<typeof renderBuilder>, name: string) {
  await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
  await builder.user.click(await screen.findByRole('option', { name: new RegExp(`^${name}`) }));
  await waitFor(() => expect(status()).toBe(`Opened ${name}`));
}

describe('opening a screen of another design system', () => {
  it('shows that design system’s components, props and canvas, with a fresh history', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    await builder.user.click(canvas().getByRole('region', { name: 'Region main' }));
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveProperty('disabled', false);
    const mantineEditor = builder.editor;

    await open(builder, 'home');

    expect(builder.editor).not.toBe(mantineEditor);
    expect(builder.editor.getState().spec.designSystem.name).toBe('acme');
    const list = screen.getByRole('complementary', { name: 'Components' });
    expect(within(list).getByRole('button', { name: 'Add Panel' })).toBeTruthy();
    expect(within(list).queryByRole('button', { name: 'Add Button' })).toBeNull();
    expect(within(list).getByText('acme').closest('[title]')?.getAttribute('title')).toBe(
      'acme 1.0.0',
    );
    expect(within(list).getByText('· 4')).toBeTruthy();
    // Plain HTML elements, inside the acme provider.
    expect(canvas().getByRole('heading', { level: 1, name: 'Acme' })).toBeTruthy();
    expect(canvas().getByText('New').closest('[data-acme-root]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveProperty('disabled', true);

    builder.editor.getState().select({ kind: 'node', id: 'n2' });
    expect(await screen.findByRole('radio', { name: 'accent' })).toHaveProperty(
      'ariaChecked',
      'true',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Panel' })).toBeTruthy();

    await open(builder, 'login');
    expect(builder.editor.getState().spec.designSystem.name).toBe('mantine');
    // A fresh editor again, so the list is a new element.
    expect(screen.getByRole('button', { name: 'Add Button' })).toBeTruthy();
  });

  it('adds the other design system’s components to the canvas', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    await open(builder, 'home');
    await builder.user.click(canvas().getByRole('region', { name: 'Region main' }));
    await builder.user.click(screen.getByRole('button', { name: 'Add Heading' }));

    expect(canvas().getByRole('heading', { name: 'Heading' })).toBeTruthy();
    expect(builder.editor.getState().issues).toEqual([]);
  });

  it('lists each saved screen with its design system', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));

    const home = await screen.findByRole('option', { name: /^home/ });
    expect(home.textContent).toBe('homeacme 1.0.0');
    const login = screen.getByRole('option', { name: /^login/ });
    expect(login.textContent).toBe('loginmantine 9.9.0');
  });
});

describe('a screen whose catalog is missing', () => {
  it('shows a message instead of the canvas, and the rest of the builder works', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await builder.user.click(await screen.findByRole('option', { name: /^gone/ }));

    const section = await screen.findByRole('region', { name: 'This screen can’t be shown' });
    expect(within(section).getByText('catalogs/acme@2.0.0').tagName).toBe('CODE');
    expect(section.textContent).toBe(
      'This screen can’t be shown' +
        'This screen uses acme 2.0.0. There is no catalogs/acme@2.0.0 here. If it was just added, reload this page.',
    );
    expect(document.querySelector('iframe.canvas-frame')).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Components' })).toBeNull();

    // The toolbar still opens other screens.
    await open(builder, 'login');
    expect(screen.queryByRole('region', { name: 'This screen can’t be shown' })).toBeNull();
    expect(canvas().getByRole('region', { name: 'Region main' })).toBeTruthy();
  });

  it('explains when a catalog exists but no component map is registered for it', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine], withoutMap: [acme] });
    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await builder.user.click(await screen.findByRole('option', { name: /^home/ }));

    const section = await screen.findByRole('region', { name: 'This screen can’t be shown' });
    expect(section.textContent).toContain('No component map is registered for acme.');
  });
});

describe('a screen pinned to an older catalog', () => {
  it('opens and edits normally, with a note above the canvas', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, mantine98] });
    expect(screen.queryByRole('note')).toBeNull();

    await open(builder, 'old');

    const note = screen.getByRole('note');
    expect(note.textContent).toContain('Pinned to 9.8.0, shown with 9.9.0.');
    expect(within(note).getByText('pnpm cli diff mantine@9.8.0 mantine@9.9.0').tagName).toBe(
      'CODE',
    );
    await builder.user.click(canvas().getByRole('region', { name: 'Region main' }));
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));
    expect(canvas().getByRole('button', { name: 'Continue' })).toBeTruthy();
    expect(builder.editor.getState().spec.designSystem.version).toBe('9.8.0');

    await open(builder, 'login');
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('starting a new screen', () => {
  it('asks which design system when there are several, the last used first', async () => {
    writeLastDesignSystem('acme');
    const builder = renderBuilder({ files, designSystems: [acme, mantine] });
    expect(builder.editor.getState().spec.designSystem.name).toBe('acme');

    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'acme 1.0.0(last used)',
      'mantine 9.9.0',
      'Add design system…',
    ]);

    await builder.user.click(screen.getByRole('menuitem', { name: 'mantine 9.9.0' }));
    await waitFor(() => expect(builder.editor.getState().spec.designSystem.name).toBe('mantine'));
    expect(
      within(screen.getByRole('complementary', { name: 'Components' })).getByRole('button', {
        name: 'Add Button',
      }),
    ).toBeTruthy();

    // The choice is remembered for the next New.
    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    expect(screen.getAllByRole('menuitem')[0]?.textContent).toBe('mantine 9.9.0(last used)');
  });

  it('starts a screen of the same design system in the same editor, clearing its history', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    const first = builder.editor;
    await builder.user.click(canvas().getByRole('region', { name: 'Region main' }));
    await builder.user.click(screen.getByRole('button', { name: 'Add Button' }));

    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    await builder.user.click(screen.getByRole('menuitem', { name: /^mantine 9\.9\.0/ }));

    await waitFor(() => expect(builder.editor.getState().past).toEqual([]));
    expect(builder.editor).toBe(first);
    expect(canvas().queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('starts at once when only one design system can be used', async () => {
    const builder = renderBuilder({ files });
    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    expect(screen.queryByRole('menuitem')).toBeNull();
    expect(builder.editor.getState().spec.designSystem.name).toBe('mantine');
  });
});

describe('design system labels', () => {
  /** The name and the version as two elements, under one title that has the full id. */
  const expectLabel = (scope: ReturnType<typeof within>, name: string, version: string) => {
    const label = scope.getByText(name).closest('[title]');
    expect(label?.getAttribute('title')).toBe(`${name} ${version}`);
    expect(within(label as HTMLElement).getByText(version)).toBeTruthy();
    // Read out as one id.
    expect(label?.textContent).toBe(`${name} ${version}`);
  };

  it('shows the name and the version apart in the component list and the Open list', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    expectLabel(
      within(screen.getByRole('complementary', { name: 'Components' })),
      'mantine',
      '9.9.0',
    );

    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    const option = await screen.findByRole('option', { name: /^home/ });
    expect(option.getAttribute('aria-label') ?? option.textContent).toContain('acme 1.0.0');
    expectLabel(within(option), 'acme', '1.0.0');
  });

  it('shows the name and the version apart in the New menu', async () => {
    const builder = renderBuilder({ files, designSystems: [mantine, acme] });
    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    const item = await screen.findByRole('menuitem', { name: /^mantine 9\.9\.0/ });
    expectLabel(within(item), 'mantine', '9.9.0');
  });
});
