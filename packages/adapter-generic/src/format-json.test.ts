import { describe, expect, it } from 'vitest';
import { formatJson } from './format-json.ts';

describe('formatJson', () => {
  it('writes objects expanded and short scalar arrays on one line', () => {
    expect(formatJson({ a: 1, list: ['x', 'y'], nested: { b: [], c: {} }, none: null })).toBe(
      [
        '{',
        '  "a": 1,',
        '  "list": ["x", "y"],',
        '  "nested": {',
        '    "b": [],',
        '    "c": {}',
        '  },',
        '  "none": null',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('breaks an array of scalars that does not fit in 100 columns, and arrays of objects', () => {
    const long = Array.from({ length: 12 }, (_, index) => `HTMLAttributes${index}`);
    const text = formatJson({ long, items: [{ a: 1 }, { a: 2 }] });
    expect(text).toContain('"long": [\n    "HTMLAttributes0",');
    expect(text).toContain(
      '"items": [\n    {\n      "a": 1\n    },\n    {\n      "a": 2\n    }\n  ]',
    );
    expect(text.endsWith('\n')).toBe(true);
  });

  it('round-trips through JSON.parse and skips undefined members', () => {
    const value = { a: [1, 'two', true, null], b: { c: undefined, d: 'e' } };
    expect(JSON.parse(formatJson(value))).toEqual({ a: [1, 'two', true, null], b: { d: 'e' } });
  });
});
