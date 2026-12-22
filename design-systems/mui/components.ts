// Generated from design-system.json by `screen-builder extract`.
// Do not edit: changes are overwritten. Change design-system.json instead.
/// <reference types="@screen-builder/adapter-generic/css-inline" />
import { createComponentMap } from '@screen-builder/adapter-generic/map';
import {
  Alert,
  Button,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  Chip,
  TextField,
  ThemeProvider,
  Typography,
} from '@mui/material';
import designSystem from './design-system.json' with { type: 'json' };
import * as frame from './frame.tsx';

export const componentMap = createComponentMap(
  designSystem,
  { Alert, Button, Card, Chip, TextField, Typography, CardActions, CardContent, CardHeader },
  { name: 'mui', packageName: '@mui/material', provider: ThemeProvider, frame },
);

export const frameCss = '';
