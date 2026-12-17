import { ComparePanel } from '../compare/ComparePanel.tsx';
import { useScreen } from '../screens-queries.ts';
import { PageMessage, ScreenView } from './ScreenView.tsx';

/**
 * `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). The spec comes
 * from the dev API. With `?compare` in the URL a Compare panel (ADR 35) sits above the screen; the plain
 * page is unchanged, since the harness takes its baseline pictures from it.
 */
export function ViewPage({ name }: { name: string }) {
  const screen = useScreen(name);
  const compare = new URLSearchParams(window.location.search).has('compare');

  if (screen.isError) {
    return <PageMessage title={`Can’t show “${name}”`}>{screen.error.message}</PageMessage>;
  }
  if (!screen.data) {
    return <PageMessage>Loading…</PageMessage>;
  }
  return (
    <>
      {compare && <ComparePanel key={name} name={name} />}
      <ScreenView name={name} spec={screen.data.spec} className="min-h-dvh p-8" />
    </>
  );
}
