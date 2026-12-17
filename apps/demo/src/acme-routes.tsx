import './acme-app.css';
import '@acme/design-system/styles.css';
import { ThemeProvider } from '@acme/design-system';
import type { JSX } from 'react';
import { AcmeAccountScreen } from './AcmeAccountScreen.tsx';
import { AcmeSignUpScreen } from './AcmeSignUpScreen.tsx';

/** The routes of the acme screens, written from the TSX export (ADR 36). */
export const routes: Readonly<Record<string, () => JSX.Element>> = {
  '/acme-sign-up': AcmeSignUpScreen,
  '/acme-account': AcmeAccountScreen,
};

/** Wraps an acme screen in the app's theme. */
export function AcmeApp({ children }: { children: JSX.Element }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
