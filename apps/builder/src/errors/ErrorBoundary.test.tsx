// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary.tsx';

afterEach(cleanup);

let broken = true;

function Child() {
  if (broken) {
    throw new Error('boom');
  }
  return <p>child is fine</p>;
}

describe('ErrorBoundary', () => {
  it('shows the fallback for a throwing child, leaves siblings alone, and retries', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      broken = true;
      render(
        <>
          <p>sibling</p>
          <ErrorBoundary
            fallback={(error, reset) => (
              <div role="alert">
                {error.message}
                <button type="button" onClick={reset}>
                  Try again
                </button>
              </div>
            )}
          >
            <Child />
          </ErrorBoundary>
        </>,
      );

      expect(screen.getByRole('alert').textContent).toContain('boom');
      expect(screen.getByText('sibling')).toBeTruthy();

      broken = false;
      await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
      expect(screen.getByText('child is fine')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    } finally {
      consoleError.mockRestore();
    }
  });
});
