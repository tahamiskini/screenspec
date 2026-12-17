/**
 * The design-systems paths this builder serves, for `main.tsx` to route by: `/design-systems` is the list,
 * `/design-systems/new` the wizard and `/design-systems/<name>` the edit page. The first group is the
 * segment after `/design-systems`, when there is one.
 */
export const DESIGN_SYSTEMS_PATH = /^\/design-systems(?:\/([^/]+))?\/?$/;
