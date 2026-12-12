import { createTheme } from '@mantine/core';

/**
 * The builder adds nothing to Mantine's theme: the canvas shares the provider, so any default changed here
 * would change the components being designed. The chrome is styled with classNames and builder.css.
 */
export const builderTheme = createTheme({});
