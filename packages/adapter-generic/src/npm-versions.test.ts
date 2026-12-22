import { describe, expect, it } from 'vitest';
import {
  checkExactVersion,
  checkPackageName,
  compareVersions,
  DEFAULT_MINIMUM_RELEASE_AGE_MINUTES,
  describeReleaseAge,
  listPackageVersions,
} from './npm-versions.ts';

describe('checkPackageName', () => {
  it.each([
    ['clsx', true],
    ['@mui/material', true],
    ['  @acme/design-system  ', true],
    ['react-dom', true],
    ['lodash.debounce', true],
    ['@scope/a.b_c~d', true],
    ['', false],
    ['@acme', false],
    ['@acme/', false],
    ['@/ui', false],
    ['@a/b/c', false],
    ['a/b', false],
    ['-rf', false],
    ['--registry=http://evil', false],
    ['.hidden', false],
    ['_private', false],
    ['@acme/.ui', false],
    ['has space', false],
    ['semi;colon', false],
    ['a..b', false],
    ['https://evil.example/x.tgz', false],
    ['file:../x', false],
    ['x'.repeat(215), false],
  ])('%j is valid: %s', (name, valid) => {
    expect(checkPackageName(name).ok).toBe(valid);
  });

  it('returns the name trimmed', () => {
    expect(checkPackageName(' @mui/material ')).toEqual({ ok: true, value: '@mui/material' });
  });
});

describe('checkExactVersion', () => {
  it.each([
    ['9.6.0', true],
    ['1.0.0-beta.1', true],
    ['2.0.0-next.0+build.5', true],
    ['^1.0.0', false],
    ['~1.0.0', false],
    ['1.x', false],
    ['1.0', false],
    ['latest', false],
    ['>=1.0.0', false],
    ['01.0.0', false],
    ['1.0.0 || 2.0.0', false],
    ['--force', false],
  ])('%j is exact: %s', (version, exact) => {
    expect(checkExactVersion(version).ok).toBe(exact);
  });
});

describe('compareVersions', () => {
  it('orders by number, a pre-release before its release, and numeric identifiers by value', () => {
    const shuffled = [
      '1.10.0',
      '1.2.0',
      '2.0.0-rc.1',
      '2.0.0',
      '2.0.0-rc.10',
      '2.0.0-rc.2',
      '1.2.0-a',
    ];
    expect([...shuffled].sort(compareVersions)).toEqual([
      '1.2.0-a',
      '1.2.0',
      '1.10.0',
      '2.0.0-rc.1',
      '2.0.0-rc.2',
      '2.0.0-rc.10',
      '2.0.0',
    ]);
  });
});

describe('listPackageVersions', () => {
  // The clock is fixed: 2026-12-17 12:00 UTC; the default release age is one day
  const now = new Date('2026-12-17T12:00:00.000Z');
  const metadata = {
    versions: ['9.5.0', '9.6.0', '9.7.0-beta.1', '9.7.0', '9.7.1', '8.0.0', '10.0.0-next.0'],
    time: {
      created: '2020-01-01T00:00:00.000Z',
      '8.0.0': '2025-01-01T00:00:00.000Z',
      '9.5.0': '2026-11-01T00:00:00.000Z',
      '9.6.0': '2026-12-10T08:00:00.000Z',
      '9.7.0-beta.1': '2026-12-16T00:00:00.000Z',
      '9.7.0': '2026-12-16T13:00:00.000Z',
      '9.7.1': '2026-12-17T09:00:00.000Z',
      '10.0.0-next.0': '2026-12-01T00:00:00.000Z',
    },
    distTags: { latest: '9.7.1', next: '10.0.0-next.0' },
  };

  it('lists newest first, marks versions younger than the release age as too new, and hides pre-releases', () => {
    const list = listPackageVersions(metadata, {
      now,
      minimumReleaseAgeMinutes: DEFAULT_MINIMUM_RELEASE_AGE_MINUTES,
    });
    expect(list.versions.map(({ version, tooNew }) => [version, tooNew])).toEqual([
      ['9.7.1', true],
      ['9.7.0', true],
      ['9.6.0', false],
      ['9.5.0', false],
      ['8.0.0', false],
    ]);
    expect(list.hiddenPrereleases).toBe(2);
    expect(list.latest).toBe('9.7.1');
    expect(list.versions[0]).toMatchObject({ latest: true, published: '2026-12-17T09:00:00.000Z' });
  });

  it('shows pre-releases when asked', () => {
    const list = listPackageVersions(metadata, {
      now,
      minimumReleaseAgeMinutes: 1440,
      prereleases: true,
    });
    expect(list.versions.map(({ version }) => version)).toEqual([
      '10.0.0-next.0',
      '9.7.1',
      '9.7.0',
      '9.7.0-beta.1',
      '9.6.0',
      '9.5.0',
      '8.0.0',
    ]);
    expect(list.versions.find(({ version }) => version === '9.7.0-beta.1')).toMatchObject({
      prerelease: true,
      tooNew: false,
    });
    expect(list.hiddenPrereleases).toBe(0);
  });

  // At 12:00: 9.7.1 is 3 hours (180 minutes) old, 9.7.0 is 23 hours (1380), 9.6.0 is 7 days 4 hours (10320)
  it.each([
    [0, []],
    [179, []],
    [180, []],
    [181, ['9.7.1']],
    [1440, ['9.7.1', '9.7.0']],
    [10320, ['9.7.1', '9.7.0']],
    [10321, ['9.7.1', '9.7.0', '9.6.0']],
  ])('with a release age of %i minutes these are too new: %j', (minutes, tooNew) => {
    const list = listPackageVersions(metadata, { now, minimumReleaseAgeMinutes: minutes });
    expect(list.versions.filter((version) => version.tooNew).map(({ version }) => version)).toEqual(
      tooNew,
    );
  });

  it('does not call a version without a publish time too new, and skips what is not a version', () => {
    const list = listPackageVersions(
      {
        versions: ['1.0.0', 'not-a-version', '1.0.1'],
        time: { '1.0.1': '2026-12-17T11:59:00.000Z' },
        distTags: {},
      },
      { now, minimumReleaseAgeMinutes: 1440 },
    );
    expect(list.versions.map(({ version, tooNew }) => [version, tooNew])).toEqual([
      ['1.0.1', true],
      ['1.0.0', false],
    ]);
    expect(list.latest).toBeUndefined();
  });

  it('shows the latest tag even when it is a pre-release', () => {
    const list = listPackageVersions(
      { versions: ['1.0.0-rc.1'], time: {}, distTags: { latest: '1.0.0-rc.1' } },
      { now, minimumReleaseAgeMinutes: 1440 },
    );
    expect(list.versions.map(({ version }) => version)).toEqual(['1.0.0-rc.1']);
  });
});

describe('describeReleaseAge', () => {
  it.each([
    [1440, '1 day'],
    [2880, '2 days'],
    [60, '1 hour'],
    [180, '3 hours'],
    [90, '90 minutes'],
    [1, '1 minute'],
  ])('%i minutes is %s', (minutes, text) => {
    expect(describeReleaseAge(minutes)).toBe(text);
  });
});
