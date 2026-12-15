import { createHash } from 'node:crypto';

/** The version stamp of a screen file: the first 16 hex characters of the SHA-256 of its text. */
export function versionOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}
