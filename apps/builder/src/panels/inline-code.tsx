import type { ReactNode } from 'react';

/** Splits `text` on backtick spans: the parts between backticks become `<code>`, the rest stays text. */
export function withCode(text: string | undefined): ReactNode {
  if (text === undefined) {
    return undefined;
  }
  const parts = text.split(/`([^`]*)`/);
  return parts.map((part, index) =>
    // The split alternates text, code, text, ...; parts never reorder, so the index is a stable key.
    index % 2 === 1 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: see above
      <code key={index} className="rounded-sm bg-desk/70 px-1 font-mono text-xs text-ink">
        {part}
      </code>
    ) : (
      part
    ),
  );
}
