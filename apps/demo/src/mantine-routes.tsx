import '@mantine/core/styles.css';
import { MantineProvider } from '@mantine/core';
import type { JSX } from 'react';
import { LoginScreen as BrokenLoginScreen } from './broken/LoginScreen.tsx';
import { LoginScreen } from './LoginScreen.tsx';
import { TeamMembersScreen } from './TeamMembersScreen.tsx';

/** The routes of the Mantine screens. `/login-broken` differs from `/login` in one place, so a comparison fails. */
export const routes: Readonly<Record<string, () => JSX.Element>> = {
  '/login': LoginScreen,
  '/team-members': TeamMembersScreen,
  '/login-broken': BrokenLoginScreen,
};

/** Wraps a Mantine screen in the app's provider. */
export function MantineApp({ children }: { children: JSX.Element }) {
  return <MantineProvider>{children}</MantineProvider>;
}
