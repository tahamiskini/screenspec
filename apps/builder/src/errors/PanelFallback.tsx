import { Button } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { outlineButton } from '../panels/chrome.ts';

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
      <p className="panel-error-title">
        <IconAlertTriangle size={16} stroke={1.75} aria-hidden />
        {panel} hit an error.
      </p>
      <p className="panel-error-message">{error.message}</p>
      <Button size="xs" variant="default" classNames={outlineButton} onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
