import '@mantine/core/styles.css';
import { Alert, Loader, MantineProvider } from '@mantine/core';
import { Canvas } from '../canvas/Canvas.tsx';
import { useScreen } from '../screens-queries.ts';

/**
 * `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). It is the one
 * page of the builder that loads the design system's CSS into the page itself, so it is a separate chunk.
 */
export function ViewPage({ name }: { name: string }) {
  const screen = useScreen(name);

  if (screen.isError) {
    return (
      <MantineProvider>
        <Alert color="red" m="xl" title={`Can't show "${name}"`}>
          {screen.error.message}
        </Alert>
      </MantineProvider>
    );
  }
  if (!screen.data) {
    return (
      <MantineProvider>
        <Loader m="xl" />
      </MantineProvider>
    );
  }
  return (
    <MantineProvider>
      <div className="min-h-dvh p-8">
        <Canvas spec={screen.data.spec} />
      </div>
    </MantineProvider>
  );
}
