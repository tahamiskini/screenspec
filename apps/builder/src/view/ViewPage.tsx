import type { Spec } from '@screen-builder/spec';
import { Canvas } from '../canvas/Canvas.tsx';
import {
  DesignSystemProvider,
  useDesignSystem,
  useDesignSystemQuery,
} from '../design-system-context.tsx';
import { DesignSystemRoot } from '../design-system-root.tsx';
import { designSystemId } from '../design-system-source.ts';
import { withCode } from '../panels/inline-code.tsx';
import { useScreen } from '../screens-queries.ts';

/**
 * `/view/<name>`: a saved screen alone, read-only, with real components (DESIGN.md §10). It loads the
 * design system the screen names and puts that design system's CSS into the page itself.
 */
export function ViewPage({ name }: { name: string }) {
  const screen = useScreen(name);

  if (screen.isError) {
    return <PageMessage title={`Can’t show “${name}”`}>{screen.error.message}</PageMessage>;
  }
  if (!screen.data) {
    return <PageMessage>Loading…</PageMessage>;
  }
  return <ViewScreen name={name} spec={screen.data.spec} />;
}

function ViewScreen({ name, spec }: { name: string; spec: Spec }) {
  const design = useDesignSystemQuery(designSystemId(spec.designSystem));

  if (design.isPending) {
    return <PageMessage>Loading…</PageMessage>;
  }
  if (!design.data) {
    return <PageMessage title={`Can’t show “${name}”`}>{design.error?.message ?? ''}</PageMessage>;
  }
  return (
    <DesignSystemProvider value={design.data}>
      <ViewCanvas spec={spec} />
    </DesignSystemProvider>
  );
}

function ViewCanvas({ spec }: { spec: Spec }) {
  const { frameCss } = useDesignSystem();
  return (
    <DesignSystemRoot frameDocument={document}>
      <style>{frameCss}</style>
      <div className="min-h-dvh p-8">
        <Canvas spec={spec} />
      </div>
    </DesignSystemRoot>
  );
}

function PageMessage({ title, children }: { title?: string; children?: string }) {
  return (
    <main className="p-8 text-[13px]">
      {title && <h1 className="m-0 mb-2 text-[15px] font-semibold">{title}</h1>}
      <p role={title ? 'alert' : 'status'} className="m-0 text-muted-foreground">
        {withCode(children)}
      </p>
    </main>
  );
}
