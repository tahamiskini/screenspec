import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  comparisonFiles,
  DEFAULT_PREVIEW,
  formatComparison,
  parseCompareArgs,
  parseScreenshotArgs,
} from './visual.ts';

describe('parseScreenshotArgs', () => {
  it('has defaults', () => {
    expect(parseScreenshotArgs(['login'])).toEqual({
      ok: true,
      value: { name: 'login', width: 1280, preview: DEFAULT_PREVIEW, screens: 'screens' },
    });
  });

  it('reads every flag', () => {
    const parsed = parseScreenshotArgs([
      'login',
      '--width',
      '375',
      '--out',
      'a.png',
      '--preview',
      'p.html',
      '--screens',
      'fixtures/screens',
    ]);
    expect(parsed).toEqual({
      ok: true,
      value: {
        name: 'login',
        width: 375,
        out: 'a.png',
        preview: 'p.html',
        screens: 'fixtures/screens',
      },
    });
  });

  it.each([
    ['no name', [], 'give the name'],
    ['two names', ['a', 'b'], 'give one screen name'],
    ['a width that is not offered', ['login', '--width', '500'], '--width: a width is one of'],
    ['a width that is not a number', ['login', '--width', 'wide'], '--width'],
    ['an unknown flag', ['login', '--nope'], "Unknown option '--nope'"],
  ])('rejects %s', (_case, args, message) => {
    const parsed = parseScreenshotArgs(args);
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toContain(message);
  });
});

describe('parseCompareArgs', () => {
  it('has defaults', () => {
    expect(parseCompareArgs(['login', '--url', 'http://localhost:5173/login'])).toEqual({
      ok: true,
      value: {
        name: 'login',
        url: 'http://localhost:5173/login',
        widths: [1280],
        threshold: 0.01,
        out: 'screenshots',
        preview: DEFAULT_PREVIEW,
        screens: 'screens',
      },
    });
  });

  it('reads a list of widths and a threshold', () => {
    const parsed = parseCompareArgs([
      'login',
      '--url',
      'http://localhost:5173/login',
      '--width',
      '375,768,1280',
      '--threshold',
      '0.05',
      '--out',
      'shots',
    ]);
    expect(parsed.ok && parsed.value).toMatchObject({
      widths: [375, 768, 1280],
      threshold: 0.05,
      out: 'shots',
    });
  });

  it.each([
    ['no url', ['login'], '--url'],
    ['a url that is not one', ['login', '--url', 'localhost:5173'], '--url'],
    [
      'a width in the list that is not offered',
      ['login', '--url', 'http://x.test', '--width', '375,400'],
      '--width',
    ],
    ['a threshold above 1', ['login', '--url', 'http://x.test', '--threshold', '2'], '--threshold'],
    ['no name', ['--url', 'http://x.test'], 'give the name'],
  ])('rejects %s', (_case, args, message) => {
    const parsed = parseCompareArgs(args);
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toContain(message);
  });
});

describe('comparisonFiles', () => {
  it('names the four pictures of a width', () => {
    expect(comparisonFiles('shots', 'login', 768)).toEqual({
      design: path.join('shots', 'login-768-design.png'),
      built: path.join('shots', 'login-768-built.png'),
      diff: path.join('shots', 'login-768-diff.png'),
      sideBySide: path.join('shots', 'login-768-side-by-side.png'),
    });
  });
});

describe('formatComparison', () => {
  const files = comparisonFiles('shots', 'login', 1280);
  const base = {
    width: 1280,
    height: 800,
    designSize: { width: 1280, height: 800 },
    builtSize: { width: 1280, height: 800 },
    differentPixels: 0,
    contentArea: 102_400,
    share: 0,
    threshold: 0.01,
    pass: true,
    regions: [],
    diff: new Uint8Array(),
    sideBySide: new Uint8Array(),
  };

  it.each([
    [
      'a pass',
      base,
      [
        '1280px: pass  0.00% of the content differs (limit 1.00%)',
        `  side by side: ${files.sideBySide}`,
      ],
    ],
    [
      'a failure with regions and different heights',
      {
        ...base,
        builtSize: { width: 1280, height: 900 },
        share: 0.0312,
        pass: false,
        regions: [
          { x: 10, y: 20, width: 100, height: 40, pixels: 3000 },
          { x: 0, y: 800, width: 1280, height: 100, pixels: 90 },
        ],
      },
      [
        '1280px: FAIL  3.12% of the content differs (limit 1.00%)',
        '  sizes differ: design 1280x800, built 1280x900',
        '  region x=10 y=20 100x40 (3000 px)',
        '  region x=0 y=800 1280x100 (90 px)',
        `  side by side: ${files.sideBySide}`,
      ],
    ],
  ])('prints %s', (_case, comparison, lines) => {
    expect(formatComparison(1280, comparison, files)).toEqual(lines);
  });
});
