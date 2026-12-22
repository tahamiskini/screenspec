/** A short heading for each reason a git or npm operation can fail (the API's `git_*` and `npm_*` codes), for the wizard and the edit page. */
const TITLES: Readonly<Record<string, string>> = {
  git_no_credentials: 'Git has no credentials for this host',
  git_refused: 'The host refused your credentials',
  git_not_found: 'Repository not found',
  git_unknown_ref: 'That tag does not exist',
  git_tag_moved: 'The tag moved',
  git_network: 'The host could not be reached',
  git_invalid_url: 'That URL is not usable',
  git_missing: 'Git is not installed',
  git_other: 'Git failed',
  install_failed: 'The library was cloned, but its dependencies did not install',
  npm_invalid: 'That is not usable',
  npm_not_found: 'Package not found',
  npm_unauthorized: 'The registry refused you',
  npm_network: 'The registry could not be reached',
  npm_too_new: 'Too new to install',
  npm_unknown_version: 'That version does not exist',
  npm_pnpm_missing: 'pnpm is not installed',
  npm_other: 'The install failed',
};

/** The heading for an error code, or undefined for a code that isn't about git or npm. */
export function gitErrorTitle(code: string | undefined): string | undefined {
  return code ? TITLES[code] : undefined;
}
