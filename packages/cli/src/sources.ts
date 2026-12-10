import { mantine } from '@screen-builder/adapter-mantine';
import type { DesignSystemSource } from '@screen-builder/catalog';

/** Registered design systems. Adding one means adding an entry here. */
export const SOURCES: Readonly<Record<string, DesignSystemSource>> = { mantine };
