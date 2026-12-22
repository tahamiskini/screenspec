import { type JSX, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

/** Each design system's screens load their own styles and provider, as separate apps would. */
const APPS: readonly { readonly paths: readonly string[]; readonly load: () => Promise<Page> }[] = [
  {
    paths: ['/login', '/team-members', '/login-broken'],
    load: async () => {
      const { MantineApp, routes } = await import('./mantine-routes.tsx');
      return { routes, App: MantineApp };
    },
  },
  {
    paths: ['/acme-sign-up', '/acme-account'],
    load: async () => {
      const { AcmeApp, routes } = await import('./acme-routes.tsx');
      return { routes, App: AcmeApp };
    },
  },
  {
    paths: ['/mui-login', '/mui-settings'],
    load: async () => {
      const { MuiApp, routes } = await import('./mui-routes.tsx');
      return { routes, App: MuiApp };
    },
  },
];

interface Page {
  readonly routes: Readonly<Record<string, () => JSX.Element>>;
  readonly App: (props: { children: JSX.Element }) => JSX.Element;
}

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const path = window.location.pathname;
const app = APPS.find((candidate) => candidate.paths.includes(path));

if (!app) {
  createRoot(root).render(
    <StrictMode>
      <p>Pages: {APPS.flatMap((candidate) => candidate.paths).join(', ')}</p>
    </StrictMode>,
  );
} else {
  const { routes, App } = await app.load();
  const Route = routes[path];
  if (!Route) throw new Error(`${path} has no route`);
  createRoot(root).render(
    <StrictMode>
      <App>
        <Route />
      </App>
    </StrictMode>,
  );
}
