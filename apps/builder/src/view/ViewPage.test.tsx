// @vitest-environment jsdom
import { acmeSpec } from '@screen-builder/spec/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesignSystemSourceProvider } from '../design-system-context.tsx';
import { acme } from '../testing/acme.tsx';
import { mantine } from '../testing/mantine.ts';
import { setUpBuilderEnvironment } from '../testing/render-builder.tsx';
import { ViewPage } from './ViewPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const files = {
  home: JSON.stringify(acmeSpec),
  gone: JSON.stringify({ ...acmeSpec, designSystem: { name: 'acme', version: '2.0.0' } }),
};

function renderView(name: string) {
  const { source, queryClient } = setUpBuilderEnvironment({
    files,
    designSystems: [mantine, acme],
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DesignSystemSourceProvider source={source}>
        <ViewPage name={name} />
      </DesignSystemSourceProvider>
    </QueryClientProvider>,
  );
}

describe('ViewPage', () => {
  it('shows a screen with the design system its spec names', async () => {
    renderView('home');

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme' })).toBeTruthy();
    expect(screen.getByText('New').closest('[data-acme-root]')).toBeTruthy();
  });

  it('says so when the screen’s catalog is missing', async () => {
    renderView('gone');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'This screen uses acme 2.0.0. There is no catalogs/acme@2.0.0 here.',
    );
    expect(screen.getByRole('heading', { name: 'Can’t show “gone”' })).toBeTruthy();
  });

  it('says so when there is no such screen', async () => {
    renderView('nope');

    expect((await screen.findByRole('alert')).textContent).toContain('no screen "nope"');
  });
});
