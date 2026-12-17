// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acme } from './testing/acme.tsx';
import { mantine } from './testing/mantine.ts';
import { renderBuilder } from './testing/render-builder.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.pushState(null, '', '/');
});

describe('the ways into the design systems pages', () => {
  it('goes to the list from the toolbar button, which is a real link', async () => {
    const builder = renderBuilder();
    const link = screen.getByRole('link', { name: 'Design systems' });
    expect(link.getAttribute('href')).toBe('/design-systems');
    await builder.user.click(link);
    expect(window.location.pathname).toBe('/design-systems');
  });

  it('ends the New screen choice with "Add design system…", which opens the wizard', async () => {
    const builder = renderBuilder({ designSystems: [mantine, acme] });
    await builder.user.click(screen.getByRole('button', { name: 'New screen' }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.at(-1)?.textContent).toBe('Add design system…');
    await builder.user.click(items.at(-1) as HTMLElement);
    expect(window.location.pathname).toBe('/design-systems/new');
  });

  it('asks before leaving unsaved changes, and stays when the answer is no', async () => {
    const builder = renderBuilder();
    builder.editor.getState().setScreenName('draft');
    builder.editor.getState().run({ type: 'setLayout', layout: 'sidebar' });
    vi.stubGlobal('confirm', () => false);
    await builder.user.click(screen.getByRole('link', { name: 'Design systems' }));
    expect(window.location.pathname).toBe('/');
  });
});
