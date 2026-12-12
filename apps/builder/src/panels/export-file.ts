import type { StackEmitter } from '@screen-builder/catalog';
import { SCREEN_NAME } from '@screen-builder/screens-store/browser';
import {
  type ImportTable,
  type Spec,
  type SpecIssue,
  toMarkdown,
  toTsx,
} from '@screen-builder/spec';

/** The export formats offered in the toolbar. */
export type ExportFormat = 'markdown' | 'tsx' | 'json';

/** The formats in the order the Export menu lists them, with their labels. */
export const EXPORT_FORMATS: readonly { format: ExportFormat; label: string }[] = [
  { format: 'markdown', label: 'Markdown (.md)' },
  { format: 'tsx', label: 'TSX (.tsx)' },
  { format: 'json', label: 'JSON (.screen.json)' },
];

/** What an export needs from the editor. */
export interface ExportInput {
  readonly spec: Spec;
  readonly issues: readonly SpecIssue[];
  /** The screen's file name, empty until it is named. */
  readonly screenName: string;
  /** How to import each component, from the design system's component map (`componentMap.components`). */
  readonly imports: ImportTable;
  /** How the design system writes a `@stack` (`componentMap.stack`). Absent: a `div` with an inline style. */
  readonly stack?: StackEmitter | undefined;
}

/** An export ready to download. */
export interface ExportedFile {
  readonly filename: string;
  readonly text: string;
  readonly mimeType: string;
}

/** The file name without extension: the screen's file name, else a slug of the spec's name, else "screen". */
function baseName({ spec, screenName }: ExportInput): string {
  if (SCREEN_NAME.test(screenName)) {
    return screenName;
  }
  const slug = spec.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return slug || 'screen';
}

/** Renders the screen as a file in one format. Pure: the caller decides how to save it. */
export function exportFile(format: ExportFormat, input: ExportInput): ExportedFile {
  const base = baseName(input);
  switch (format) {
    case 'markdown':
      return {
        filename: `${base}.md`,
        text: toMarkdown(input.spec, input.issues),
        mimeType: 'text/markdown',
      };
    case 'tsx':
      return {
        filename: `${base}.tsx`,
        text: toTsx(input.spec, input.imports, input.stack),
        mimeType: 'text/plain',
      };
    case 'json':
      return {
        filename: `${base}.screen.json`,
        text: `${JSON.stringify(input.spec, null, 2)}\n`,
        mimeType: 'application/json',
      };
  }
}
