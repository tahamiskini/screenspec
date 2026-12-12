import { useEffect, useState } from 'react';

/** The size of the canvas well's content box (inside its padding). */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * The size of the canvas well that `anchor` (the sheet, or the bar above it) belongs to. Effect: the size
 * comes from the DOM and changes with the window and the panels.
 */
export function useWellSize(anchor: Element | null): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const well = anchor?.closest('[data-canvas-column]')?.querySelector('[data-canvas-well]');
    if (!well || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(well);
    return () => observer.disconnect();
  }, [anchor]);
  return size;
}
