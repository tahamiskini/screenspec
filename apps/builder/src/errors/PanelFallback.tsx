import { Button } from '@mantine/core';

/** The fallback for a panel that threw: what failed, the message, and a way to try again. */
export function PanelFallback({
  panel,
  error,
  reset,
}: {
  panel: string;
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="panel-error" role="alert">
      <p className="panel-error-title">{panel} hit an error.</p>
      <p className="panel-error-message">{error.message}</p>
      <Button size="xs" variant="default" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
