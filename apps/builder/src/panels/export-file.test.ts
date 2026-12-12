import { toMarkdown, toTsx, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, componentMap, emptySpec } from '../testing/mantine.ts';
import { type ExportFormat, exportFile } from './export-file.ts';

const spec = emptySpec('My Cool Screen!');
const issues = validate(spec, catalog);
const imports = componentMap.components;

const cases: [string, ExportFormat, string, string, string, string][] = [
  ['named file', 'markdown', 'login', 'login.md', 'text/markdown', toMarkdown(spec, issues)],
  ['named file', 'tsx', 'login', 'login.tsx', 'text/plain', toTsx(spec, imports)],
  [
    'named file',
    'json',
    'login',
    'login.screen.json',
    'application/json',
    `${JSON.stringify(spec, null, 2)}\n`,
  ],
  [
    'unnamed, slug of the spec name',
    'json',
    '',
    'my-cool-screen.screen.json',
    'application/json',
    '',
  ],
  ['invalid file name', 'markdown', 'Not Valid', 'my-cool-screen.md', 'text/markdown', ''],
];

describe('exportFile', () => {
  it.each(cases)('%s: %s', (_label, format, screenName, filename, mimeType, text) => {
    const file = exportFile(format, { spec, issues, screenName, imports });
    expect(file.filename).toBe(filename);
    expect(file.mimeType).toBe(mimeType);
    if (text) {
      expect(file.text).toBe(text);
    }
  });

  it.each([
    ['', 'screen'],
    ['!!!', 'screen'],
    ['  Team Members  ', 'team-members'],
  ])('falls back for the spec name %j', (name, base) => {
    expect(
      exportFile('markdown', { spec: { ...spec, name }, issues, screenName: '', imports }).filename,
    ).toBe(`${base}.md`);
  });

  it('round-trips the JSON export', () => {
    const file = exportFile('json', { spec, issues, screenName: '', imports });
    expect(JSON.parse(file.text)).toEqual(spec);
    expect(file.text.endsWith('}\n')).toBe(true);
  });
});
