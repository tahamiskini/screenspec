import { Alert, Loader } from '@mantine/core';
import { Canvas } from '../canvas/Canvas.tsx';
import { useScreen } from '../screens-queries.ts';

/** `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). */
export function ViewPage({ name }: { name: string }) {
  const screen = useScreen(name);

  if (screen.isError) {
    return (
      <Alert color="red" m="xl" title={`Can't show "${name}"`}>
        {screen.error.message}
      </Alert>
    );
  }
  if (!screen.data) {
    return <Loader m="xl" />;
  }
  return (
    <div className="view-page">
      <Canvas spec={screen.data.spec} />
    </div>
  );
}
