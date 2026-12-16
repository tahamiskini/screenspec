// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validate } from '@screen-builder/spec';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoadedDesignSystem } from './design-system-source.ts';
import { designSystems } from './design-systems.ts';
import { canvasQueries } from './testing/canvas-queries.ts';
import { mantine } from './testing/mantine.ts';
import { renderBuilder } from './testing/render-builder.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const SCREENS = path.resolve(import.meta.dirname, '../../../fixtures/screens');

/** The id of the `kite` design system: the newest of its catalogs, which are not offered for new screens. */
const kiteId = designSystems.catalogIds.findLast((id) => id.startsWith('kite@')) ?? '';

describe('a design system found in design-systems/ (ADR 34)', () => {
  it('is not offered for new screens when its file says "listed": false; the hand-written ones are', () => {
    const names = designSystems.forNewScreens.map((id) => id.split('@')[0]);
    expect(names).toEqual(expect.arrayContaining(['mantine', 'shadcn']));
    expect(names).not.toContain('kite');
  });

  it('still loads by its catalog id, with its component map and styles, without a line in the registry', async () => {
    expect(kiteId).not.toBe('');
    const kite = await designSystems.load(kiteId);
    expect(kite.catalog.designSystem.name).toBe('kite');
    expect(Object.keys(kite.componentMap.components)).toEqual(
      expect.arrayContaining(['Button', 'Avatar', 'Card']),
    );
    expect(kite.componentMap.designSystem).toBe('kite');
    expect(kite.componentMap.components.Avatar?.import).toEqual({
      from: 'kite-ui/avatar',
      name: 'Avatar',
      kind: 'default',
    });
    // Vitest doesn't process CSS, so the text is checked in the Vite build instead
    expect(typeof kite.frameCss).toBe('string');
  });

  it('renders a screen with Button, Avatar and Card in the canvas, inside the theme provider', async () => {
    const kite: LoadedDesignSystem = await designSystems.load(kiteId);
    const spec = JSON.parse(readFileSync(path.join(SCREENS, 'kite-profile.screen.json'), 'utf8'));
    // The example is pinned to the catalog it was saved with: use the one loaded
    spec.designSystem.version = kite.catalog.designSystem.version;
    expect(validate(spec, kite.catalog)).toEqual([]);

    const builder = renderBuilder({
      files: { profile: JSON.stringify(spec) },
      designSystems: [mantine, kite],
    });
    await builder.user.click(screen.getByRole('combobox', { name: 'Open a saved screen' }));
    await builder.user.click(await screen.findByRole('option', { name: /^profile/ }));
    await waitFor(() => expect(builder.editor.getState().spec.designSystem.name).toBe('kite'));

    const canvas = canvasQueries();
    const follow = await waitFor(() => canvas.getByRole('button', { name: 'Follow' }));
    expect(follow.className).toContain('kite-button-outline');
    const avatar = canvas.getByRole('img', { name: 'Ada Lovelace' });
    expect(avatar.textContent).toBe('AL');
    expect(avatar.className).toContain('kite-avatar-lg');
    expect(follow.closest('.kite-card')).toBeTruthy();
    // The provider from design-system.json sets the accent
    expect(
      follow.closest<HTMLElement>('.kite-theme')?.style.getPropertyValue('--kite-accent'),
    ).toBe('#0b7285');
  });
});
