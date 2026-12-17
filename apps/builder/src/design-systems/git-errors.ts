/** A short heading for each reason a git operation can fail (the API's `git_*` codes), for the wizard and the edit page. */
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
};

/** The heading for an error code, or undefined for a code that isn't about git. */
export function gitErrorTitle(code: string | undefined): string | undefined {
  return code ? TITLES[code] : undefined;
}
