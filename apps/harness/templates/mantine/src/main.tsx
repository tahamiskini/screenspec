import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import { type ComponentType, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as screenModule from './Screen.tsx';

/** The screen the agent wrote: its default export, else the one component it exports by name. */
function pickScreen(): ComponentType | undefined {
  const exports: Record<string, unknown> = { ...screenModule };
  if (typeof exports.default === 'function') return exports.default as ComponentType;
  const components = Object.values(exports).filter((value) => typeof value === 'function');
  return components[0] as ComponentType | undefined;
}

const Screen = pickScreen();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <MantineProvider>{Screen ? <Screen /> : null}</MantineProvider>
  </StrictMode>,
);
