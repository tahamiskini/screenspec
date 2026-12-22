import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { withFileLock } from './file-lock.ts';

const newLock = async () => path.join(await mkdtemp(path.join(tmpdir(), 'lock-')), 'login.lock');

const ownedBy = (pid: number, host = hostname()) => JSON.stringify({ pid, host, token: 'other' });

/** The pid of a process that has already ended. */
const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid;

/** Runs `count` holders at once and returns the most that were ever inside together. */
async function mostInside(lockFile: string, count: number) {
  let inside = 0;
  let most = 0;
  const results = await Promise.all(
    Array.from({ length: count }, () =>
      withFileLock(lockFile, async () => {
        most = Math.max(most, ++inside);
        await sleep(1);
        inside--;
      }),
    ),
  );
  expect(results.every((result) => result.locked)).toBe(true);
  return most;
}

describe('withFileLock', () => {
  it('lets one holder in at a time and leaves no files', async () => {
    const lockFile = await newLock();
    expect(await mostInside(lockFile, 20)).toBe(1);
    expect(await readdir(path.dirname(lockFile))).toEqual([]);
  });

  it('releases the lock when the work throws', async () => {
    const lockFile = await newLock();
    await expect(
      withFileLock(lockFile, () => Promise.reject(new Error('disk full'))),
    ).rejects.toThrow('disk full');
    expect(await readdir(path.dirname(lockFile))).toEqual([]);
  });

  it('takes over the lock of a process that died, still one holder at a time', async () => {
    const lockFile = await newLock();
    await writeFile(lockFile, ownedBy(deadPid()));
    expect(await mostInside(lockFile, 20)).toBe(1);
    expect(await readdir(path.dirname(lockFile))).toEqual([]);
  });

  it.each([
    ['a running process', ownedBy(process.pid)],
    ['another machine', ownedBy(1, 'another-machine')],
    ['an owner that is not written yet', ''],
  ])('waits for %s, then gives up and leaves its lock', async (_owner, text) => {
    const lockFile = await newLock();
    await writeFile(lockFile, text);
    let ran = false;
    const result = await withFileLock(lockFile, async () => (ran = true), { waitMs: 50 });
    expect({ result, ran }).toEqual({ result: { locked: false }, ran: false });
    expect(await readFile(lockFile, 'utf8')).toBe(text);
  });

  it('takes over a lock that is too old, whoever owns it', async () => {
    const lockFile = await newLock();
    await writeFile(lockFile, ownedBy(1, 'another-machine'));
    const minuteAgo = new Date(Date.now() - 60_000);
    await utimes(lockFile, minuteAgo, minuteAgo);
    const result = await withFileLock(lockFile, async () => 'in', { waitMs: 50 });
    expect(result).toEqual({ locked: true, value: 'in' });
  });

  it('tells a holder that its lock was taken over, and leaves the new lock alone', async () => {
    const lockFile = await newLock();
    const result = await withFileLock(lockFile, async (isHeld) => {
      const before = await isHeld();
      await writeFile(lockFile, ownedBy(process.pid));
      return [before, await isHeld()];
    });
    expect(result).toEqual({ locked: true, value: [true, false] });
    expect(await readFile(lockFile, 'utf8')).toBe(ownedBy(process.pid));
  });
});
