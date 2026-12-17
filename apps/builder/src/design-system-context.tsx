import { type QueryClient, queryOptions, useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';
import type { DesignSystemSource, LoadedDesignSystem } from './design-system-source.ts';

const SourceContext = createContext<DesignSystemSource | null>(null);

/** Tells the builder which design systems exist (the registry in `design-systems.ts`, or a test's own). */
export function DesignSystemSourceProvider({
  source,
  children,
}: {
  source: DesignSystemSource;
  children: ReactNode;
}) {
  return <SourceContext.Provider value={source}>{children}</SourceContext.Provider>;
}

/** The catalogs and component maps the builder can use. */
export function useDesignSystemSource(): DesignSystemSource {
  const source = useContext(SourceContext);
  if (!source) {
    throw new Error('useDesignSystemSource must be used inside <DesignSystemSourceProvider>');
  }
  return source;
}

/**
 * The query for one design system, `['design-system', 'orbit@1.0.0']`. A catalog and its component map
 * never change while the page is open, so the result is never stale.
 */
export function designSystemQuery(source: DesignSystemSource, id: string) {
  return queryOptions({
    queryKey: ['design-system', id] as const,
    queryFn: () => source.load(id),
    staleTime: Number.POSITIVE_INFINITY,
    // A missing catalog stays missing, so a failed result is kept rather than tried again on every mount.
    retryOnMount: false,
  });
}

/** Loads a design system through TanStack Query. */
export function useDesignSystemQuery(id: string) {
  return useQuery(designSystemQuery(useDesignSystemSource(), id));
}

/** Loads a design system ahead of time, so switching to a screen that uses it shows no loading state. */
export function prepareDesignSystem(
  queryClient: QueryClient,
  source: DesignSystemSource,
  id: string,
): Promise<unknown> {
  return queryClient.ensureQueryData(designSystemQuery(source, id));
}

/** A screen's design system could not be loaded, and why. */
export interface UnavailableDesignSystem {
  readonly id: string;
  readonly message: string;
}

const DesignSystemContext = createContext<LoadedDesignSystem | UnavailableDesignSystem | null>(
  null,
);

/** Makes the screen being edited's design system available to the components inside. */
export function DesignSystemProvider({
  value,
  children,
}: {
  value: LoadedDesignSystem | UnavailableDesignSystem;
  children: ReactNode;
}) {
  return <DesignSystemContext.Provider value={value}>{children}</DesignSystemContext.Provider>;
}

/** The design system, or why there is none. For the few components that must work without one. */
export function useDesignSystemState(): LoadedDesignSystem | UnavailableDesignSystem {
  const value = useContext(DesignSystemContext);
  if (!value) {
    throw new Error(
      'useDesignSystem must be used inside <EditorProvider> or <DesignSystemProvider>',
    );
  }
  return value;
}

/** The catalog and component map of the screen being edited. Only rendered when they loaded. */
export function useDesignSystem(): LoadedDesignSystem {
  const value = useDesignSystemState();
  if (!('catalog' in value)) {
    throw new Error(`Design system ${value.id} is not available: ${value.message}`);
  }
  return value;
}
