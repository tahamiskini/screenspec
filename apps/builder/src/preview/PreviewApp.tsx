import { useSyncExternalStore } from 'react';
import { PageMessage, ScreenView, Signal } from '../view/ScreenView.tsx';
import { markCaptureError, markCaptureReady } from './capture-mode.ts';
import type { PreviewSource } from './preview-source.ts';
import { readScreen } from './read-screen.ts';

/**
 * The MCP App preview (ADR 33): shows the screen a `preview_screen` tool result carries, with the same
 * components as the live view. The host's theme colours the page around the screen, never the screen.
 *
 * In `capture` mode (ADR 35) a picture-taking browser handed the screen over: it is drawn with no padding,
 * as a built app has none, and `<html>` gets `data-capture-ready` once it is drawn or `data-capture-error`
 * with the reason when it can't be.
 */
export function PreviewApp({
  source,
  capture = false,
}: {
  source: PreviewSource;
  capture?: boolean;
}) {
  const { result, theme, error } = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const screen = result && readScreen(result);

  return (
    <div
      data-theme={theme}
      className="data-[theme=dark]:bg-[#1c1b19] data-[theme=dark]:text-[#e8e6df]"
    >
      <PreviewBody
        capture={capture}
        {...(error !== undefined && { error })}
        {...(screen !== undefined && { screen })}
      />
    </div>
  );
}

function PreviewBody({
  capture,
  error,
  screen,
}: {
  capture: boolean;
  error?: string;
  screen?: ReturnType<typeof readScreen>;
}) {
  if (error !== undefined) {
    return <PageMessage title="Can’t connect to the host">{error}</PageMessage>;
  }
  if (!screen) {
    return <PageMessage>Waiting for the screen…</PageMessage>;
  }
  if (!screen.ok) {
    return (
      <>
        {capture && <Signal run={() => reportError(screen.error)} />}
        <PageMessage title="Can’t show this screen">{screen.error}</PageMessage>
      </>
    );
  }
  const { name, spec } = screen.value;
  // Keyed, so a new screen or version starts from fresh state.
  return (
    <ScreenView
      key={`${name}@${screen.value.version}`}
      name={name}
      spec={spec}
      {...(capture ? { onReady: reportReady, onError: reportError } : { className: 'p-4' })}
    />
  );
}

const reportReady = () => markCaptureReady(document.documentElement);
const reportError = (message: string) => markCaptureError(document.documentElement, message);
