import { createTheme, type MantineColorsTuple } from '@mantine/core';

/** Press vermilion: lock-up, the primary action and issue stamps. */
const vermilion: MantineColorsTuple = [
  '#fff0ec',
  '#ffddd4',
  '#fbb9a8',
  '#f6917a',
  '#f06f53',
  '#ea5a3a',
  '#d2401f',
  '#b53519',
  '#9a2c14',
  '#7f230f',
];

/** Galley steel to press ink: the builder's neutrals. */
const ink: MantineColorsTuple = [
  '#f2f4f6',
  '#e4e7ea',
  '#c9cfd5',
  '#aab3bc',
  '#8c97a3',
  '#6e7a87',
  '#5b6672',
  '#3b4652',
  '#2b333b',
  '#1d2329',
];

/**
 * Adds the builder's colours without changing any default, so the components on the canvas still look
 * exactly like the design system ships them.
 */
export const builderTheme = createTheme({ colors: { vermilion, ink } });
