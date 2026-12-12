import type { ComponentMap } from '@screen-builder/catalog';
import { acmeCatalog } from '@screen-builder/spec/testing';
import type { ElementType, ReactNode } from 'react';
import { withBuiltinParts } from '../canvas/builtin-parts.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';

/**
 * A second design system for tests, made of plain HTML elements, so no second real design system is
 * needed. Its catalog is `acme@1.0.0` from the spec package's fixtures.
 */
const componentMap: ComponentMap<ElementType> = {
  designSystem: 'acme',
  // Marks where the provider ran, so a test can see it wrapped the screen.
  provider: ({ children }: { children: ReactNode }) => <div data-acme-root="">{children}</div>,
  components: {
    Panel: {
      render: ({ tone, children }: { tone?: string; children?: ReactNode }) => (
        <section data-tone={tone}>{children}</section>
      ),
      import: { from: '@acme/ui', name: 'Panel' },
    },
    Heading: {
      render: ({ level = 1, children }: { level?: number; children?: ReactNode }) => {
        const Tag = `h${level}` as 'h1';
        return <Tag>{children}</Tag>;
      },
      import: { from: '@acme/ui', name: 'Heading' },
    },
    Chip: {
      render: ({ label, kind }: { label?: string; kind?: string }) => (
        <span data-kind={kind}>{label}</span>
      ),
      import: { from: '@acme/ui/chip', name: 'Chip' },
    },
  },
};

export const acme: LoadedDesignSystem = {
  id: 'acme@1.0.0',
  ...withBuiltinParts({ catalog: acmeCatalog, componentMap }),
  frameCss: '',
  installedVersion: '1.0.0',
};
