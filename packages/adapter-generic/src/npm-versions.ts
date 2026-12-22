import { err, ok, type Result } from '@screen-builder/catalog';

/**
 * Pure helpers for the npm source (ADR 34 decision 8, ADR 36): names, versions, and the minimum release age.
 * Browser safe: the wizard validates what is typed with {@link checkPackageName}.
 */

/**
 * pnpm 11's default `minimumReleaseAge`, in minutes: one day. Read from pnpm 11.11's own defaults
 * (`"minimum-release-age": 24 * 60` in its `pnpm.mjs`; `pnpm config get minimum-release-age` prints
 * `undefined` while nothing sets it, so the default has to be known here). A setting in
 * `pnpm-workspace.yaml` or `.npmrc` wins; `0` turns the check off.
 */
export const DEFAULT_MINIMUM_RELEASE_AGE_MINUTES = 24 * 60;

const NAME_PART = /^[A-Za-z0-9~][A-Za-z0-9._~-]*$/;

/**
 * Checks an npm package name: `name` or `@scope/name`, at most 214 characters, characters that are safe in a
 * URL and in a folder name, and nothing a command line could read as an option (no leading dash). Returns the
 * name, trimmed.
 */
export function checkPackageName(text: string): Result<string, string> {
  const name = text.trim();
  if (name === '') return err('Enter the npm package name, for example @acme/ui.');
  if (name.length > 214) return err('An npm package name has at most 214 characters.');
  const scoped = name.startsWith('@');
  const parts = scoped ? name.slice(1).split('/') : [name];
  const valid = parts.length === (scoped ? 2 : 1) && parts.every((part) => NAME_PART.test(part));
  if (!valid || name.includes('..')) {
    return err(
      `"${name}" is not an npm package name: use @scope/name or name, with letters, digits and . _ ~ - (not starting with a dot, an underscore or a dash).`,
    );
  }
  return ok(name);
}

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Checks that `text` is one exact semantic version (`1.2.3`, `1.2.3-beta.1`), not a range or a tag. */
export function checkExactVersion(text: string): Result<string, string> {
  const version = text.trim();
  return SEMVER.test(version)
    ? ok(version)
    : err(`"${version}" is not an exact version such as 1.2.3: ranges and tags are not accepted.`);
}

/** Whether a version has a pre-release part (`2.0.0-next.0`). */
export function isPrerelease(version: string): boolean {
  return SEMVER.exec(version)?.[4] !== undefined;
}

function compareIdentifiers(a: string, b: string): number {
  const numeric = /^\d+$/;
  if (numeric.test(a) && numeric.test(b)) return Number(a) - Number(b);
  if (numeric.test(a)) return -1;
  if (numeric.test(b)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Semantic-version order, oldest first: numbers, then a pre-release before its release. Not a version: after all versions. */
export function compareVersions(a: string, b: string): number {
  const left = SEMVER.exec(a);
  const right = SEMVER.exec(b);
  if (!left || !right) return left ? -1 : right ? 1 : a.localeCompare(b);
  for (const index of [1, 2, 3] as const) {
    const difference = Number(left[index]) - Number(right[index]);
    if (difference !== 0) return difference;
  }
  const [leftPre, rightPre] = [left[4], right[4]];
  if (leftPre === rightPre) return 0;
  if (leftPre === undefined) return 1;
  if (rightPre === undefined) return -1;
  const [leftIds, rightIds] = [leftPre.split('.'), rightPre.split('.')];
  for (let index = 0; index < Math.max(leftIds.length, rightIds.length); index++) {
    const [x, y] = [leftIds[index], rightIds[index]];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const difference = compareIdentifiers(x, y);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** What `pnpm view <package> time versions dist-tags --json` answers, reduced to what is used. */
export interface PackageMetadata {
  readonly versions: readonly string[];
  /** Publish time of each version (and `created`, `modified`), ISO 8601. */
  readonly time: Readonly<Record<string, string>>;
  readonly distTags: Readonly<Record<string, string>>;
}

/** One published version, as the wizard lists it. */
export interface PackageVersion {
  readonly version: string;
  /** When it was published (ISO 8601), when the registry says. */
  readonly published?: string;
  /** True when it is younger than the minimum release age, so pnpm would refuse it. */
  readonly tooNew: boolean;
  readonly prerelease: boolean;
  /** The version the `latest` tag points at. */
  readonly latest: boolean;
}

/** The versions of a package that can be offered. */
export interface PackageVersionList {
  /** Newest first, by version number. */
  readonly versions: readonly PackageVersion[];
  /** The `latest` tag's version, when there is one. */
  readonly latest?: string;
  /** Pre-releases left out because they weren't asked for. */
  readonly hiddenPrereleases: number;
}

/** Options of {@link listPackageVersions}. */
export interface ListOptions {
  /** The time now. Injected so tests have a fixed clock. */
  readonly now: Date;
  /** pnpm's `minimumReleaseAge`, in minutes. `0` means nothing is too new. */
  readonly minimumReleaseAgeMinutes: number;
  /** Include pre-releases. Default false. */
  readonly prereleases?: boolean;
}

/**
 * The versions to offer, newest first, each with its publish time and whether it is too new for the minimum
 * release age. A version with no publish time is not too new, as pnpm's `minimum-release-age-ignore-missing-time`
 * default treats it. Pre-releases are hidden unless asked for (the `latest` tag's version is always shown).
 */
export function listPackageVersions(
  metadata: PackageMetadata,
  options: ListOptions,
): PackageVersionList {
  const latest = metadata.distTags.latest;
  const cutoff = options.now.getTime() - options.minimumReleaseAgeMinutes * 60_000;
  let hiddenPrereleases = 0;
  const versions: PackageVersion[] = [];
  for (const version of metadata.versions) {
    if (!SEMVER.test(version)) continue;
    const prerelease = isPrerelease(version);
    if (prerelease && !options.prereleases && version !== latest) {
      hiddenPrereleases++;
      continue;
    }
    const published = metadata.time[version];
    const publishedAt = published === undefined ? Number.NaN : Date.parse(published);
    versions.push({
      version,
      ...(published === undefined ? {} : { published }),
      tooNew:
        options.minimumReleaseAgeMinutes > 0 && !Number.isNaN(publishedAt) && publishedAt > cutoff,
      prerelease,
      latest: version === latest,
    });
  }
  versions.sort((a, b) => compareVersions(b.version, a.version));
  return { versions, ...(latest === undefined ? {} : { latest }), hiddenPrereleases };
}

/** A release age as people say it: `1 day`, `3 hours`, `90 minutes`. */
export function describeReleaseAge(minutes: number): string {
  const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;
  if (minutes > 0 && minutes % 1440 === 0) return plural(minutes / 1440, 'day');
  if (minutes > 0 && minutes % 60 === 0) return plural(minutes / 60, 'hour');
  return plural(minutes, 'minute');
}
