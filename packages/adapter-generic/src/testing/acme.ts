/**
 * The acme fixture as test servers publish it: where it is, and the one visible change that makes 1.1.0
 * from 1.0.0, shared by the git server ({@link file://./git-server.ts}) and the npm registry.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** `fixtures/acme-design-system`. */
export const ACME_FIXTURE = path.resolve(
  import.meta.dirname,
  '../../../../fixtures/acme-design-system',
);

/** What changes in 1.1.0: a new `brand` badge tone, built into the committed output. */
export const ACME_NEW_TONE = 'brand';

function replaceIn(file: string, from: string, to: string): void {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(from)) throw new Error(`${file} does not contain ${from}`);
  writeFileSync(file, text.replace(from, to));
}

/**
 * Turns a copy of the fixture at 1.0.0 into 1.1.0: the version is bumped and the badge gets the
 * {@link ACME_NEW_TONE} tone, in `dist/badge.d.ts` and `dist/styles.css`. Every badge also gets a
 * `data-acme-release` attribute, so a test can tell which version's code drew it.
 */
export function releaseAcme110(folder: string): void {
  replaceIn(path.join(folder, 'package.json'), '"version": "1.0.0"', '"version": "1.1.0"');
  replaceIn(
    path.join(folder, 'dist/badge.d.ts'),
    "'neutral' | 'info'",
    `'neutral' | '${ACME_NEW_TONE}' | 'info'`,
  );
  replaceIn(
    path.join(folder, 'dist/badge.js'),
    '_jsx("span", {',
    `_jsx("span", { 'data-acme-release': '1.1.0',`,
  );
  const styles = path.join(folder, 'dist/styles.css');
  writeFileSync(
    styles,
    `${readFileSync(styles, 'utf8')}\n.acme-badge-${ACME_NEW_TONE} {\n  background: #5b3df5;\n  color: #fff;\n}\n`,
  );
}
