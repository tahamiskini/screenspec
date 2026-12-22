import { err, ok, type Result } from '@screen-builder/catalog';

/**
 * Pure checks on git URLs and on text that may mention one (ADR 36 decision 4). Browser safe: the schema of
 * `design-system.json` uses {@link checkGitUrl}, and the wizard shows {@link describeGitUrl}.
 */

/** What to do instead of putting a credential in a URL. Shown wherever one is refused. */
export const CREDENTIAL_HELP =
  "Don't put a user name or token in the URL: sign in with git's credential helper instead (for example `gh auth login` or Git Credential Manager), or use an SSH URL.";

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const SCP_LIKE = /^([A-Za-z0-9._-]+)@([A-Za-z0-9.-]+):(?!\/\/)([A-Za-z0-9._~/-]+)$/;

/**
 * Checks a repository URL: `https://…` (plain `http://` only on this machine, for tests), `ssh://…` or
 * `user@host:owner/repo.git`. A user name or password in an `https://` or `http://` URL, or a password in
 * an `ssh://` one, is refused with {@link CREDENTIAL_HELP}; so is anything git could read as an option or a
 * local transport. Returns the URL, trimmed.
 */
export function checkGitUrl(text: string): Result<string, string> {
  const url = text.trim();
  if (url === '') return err('Enter the repository URL.');
  if (/\s/.test(url) || url.startsWith('-')) return err('That is not a repository URL.');
  const scp = SCP_LIKE.exec(url);
  if (scp) return ok(url);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return err(
      `Use an https:// or ssh:// URL, or the form git@host:owner/repo.git. ${CREDENTIAL_HELP}`,
    );
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    if (parsed.protocol === 'http:' && !LOOPBACK.has(parsed.hostname)) {
      return err(
        'Use an https:// URL: plain http:// is only allowed for a server on this machine.',
      );
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return err(`The URL has a user name or token in it. ${CREDENTIAL_HELP}`);
    }
    return ok(url);
  }
  if (parsed.protocol === 'ssh:') {
    if (parsed.password !== '') return err(`The URL has a password in it. ${CREDENTIAL_HELP}`);
    return ok(url);
  }
  return err('Use an https:// or ssh:// URL, or the form git@host:owner/repo.git.');
}

/** A tag or other ref name git accepts here: no leading dash (an option), no spaces or control characters. */
export function checkGitRef(ref: string): boolean {
  return /^[A-Za-z0-9_][A-Za-z0-9._/+-]*$/.test(ref) && !ref.includes('..');
}

/** A full object name, SHA-1 or SHA-256. */
export const COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * `host/owner/repo` of a repository URL, without a `.git` suffix, as the design systems list shows it
 * (`git: github.com/acme/ui@v1.2.0`). Falls back to the text with credentials removed.
 */
export function describeGitUrl(url: string): string {
  const scp = SCP_LIKE.exec(url);
  const [host, repository] = scp ? [scp[2], scp[3]] : hostAndPath(url);
  if (!host) return scrubSecrets(url);
  return `${host}/${(repository ?? '').replace(/^\/+/, '').replace(/\.git$/, '')}`.replace(
    /\/$/,
    '',
  );
}

function hostAndPath(url: string): [string?, string?] {
  try {
    const parsed = new URL(url);
    return [parsed.host, parsed.pathname];
  } catch {
    return [];
  }
}

const TOKEN_PATTERNS: readonly RegExp[] = [
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{10,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bnpm_[A-Za-z0-9]{20,}/g,
];

/**
 * Removes what must never be shown or stored from text that git, pnpm or a server printed (defence in depth,
 * since Screen Builder never passes a credential itself): the user name and password in any URL,
 * `Authorization` headers, `password=`, `token=` and `secret=` values, `.npmrc` settings (`_authToken=`,
 * `_auth=`, `_password=`, also as `//registry.example.com/:_authToken=...` and as JSON), and strings shaped
 * like GitHub, GitLab, npm and Slack tokens.
 */
export function scrubSecrets(text: string): string {
  let scrubbed = text
    .replace(/\b([A-Za-z][A-Za-z0-9+.-]*:\/\/)[^/\s@]*@/g, '$1')
    .replace(/^(\s*(?:Proxy-)?Authorization\s*:).*$/gim, '$1 [removed]')
    .replace(/\b(Basic|Bearer)\s+[A-Za-z0-9._~+/=-]{8,}/g, '$1 [removed]')
    // pnpm's own masking of a header it sent keeps the first four characters of the token: `Bearer abcd[hidden]`
    .replace(/\b(Basic|Bearer)\s+[^\s[\]]*\[hidden\]/g, '$1 [removed]')
    .replace(/\b(password|passwd|token|secret|access_token)=[^\s&'"]+/gi, '$1=[removed]')
    .replace(/(_authToken|_auth|_password)(\s*=\s*)[^\s'"]*/gi, '$1$2[removed]')
    .replace(/"(_authToken|_auth|_password|token|password)"\s*:\s*"[^"]*"/gi, '"$1": "[removed]"');
  for (const pattern of TOKEN_PATTERNS) scrubbed = scrubbed.replace(pattern, '[removed]');
  return scrubbed;
}

/** How many lines of a command's output are kept for display. */
const MAX_OUTPUT_LINES = 60;

/**
 * The lines of a command's output that are safe to show (ADR 34 decision 8): {@link scrubSecrets} is applied,
 * lines that mention `_authToken`, `_auth` or `_password` (an `.npmrc` setting echoed in an error) are
 * removed altogether, blank lines go, and only the last `max` lines are kept.
 */
export function scrubOutputLines(text: string, max = MAX_OUTPUT_LINES): string[] {
  return scrubSecrets(text)
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== '' && !/_auth|_password/i.test(line))
    .slice(-max);
}
