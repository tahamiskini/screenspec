// @vitest-environment jsdom
import type { Spec } from '@screen-builder/spec';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DesignSystemProvider } from '../design-system-context.tsx';
import * as mantine from '../testing/mantine.ts';
import { Canvas } from './Canvas.tsx';

afterEach(cleanup);

describe('a node wrapper in the read-only view', () => {
  it.each([
    ['takes on a min-width in px', '64px', '64px'],
    ['has none when the component has none', undefined, ''],
  ])('%s', (_label, minWidth, expected) => {
    const spec = {
      specVersion: 1,
      designSystem: mantine.catalog.designSystem,
      name: 'Wrapper',
      layout: 'single-column',
      regions: { header: [], main: [{ id: 'n1', component: 'Button' }] },
    } as unknown as Spec;
    const entry = mantine.componentMap.components.Button;
    if (!entry) throw new Error('The test design system has no Button');
    const designSystem = {
      ...mantine.mantine,
      componentMap: {
        ...mantine.mantine.componentMap,
        components: {
          Button: {
            ...entry,
            render: () => (
              <button type="button" style={{ minWidth }}>
                Ok
              </button>
            ),
          },
        },
      },
    };
    const { container } = render(
      <DesignSystemProvider value={designSystem}>
        <Canvas spec={spec} />
      </DesignSystemProvider>,
    );
    expect(container.querySelector<HTMLElement>('.node-static')?.style.minWidth).toBe(expected);
  });
});
