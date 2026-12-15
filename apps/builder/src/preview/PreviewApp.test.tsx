// @vitest-environment jsdom
import { acmeSpec } from '@screen-builder/spec/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesignSystemSourceProvider } from '../design-system-context.tsx';
import { acme } from '../testing/acme.tsx';
import { mantine } from '../testing/mantine.ts';
import { setUpBuilderEnvironment } from '../testing/render-builder.tsx';
import { PreviewApp } from './PreviewApp.tsx';
import { createPreviewSource } from './preview-source.ts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The preview with a fake host: `host` sends what the real one would send over postMessage. */
function renderPreview() {
  const { source: designSystems, queryClient } = setUpBuilderEnvironment({
    designSystems: [mantine, acme],
  });
  const host = createPreviewSource();
  render(
    <QueryClientProvider client={queryClient}>
      <DesignSystemSourceProvider source={designSystems}>
        <PreviewApp source={host} />
      </DesignSystemSourceProvider>
    </QueryClientProvider>,
  );
  return host;
}

const result = (structuredContent: unknown) => ({
  content: [{ type: 'text', text: '# Acme' }],
  structuredContent,
});

describe('PreviewApp', () => {
  it('waits for the tool result, then shows the screen with its own design system', async () => {
    const host = renderPreview();
    expect(screen.getByRole('status').textContent).toBe('Waiting for the screen…');

    act(() => host.setResult(result({ name: 'home', spec: acmeSpec, version: 'v1' })));

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme' })).toBeTruthy();
    expect(screen.getByText('New').closest('[data-acme-root]')).toBeTruthy();
  });

  it('shows the screen of a newer result in place of the old one', async () => {
    const host = renderPreview();
    act(() => host.setResult(result({ name: 'home', spec: acmeSpec, version: 'v1' })));
    await screen.findByRole('heading', { level: 1, name: 'Acme' });

    const renamed = { ...acmeSpec, name: 'Other' };
    act(() => host.setResult(result({ name: 'other', spec: renamed, version: 'v2' })));

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme' })).toBeTruthy();
  });

  it('marks the page with the host theme', () => {
    const host = renderPreview();
    act(() => host.setTheme('dark'));

    expect(screen.getByRole('status').closest('[data-theme]')?.getAttribute('data-theme')).toBe(
      'dark',
    );
  });

  it.each([
    ['no structured content', { content: [] }, 'has no screen in it'],
    [
      'a spec of the wrong shape',
      result({ name: 'x', spec: { name: 'x' }, version: 'v1' }),
      'not a valid spec',
    ],
    ['no name or version', result({ spec: acmeSpec }), 'no screen name and version'],
    [
      'an error result',
      { isError: true, content: [{ type: 'text', text: 'There is no screen "nope".' }] },
      'There is no screen "nope".',
    ],
  ])('says so for %s', async (_case, toolResult, message) => {
    const host = renderPreview();
    act(() => host.setResult(toolResult));

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('says so when the screen’s catalog is missing', async () => {
    const host = renderPreview();
    const gone = { ...acmeSpec, designSystem: { name: 'acme', version: '2.0.0' } };
    act(() => host.setResult(result({ name: 'gone', spec: gone, version: 'v1' })));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'There is no catalogs/acme@2.0.0',
    );
  });

  it('says so when the host connection fails', () => {
    const host = renderPreview();
    act(() => host.setError('Timed out'));

    expect(screen.getByRole('alert').textContent).toBe('Timed out');
  });
});
