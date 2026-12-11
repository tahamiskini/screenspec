import type { ExportedFile } from './export-file.ts';

/** Saves a file through the browser's download flow. */
export function downloadText({ filename, text, mimeType }: ExportedFile): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
