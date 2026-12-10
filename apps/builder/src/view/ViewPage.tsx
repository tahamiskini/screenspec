import { Alert, Loader } from '@mantine/core';
import type { Spec } from '@screen-builder/spec';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Canvas } from '../canvas/Canvas.tsx';

/** `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). */
export function ViewPage({ name }: { name: string }) {
  const [state, setState] = useState<{ spec?: Spec; error?: string }>({});

  useEffect(() => {
    let current = true;
    void api.load(name).then((loaded) => {
      if (current) {
        setState(loaded.ok ? { spec: loaded.value.spec } : { error: loaded.message });
      }
    });
    return () => {
      current = false;
    };
  }, [name]);

  if (state.error) {
    return (
      <Alert color="red" m="xl" title={`Can't show "${name}"`}>
        {state.error}
      </Alert>
    );
  }
  if (!state.spec) {
    return <Loader m="xl" />;
  }
  return (
    <div className="view-page">
      <Canvas spec={state.spec} />
    </div>
  );
}
