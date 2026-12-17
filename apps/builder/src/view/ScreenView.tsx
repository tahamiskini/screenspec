import type { Spec } from '@screen-builder/spec';
import { useEffect } from 'react';
import { Canvas } from '../canvas/Canvas.tsx';
import {
  DesignSystemProvider,
  useDesignSystem,
  useDesignSystemQuery,
} from '../design-system-context.tsx';
import { DesignSystemRoot } from '../design-system-root.tsx';
import { designSystemId } from '../design-system-source.ts';
import { withCode } from '../panels/inline-code.tsx';

/**
 * A saved screen alone, read-only, with real components (DESIGN.md §10): loads the design system the spec
 * names and puts that design system's CSS into the page itself. The live view (`/view/<name>`) and the MCP
 * App preview both show screens with it; they differ in where the spec comes from.
 */
export function ScreenView({
  name,
  spec,
  className,
  onReady,
  onError,
}: {
  name: string;
  spec: Spec;
  /** Classes for the box around the canvas: its padding, and whether it fills the page. */
  className?: string;
  /** Called once the screen is drawn. */
  onReady?: () => void;
  /** Called with the reason when the design system can't be loaded and the screen can't be drawn. */
  onError?: (message: string) => void;
}) {
  const design = useDesignSystemQuery(designSystemId(spec.designSystem));

  if (design.isPending) {
    return <PageMessage>Loading…</PageMessage>;
  }
  if (!design.data) {
    const message = design.error?.message ?? '';
    return (
      <>
        {onError && <Signal run={() => onError(message)} />}
        <PageMessage title={`Can’t show “${name}”`}>{message}</PageMessage>
      </>
    );
  }
  return (
    <DesignSystemProvider value={design.data}>
      <ScreenCanvas spec={spec} {...(className !== undefined && { className })} />
      {onReady && <Signal run={onReady} />}
    </DesignSystemProvider>
  );
}

/** Runs a callback after it mounts (and again if the callback changes): a way to tell the outside world. */
export function Signal({ run }: { run: () => void }) {
  useEffect(run, [run]);
  return null;
}

function ScreenCanvas({ spec, className }: { spec: Spec; className?: string }) {
  const { frameCss } = useDesignSystem();
  return (
    <DesignSystemRoot frameDocument={document}>
      <style>{frameCss}</style>
      <div className={className}>
        <Canvas spec={spec} />
      </div>
    </DesignSystemRoot>
  );
}

/** A short status or error message in place of a screen. An error has a title and is an alert. */
export function PageMessage({ title, children }: { title?: string; children?: string }) {
  return (
    <main className="p-8 text-[13px]">
      {title && <h1 className="m-0 mb-2 text-[15px] font-semibold">{title}</h1>}
      <p role={title ? 'alert' : 'status'} className="m-0 text-muted-foreground">
        {withCode(children)}
      </p>
    </main>
  );
}
