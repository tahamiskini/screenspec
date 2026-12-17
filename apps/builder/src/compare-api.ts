/**
 * The shapes of the compare route of the dev API (`POST /api/compare/<name>`, ADR 35), shared by the dev
 * server (`server/compare-api.ts`) and the Compare panel. Types only, so the browser bundle imports nothing
 * from the screenshot package.
 */

/** The page widths the panel offers: the builder's device widths (ADR 28). */
export const COMPARE_WIDTHS = [375, 768, 1280] as const;

/** One of {@link COMPARE_WIDTHS}. */
export type CompareWidth = (typeof COMPARE_WIDTHS)[number];

/** The body of the request: the running app's page and the width to take both pictures at. */
export interface CompareRequest {
  readonly url: string;
  readonly width: CompareWidth;
}

/** A box in pixels of the compared (padded) size. */
export interface CompareRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly pixels: number;
}

/** The size of a picture in pixels. */
export interface CompareSize {
  readonly width: number;
  readonly height: number;
}

/** The answer: the verdict, and the pictures as base64 PNG text. */
export interface CompareResponse {
  readonly pass: boolean;
  /** Share of differing pixels, 0 to 1. */
  readonly share: number;
  readonly threshold: number;
  readonly regions: readonly CompareRegion[];
  readonly width: CompareWidth;
  /** The compared size: regions are in its pixels, and the pictures sit at its top left corner. */
  readonly size: CompareSize;
  readonly designSize: CompareSize;
  readonly builtSize: CompareSize;
  readonly design: string;
  readonly built: string;
  readonly diff: string;
}

/** The body of every error response. */
export interface CompareError {
  readonly code: 'invalid_request' | 'not_found' | 'capture_failed';
  readonly message: string;
}
