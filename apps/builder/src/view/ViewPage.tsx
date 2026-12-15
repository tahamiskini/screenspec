import { useScreen } from '../screens-queries.ts';
import { PageMessage, ScreenView } from './ScreenView.tsx';

/**
 * `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). The spec comes
 * from the dev API.
 */
export function ViewPage({ name }: { name: string }) {
  const screen = useScreen(name);

  if (screen.isError) {
    return <PageMessage title={`Can’t show “${name}”`}>{screen.error.message}</PageMessage>;
  }
  if (!screen.data) {
    return <PageMessage>Loading…</PageMessage>;
  }
  return <ScreenView name={name} spec={screen.data.spec} className="min-h-dvh p-8" />;
}
