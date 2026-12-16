// Generated from design-system.json by `screen-builder extract`.
// Do not edit: changes are overwritten. Change design-system.json instead.
/// <reference types="@screen-builder/adapter-generic/css-inline" />
import { createComponentMap } from '@screen-builder/adapter-generic/map';
import { Button, Card, ThemeProvider } from 'kite-ui';
import Avatar from 'kite-ui/avatar';
import css0 from 'kite-ui/styles.css?inline';
import designSystem from './design-system.json' with { type: 'json' };

export const componentMap = createComponentMap(
  designSystem,
  { Button, Avatar, Card },
  { name: 'kite', packageName: 'kite-ui', provider: ThemeProvider },
);

export const frameCss = [css0].join('\n');
