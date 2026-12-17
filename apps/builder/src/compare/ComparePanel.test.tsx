// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompareResponse } from '../compare-api.ts';
import { createQueryClient } from '../screens-queries.ts';
import { installBrowserShims } from '../testing/render-builder.tsx';
import { ComparePanel } from './ComparePanel.tsx';
import { compareUrlKey } from './use-compare.ts';

const PNG = 'iVBORw0KGgo=';

const base: CompareResponse = {
  pass: true,
  share: 0.0012,
  threshold: 0.01,
  regions: [],
  width: 1280,
  size: { width: 1280, height: 800 },
  designSize: { width: 1280, height: 800 },
  builtSize: { width: 1280, height: 800 },
  design: PNG,
  built: PNG,
  diff: PNG,
};

const failing: CompareResponse = {
  ...base,
  pass: false,
  share: 0.0432,
  regions: [
    { x: 40, y: 120, width: 300, height: 60, pixels: 900 },
    { x: 10, y: 600, width: 50, height: 20, pixels: 100 },
  ],
};

/** Stubs fetch with one answer and returns the calls it got. */
function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPanel() {
  installBrowserShims();
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ComparePanel name="login" />
    </QueryClientProvider>,
  );
}

async function compare(url = 'http://localhost:5190/login') {
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox', { name: 'URL of your app' }), url);
  await user.click(screen.getByRole('button', { name: 'Compare' }));
  return user;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ComparePanel', () => {
  it('is a section with a heading, a URL field, a width select and a Compare button', () => {
    renderPanel();

    const section = screen.getByRole('region', { name: 'Compare with your app' });
    expect(within(section).getByRole('textbox', { name: 'URL of your app' })).toBeTruthy();
    expect(within(section).getByRole('combobox', { name: 'Page width' }).textContent).toContain(
      '1280',
    );
    expect(within(section).getByRole('button', { name: 'Compare' })).toBeTruthy();
  });

  it('posts the URL and width to the compare route and shows a pass with its share', async () => {
    const fetchMock = stubFetch(200, base);
    renderPanel();
    await compare();

    expect(await screen.findByText('Pass')).toBeTruthy();
    expect(screen.getByText(/0\.12% of pixels differ \(limit 1\.00%\)/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Regions that differ/ })).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/compare/login');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'content-type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({
      url: 'http://localhost:5190/login',
      width: 1280,
    });
  });

  it('shows a fail with the share and lists the regions', async () => {
    stubFetch(200, failing);
    renderPanel();
    await compare();

    expect(await screen.findByText('Fail')).toBeTruthy();
    expect(screen.getByText(/4\.32% of pixels differ/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Regions that differ (2)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1. x 40, y 120, 300 by 60 px' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '2. x 10, y 600, 50 by 20 px' })).toBeTruthy();
  });

  it('marks a region when it is chosen', async () => {
    stubFetch(200, failing);
    renderPanel();
    const user = await compare();

    const region = await screen.findByRole('button', { name: /^1\. x 40/ });
    expect(region.getAttribute('aria-pressed')).toBe('false');
    await user.click(region);
    expect(region.getAttribute('aria-pressed')).toBe('true');
  });

  it('offers side by side, overlay and difference views', async () => {
    stubFetch(200, failing);
    renderPanel();
    const user = await compare();

    await screen.findByText('Fail');
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Side by side', 'Overlay', 'Difference']);
    expect(screen.getByRole('img', { name: 'Design' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Your app' })).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Overlay' }));
    expect(screen.getByRole('img', { name: 'Your app over the design' })).toBeTruthy();
    const slider = screen.getByRole('slider', { name: /Your app shows up to/ });
    expect(slider.getAttribute('aria-valuetext')).toBe('50% of the width');
    // jsdom has no arrow-key stepping for a range input, so set the value the way the browser would.
    fireEvent.change(slider, { target: { value: '70' } });
    expect(slider.getAttribute('aria-valuetext')).toBe('70% of the width');

    await user.click(screen.getByRole('tab', { name: 'Difference' }));
    expect(screen.getByRole('img', { name: 'Difference' })).toBeTruthy();
  });

  it('shows the message when the server can’t compare', async () => {
    stubFetch(422, {
      code: 'capture_failed',
      message: 'Chromium is not installed. Run `pnpm exec playwright install chromium`.',
    });
    renderPanel();
    await compare();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Chromium is not installed.');
    expect(screen.queryByText('Pass')).toBeNull();
  });

  it('says it is comparing while it waits', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    renderPanel();
    await compare();

    expect((await screen.findByRole('status')).textContent).toBe('Comparing…');
    expect((screen.getByRole('button', { name: 'Compare' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('remembers the URL per screen', async () => {
    stubFetch(200, base);
    const first = renderPanel();
    await compare('http://localhost:5190/login');
    await waitFor(() =>
      expect(localStorage.getItem(compareUrlKey('login'))).toBe('http://localhost:5190/login'),
    );
    first.unmount();

    renderPanel();
    expect(
      (screen.getByRole('textbox', { name: 'URL of your app' }) as HTMLInputElement).value,
    ).toBe('http://localhost:5190/login');
  });
});
