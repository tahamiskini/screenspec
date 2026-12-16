/**
 * An anchored regular expression for a glob on prop names: `*` matches any run of characters and `?` one
 * character. Everything else is literal, so `on*Capture` matches `onClickCapture` and `a.b` only `a.b`.
 */
export function globToRegExp(glob: string): RegExp {
  const body = [...glob]
    .map((char) => {
      if (char === '*') return '.*';
      if (char === '?') return '.';
      return char.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
    })
    .join('');
  return new RegExp(`^${body}$`, 's');
}
