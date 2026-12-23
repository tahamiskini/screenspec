import { afterAll, beforeAll, expect, it } from 'vitest';
import { openBrowser, type ScreenBrowser } from './capture.ts';
import { type PageStep, runSteps } from './steps.ts';

const PAGE = `data:text/html,${encodeURIComponent(`
  <label>Email <input id="email"></label>
  <button id="send" disabled>Send invitation</button>
  <p id="out"></p>
  <script>
    email.oninput = () => { send.disabled = !email.value.includes('@'); };
    send.onclick = () => { out.textContent = 'Sent to ' + email.value; email.value = ''; };
  </script>`)}`;

let browser: ScreenBrowser;
beforeAll(async () => {
  const opened = await openBrowser();
  if (!opened.ok) throw new Error(opened.error);
  browser = opened.value;
});
afterAll(() => browser?.close());

const fill = { fill: 'Email', with: 'a@b.c' };

it.each<[string, PageStep[], string | undefined]>([
  [
    'passes when every step holds',
    [
      { expectDisabled: 'Send' },
      fill,
      { expectEnabled: 'Send' },
      { click: 'Send' },
      { expectText: 'Sent to a@b.c' },
      { expectValue: 'Email', is: '' },
    ],
    undefined,
  ],
  ['a button in the wrong state', [{ expectEnabled: 'Send' }], 'step 1: "Send" is disabled'],
  ['a missing text', [fill, { expectText: 'Sent' }], 'step 2: no text "Sent"'],
  ['a wrong value', [fill, { expectValue: 'Email', is: '' }], 'step 2: "Email" is "a@b.c", not ""'],
])('%s', async (_name, steps, error) => {
  const result = await runSteps(browser, PAGE, steps);
  expect(result.ok ? undefined : result.error).toBe(error);
});
