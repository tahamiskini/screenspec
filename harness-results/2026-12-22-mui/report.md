# Accuracy harness report

- Date: 2026-12-22
- Model: claude-sonnet-5-5
- Runs: 12
- Total cost: $0.36

## By screen and condition

Scores are 0-100: mean, with the range when runs differ. A run that did not build scores 0. Off-catalog is a count, not a score: components and props the design system has but the catalog lacks. Visual is the median share of the content that differs from the saved screen at 1280 px, with the runs that pass; a dash means no run was scored (not built, no template or no Chromium). Code scores stay the main measure.

| Screen       | Condition | Runs | Builds | Components | Props      | Invalid props | Spacing    | Off-catalog   | Visual           | Cost  | Turns    | Time         |
| ------------ | --------- | ---- | ------ | ---------- | ---------- | ------------- | ---------- | ------------- | ---------------- | ----- | -------- | ------------ |
| mui-login    | mcp       | 3    | 3/3    | 100        | 100        | 100           | 100        | 0.0           | 0.00% (3/3 pass) | $0.03 | 5        | 12 (10-13) s |
| mui-login    | baseline  | 3    | 3/3    | 76 (74-80) | 62 (58-70) | 80            | 33 (0-100) | 4.0 (2.0-5.0) | 0.67% (2/3 pass) | $0.03 | 8        | 16 (15-17) s |
| mui-settings | mcp       | 3    | 3/3    | 100        | 100        | 100           | 100        | 0.0           | 0.00% (3/3 pass) | $0.02 | 5        | 10 (10-11) s |
| mui-settings | baseline  | 3    | 3/3    | 95         | 70 (68-71) | 80            | 100        | 3.3 (3.0-4.0) | 4.59% (0/3 pass) | $0.03 | 9 (8-11) | 15 (13-17) s |

## MCP versus baseline

Means over every run of each condition.

| Measure      | MCP   | Baseline | Difference |
| ------------ | ----- | -------- | ---------- |
| builds (%)   | 100.0 | 100.0    | 0.0        |
| components   | 100.0 | 85.5     | +14.5      |
| props        | 100.0 | 66.3     | +33.7      |
| invalidProps | 100.0 | 80.0     | +20.0      |
| spacing      | 100.0 | 66.7     | +33.3      |
| off-catalog  | 0.0   | 3.7      | -3.7       |
| cost         | 0.03  | 0.03     | -0.00      |
| turns        | 5.0   | 8.5      | -3.5       |
| seconds      | 10.8  | 15.5     | -4.7       |
