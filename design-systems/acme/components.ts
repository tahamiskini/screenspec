// Generated from design-system.json by `screen-builder extract`.
// Do not edit: changes are overwritten. Change design-system.json instead.
/// <reference types="@screen-builder/adapter-generic/css-inline" />
import { createComponentMap } from '@screen-builder/adapter-generic/map';
import { Alert, Badge, Button, Card, TextField, ThemeProvider } from '@acme/design-system';
import css0 from '@acme/design-system/styles.css?inline';
import designSystem from './design-system.json' with { type: 'json' };

export const componentMap = createComponentMap(
  designSystem,
  {
    Alert,
    Badge,
    Button,
    Card,
    TextField,
    CardBody: Card.Body,
    CardFooter: Card.Footer,
    CardHeader: Card.Header,
  },
  { name: 'acme', packageName: '@acme/design-system', provider: ThemeProvider },
);

export const frameCss = [css0].join('\n');
