import { randomUUID } from 'node:crypto';
import { link, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

/** How long {@link withFileLock} waits, and when it takes over a lock nobody will release. */
export interface FileLockTimes {
  /** Give up after waiting this long for another holder. Default 5000. */
  readonly waitMs?: number;
  /** A lock this old is abandoned, even when its owner can't be checked. Default 30000. */
  readonly staleMs?: number;
}

/** What {@link withFileLock} returns: the result of `run`, or nothing when the lock stayed taken. */
export type Locked<T> = { readonly locked: true; readonly value: T } | { readonly locked: false };

const POLL_MS = 10;

/**
 * Runs `run` while holding `lockFile`, so only one process at a time gets in. The lock is a file created
 * with "fail if it exists", which the file system does as one step. It names its owner, so the lock of a
 * process that died is taken over at once. `run` gets `isHeld`, to call right before its last write: false
 * means the lock was taken over (this process was paused past `staleMs`), so it must not write.
 */
export async function withFileLock<T>(
  lockFile: string,
  run: (isHeld: () => Promise<boolean>) => Promise<T>,
  { waitMs = 5000, staleMs = 30_000 }: FileLockTimes = {},
): Promise<Locked<T>> {
  const mine = JSON.stringify({ pid: process.pid, host: hostname(), token: randomUUID() });
  const isHeld = async () => (await readText(lockFile)) === mine;
  const deadline = Date.now() + waitMs;

  while (!(await create(lockFile, mine))) {
    if (await removeAbandoned(lockFile, staleMs)) continue;
    if (Date.now() >= deadline) return { locked: false };
    await sleep(POLL_MS + Math.random() * POLL_MS);
  }
  try {
    return { locked: true, value: await run(isHeld) };
  } finally {
    if (await isHeld()) await rm(lockFile, { force: true });
  }
}

async function create(lockFile: string, text: string): Promise<boolean> {
  try {
    await writeFile(lockFile, text, { flag: 'wx' });
    return true;
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false;
    throw error;
  }
}

/** Removes the lock when its owner is gone. Returns whether it is worth trying to take it right away. */
async function removeAbandoned(lockFile: string, staleMs: number): Promise<boolean> {
  const seen = await readText(lockFile);
  const age = await ageOf(lockFile);
  if (seen === undefined || age === undefined) return true;
  if (age < staleMs && !ownerIsDead(seen)) return false;

  // Renaming is one step, so of several processes that saw the dead lock only one moves it
  const aside = `${lockFile}.${randomUUID()}.tmp`;
  try {
    await rename(lockFile, aside);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return true;
    throw error;
  }
  // Another process replaced the dead lock between the read and the rename: give its lock back
  if ((await readText(aside)) !== seen) await link(aside, lockFile).catch(() => undefined);
  await rm(aside, { force: true });
  return true;
}

/** Whether the lock's owner ran on this machine and no longer does. Unreadable or foreign locks: false. */
function ownerIsDead(text: string): boolean {
  let owner: { pid?: unknown; host?: unknown } | null;
  try {
    owner = JSON.parse(text);
  } catch {
    return false; // created a moment ago and not written yet
  }
  if (typeof owner?.pid !== 'number' || owner.host !== hostname()) return false;
  try {
    process.kill(owner.pid, 0); // signal 0 only asks whether the process exists
    return false;
  } catch (error) {
    return codeOf(error) === 'ESRCH';
  }
}

async function readText(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return undefined;
    throw error;
  }
}

async function ageOf(file: string): Promise<number | undefined> {
  try {
    return Date.now() - (await stat(file)).mtimeMs;
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return undefined;
    throw error;
  }
}

function codeOf(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}
