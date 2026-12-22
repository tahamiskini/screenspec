// @vitest-environment jsdom
import { acmeSpec } from '@screen-builder/spec/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesignSystemSourceProvider } from '../design-system-context.tsx';
import { acme } from '../testing/acme.tsx';
import { emptySpec, mantine } from '../testing/mantine.ts';
import { setUpBuilderEnvironment } from '../testing/render-builder.tsx';
import { ViewPage } from './ViewPage.tsx';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

const rows = emptySpec('Rows');
const rowsSpec = {
  ...rows,
  regions: {
    ...rows.regions,
    main: [
      { id: 'n1', component: 'Title', slots: { children: ['Heading'] } },
      { id: 'n2', component: 'Button', slots: { children: ['Go'] } },
      { id: 'n3', component: 'Button', props: { fullWidth: true }, slots: { children: ['Wide'] } },
    ],
  },
};

const spaced = {
  ...rows,
  name: 'Spaced',
  regions: {
    ...rows.regions,
    main: [
      {
        id: 'n1',
        component: '@stack',
        props: { direction: 'row', gap: 'sm', align: 'center', justify: 'between', grow: true },
        slots: {
          children: [
            { id: 'n2', component: 'Button', slots: { children: ['One'] } },
            { id: 'n3', component: 'Button', slots: { children: ['Two'] } },
          ],
        },
      },
    ],
  },
};

const files = {
  spaced: JSON.stringify(spaced),
  rows: JSON.stringify(rowsSpec),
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

  it('wraps components like the builder canvas does, so only inline ones keep their size', async () => {
    renderView('rows');

    await screen.findByText('Heading');
    const wrapper = (name: string) => screen.getByText(name).closest('.node-static');
    expect(wrapper('Heading')?.hasAttribute('data-inline')).toBe(false);
    expect(wrapper('Go')?.hasAttribute('data-inline')).toBe(true);
    expect(wrapper('Wide')?.hasAttribute('data-inline')).toBe(false);
    // Direct children of the region, where the stylesheet stretches the ones that are not inline.
    expect(wrapper('Heading')?.parentElement?.classList.contains('region')).toBe(true);
  });

  it('shows a stack as a flex box with the gap and alignment it names, and the layout spacing', async () => {
    const { container } = renderView('spaced');

    const one = await screen.findByText('One');
    const stack = one.closest('.stack') as HTMLElement;
    expect(stack.style.flexDirection).toBe('row');
    expect(stack.style.gap).toBe('8px');
    expect(stack.style.alignItems).toBe('center');
    expect(stack.dataset.align).toBe('center');
    expect(stack.style.justifyContent).toBe('space-between');
    expect(stack.dataset.grow).toBe('true');
    expect(stack.dataset.direction).toBe('row');
    expect(one.closest('.node-static')?.parentElement).toBe(stack);
    expect(screen.getByText('Two').closest('.stack')).toBe(stack);
    const canvasElement = container.querySelector<HTMLElement>('.canvas');
    expect(canvasElement?.style.getPropertyValue('--region-gap')).toBe('12px');
  });

  it('says so when the screen’s catalog is missing', async () => {
    renderView('gone');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'This screen uses acme 2.0.0. There is no catalogs/acme@2.0.0 here. If it was just added, reload this page.',
    );
    expect(screen.getByRole('heading', { name: 'Can’t show “gone”' })).toBeTruthy();
  });

  it('says so when there is no such screen', async () => {
    renderView('nope');

    expect((await screen.findByRole('alert')).textContent).toContain('no screen "nope"');
  });

  it('has no Compare panel on the plain page, which the harness takes its picture from', async () => {
    renderView('home');

    await screen.findByRole('heading', { level: 1, name: 'Acme' });
    expect(screen.queryByRole('region', { name: 'Compare with your app' })).toBeNull();
  });

  it('shows the Compare panel above the screen with ?compare', async () => {
    window.history.replaceState(null, '', '/view/home?compare');
    renderView('home');

    expect(await screen.findByRole('region', { name: 'Compare with your app' })).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme' })).toBeTruthy();
  });
});
