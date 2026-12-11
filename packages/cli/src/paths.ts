import path from 'node:path';

/** True when `target` is `parent` or inside it. Both must be absolute. */
export function isInside(parent: string, target: string): boolean {
  const relative = path.relative(parent, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/**
 * A path for the text of a file in `fromDir`: relative (forward slashes) when both are inside `root`,
 * otherwise absolute, so a project outside the repository gets a path that works from anywhere.
 */
export function pathFrom(fromDir: string, target: string, root: string): string {
  if (!isInside(root, fromDir) || !isInside(root, target)) {
    return target.split(path.sep).join('/');
  }
  return path.relative(fromDir, target).split(path.sep).join('/') || '.';
}

/** A path to print: relative to `cwd` when inside it, otherwise absolute. */
export function pathForDisplay(target: string, cwd: string): string {
  return isInside(cwd, target) ? path.relative(cwd, target) || target : target;
}
