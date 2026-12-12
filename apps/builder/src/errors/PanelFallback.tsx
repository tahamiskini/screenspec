import { IconAlertTriangle } from '@tabler/icons-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert.tsx';
import { Button } from '../ui/button.tsx';
import { cn } from '../ui/cn.ts';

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
    <Alert variant="destructive" className="m-2">
      <AlertTitle>
        <IconAlertTriangle size={16} stroke={1.75} className="text-danger" aria-hidden />
        {panel} hit an error.
      </AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
      <Button onClick={reset}>Try again</Button>
    </Alert>
  );
}

/** The fallback for the whole builder: the message and a way to reload the page. */
export function AppFallback({ error, className }: { error: Error; className?: string }) {
  return (
    <Alert variant="destructive" className={cn('mx-auto my-12 max-w-120', className)}>
      <AlertTitle>
        <IconAlertTriangle size={16} stroke={1.75} className="text-danger" aria-hidden />
        The builder hit an error.
      </AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </Alert>
  );
}
