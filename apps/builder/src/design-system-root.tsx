import type { ReactNode } from 'react';
import { useDesignSystem } from './design-system-context.tsx';

/**
 * Wraps a screen in its design system's provider (theme, root element, floating content), which the
 * component map supplies. A design system without a provider gets the children as they are.
 */
export function DesignSystemRoot({
  frameDocument,
  env = 'default',
  children,
}: {
  /** The document the screen is shown in: the canvas frame's, or the page's. */
  frameDocument: Document;
  /** `'test'` in jsdom tests, where floating content renders in place. */
  env?: 'default' | 'test';
  children: ReactNode;
}) {
  const { componentMap } = useDesignSystem();
  const Provider = componentMap.provider;
  return Provider ? (
    <Provider frameDocument={frameDocument} env={env}>
      {children}
    </Provider>
  ) : (
    children
  );
}
