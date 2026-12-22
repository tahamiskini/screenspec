import type { ComponentMap, ComponentMapEntry } from '@screen-builder/catalog';
import { createElement, type ElementType, type ReactNode } from 'react';
import { toImportRef } from './import-ref.ts';
import { parseDesignSystem } from './schema.ts';
import { stackEmitter } from './stack.ts';

/** What a design system's `frame.tsx` may export. */
export interface FrameModule {
  /** Wraps the canvas instead of the JSON theme's provider. Gets `children`, `frameDocument` and `env`. */
  readonly Frame?: ElementType;
  /** Changes to map entries that data can't express: an `inline` function of props, a computed `starter`. */
  readonly entries?: Readonly<Record<string, Partial<ComponentMapEntry<ElementType>>>>;
}

/** What {@link createComponentMap} needs besides the JSON and the components. */
export interface CreateComponentMapOptions {
  /** The design system's name: its folder. */
  readonly name: string;
  /** The library's package name, the default `from` of every import (the browser can't read package.json). */
  readonly packageName: string;
  /** The theme provider component named by `theme.provider` in the JSON. */
  readonly provider?: ElementType;
  /** Provider props that are not plain data, merged over those in the JSON. */
  readonly providerProps?: Readonly<Record<string, unknown>>;
  /** The design system's `frame.tsx`, when it has one. */
  readonly frame?: FrameModule;
}

/**
 * Builds the component map from `design-system.json` and the library's components, by catalog name.
 * Browser safe. Parts get no preview and everything is imported as the JSON says, from the package unless
 * an entry names another module; the frame's `entries` are applied last. The canvas provider is the
 * frame's `Frame`, else the JSON theme's provider with its props, else none. Throws when the JSON isn't
 * valid or a component has no render, which are bugs in generated code.
 */
export function createComponentMap(
  json: unknown,
  renders: Readonly<Record<string, ElementType>>,
  options: CreateComponentMapOptions,
): ComponentMap<ElementType> {
  const parsed = parseDesignSystem(json);
  if (!parsed.ok) throw new Error(`design-system.json is not valid:\n${parsed.error}`);
  const file = parsed.value;
  const parts = new Set(file.components.flatMap((entry) => entry.parts ?? []));

  const components: Record<string, ComponentMapEntry<ElementType>> = {};
  for (const entry of file.components) {
    const render = renders[entry.name];
    if (!render) throw new Error(`No component given for ${entry.name}`);
    const preview = entry.preview ?? (parts.has(entry.name) ? false : undefined);
    components[entry.name] = {
      render,
      import: toImportRef(entry.import, options.packageName),
      ...(preview === undefined ? {} : { preview }),
      ...(entry.inline === undefined ? {} : { inline: entry.inline }),
      ...(entry.starter ? { starter: entry.starter } : {}),
      ...(entry.bare ? { bare: true } : {}),
    };
  }
  for (const [name, change] of Object.entries(options.frame?.entries ?? {})) {
    const base = components[name];
    if (base) components[name] = { ...base, ...change };
  }

  const stack = stackEmitter(file.spacing, options.packageName);
  const provider = frameProvider(options, file.theme?.provider?.props);
  return {
    designSystem: options.name,
    components,
    ...(provider ? { provider } : {}),
    ...(stack ? { stack } : {}),
  };
}

function frameProvider(
  { frame, provider, providerProps }: CreateComponentMapOptions,
  jsonProps: Readonly<Record<string, unknown>> = {},
): ElementType | undefined {
  if (frame?.Frame) return frame.Frame;
  if (!provider) return undefined;
  const props = { ...jsonProps, ...providerProps };
  // biome-ignore lint/correctness/noComponentHookFactories: made once per map, so its identity is stable
  return function ThemeFrame({ children }: { children?: ReactNode }) {
    return createElement(provider, props, children);
  };
}
