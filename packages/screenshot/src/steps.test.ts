import { afterAll, describe, expect, it } from 'vitest';
import { openBrowser } from './capture.ts';
import { type PageStep, runSteps } from './steps.ts';

const PAGE = `data:text/html,${encodeURIComponent(`
  <label>Email <input id="email"></label>
  <button id="send" disabled>Send invitation</button>
  <p id="out"></p>
  <script>
    email.oninput = () => { send.disabled = !email.value.includes('@'); };
    send.onclick = () => { out.textContent = 'Sent to ' + email.value; email.value = ''; };
  </script>`)}`;

const opened = await openBrowser();
afterAll(async () => {
  if (opened.ok) await opened.value.close();
});

const fill = { fill: 'Email', with: 'a@b.c' };

// `pnpm check` works without a browser; on GitHub a missing one is a failure
describe.skipIf(!opened.ok && !process.env.CI)('runSteps in Chromium', () => {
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
    [
      'a wrong value',
      [fill, { expectValue: 'Email', is: '' }],
      'step 2: "Email" is "a@b.c", not ""',
    ],
  ])(
    '%s',
    async (_name, steps, error) => {
      if (!opened.ok) throw new Error(opened.error);
      const result = await runSteps(opened.value, PAGE, steps);
      expect(result.ok ? undefined : result.error).toBe(error);
    },
    20_000,
  );
});
