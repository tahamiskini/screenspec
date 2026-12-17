import '@mantine/core/styles.css';
import { MantineProvider } from '@mantine/core';
import { type JSX, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LoginScreen as BrokenLoginScreen } from './broken/LoginScreen.tsx';
import { LoginScreen } from './LoginScreen.tsx';
import { TeamMembersScreen } from './TeamMembersScreen.tsx';

/** The routes of the demo app. `/login-broken` differs from `/login` in one place, so a comparison fails. */
const ROUTES: Readonly<Record<string, () => JSX.Element>> = {
  '/login': LoginScreen,
  '/team-members': TeamMembersScreen,
  '/login-broken': BrokenLoginScreen,
};

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const Route = ROUTES[window.location.pathname];

createRoot(root).render(
  <StrictMode>
    <MantineProvider>
      {Route ? <Route /> : <p>Pages: {Object.keys(ROUTES).join(', ')}</p>}
    </MantineProvider>
  </StrictMode>,
);
