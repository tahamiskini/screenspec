# Accuracy harness report

- Date: 2026-12-15
- Model: claude-sonnet-5-5
- Runs: 30
- Total cost: $1.47

## By screen and condition

Scores are 0-100: mean, with the range when runs differ. A run that did not build scores 0. Off-catalog is a count, not a score: components and props the design system has but the catalog lacks.

| Screen            | Condition | Runs | Builds | Components | Props       | Invalid props | Spacing      | Off-catalog      | Cost  | Turns      | Time         |
| ----------------- | --------- | ---- | ------ | ---------- | ----------- | ------------- | ------------ | ---------------- | ----- | ---------- | ------------ |
| login             | mcp       | 3    | 3/3    | 100        | 100         | 100           | 100          | 0.0              | $0.03 | 7 (5-8)    | 10 (9-11) s  |
| login             | baseline  | 3    | 3/3    | 80         | 73 (56-100) | 100           | 67           | 1.0              | $0.02 | 9 (7-10)   | 12 (10-14) s |
| project-dashboard | mcp       | 3    | 3/3    | 100        | 100         | 100           | 100          | 0.0              | $0.07 | 7 (5-8)    | 21 (18-22) s |
| project-dashboard | baseline  | 3    | 3/3    | 83 (82-84) | 72 (71-74)  | 87 (60-100)   | 19 (14-24)   | 24.0 (21.0-26.0) | $0.06 | 9 (9-10)   | 23 (22-24) s |
| shadcn-login      | mcp       | 3    | 3/3    | 100        | 100         | 100           | 100          | 0.0              | $0.03 | 8 (8-9)    | 13 (12-14) s |
| shadcn-login      | baseline  | 3    | 3/3    | 91 (85-96) | 79 (73-91)  | 97 (90-100)   | 72 (62-88)   | 2.7 (2.0-3.0)    | $0.05 | 13 (13-14) | 18 (17-19) s |
| shadcn-settings   | mcp       | 3    | 3/3    | 100        | 100         | 100           | 100 (99-100) | 0.0              | $0.07 | 9 (8-10)   | 22 (19-24) s |
| shadcn-settings   | baseline  | 3    | 3/3    | 88 (78-93) | 58 (54-66)  | 100           | 50 (37-56)   | 24.7 (19.0-30.0) | $0.07 | 14         | 22 (21-23) s |
| team-members      | mcp       | 3    | 3/3    | 100        | 100         | 100           | 100          | 0.0              | $0.04 | 7 (5-9)    | 14 (12-15) s |
| team-members      | baseline  | 3    | 3/3    | 89 (87-90) | 57 (55-59)  | 90            | 0            | 16.3 (15.0-17.0) | $0.04 | 8 (8-9)    | 17 (16-18) s |

## MCP versus baseline

Means over every run of each condition.

| Measure      | MCP   | Baseline | Difference |
| ------------ | ----- | -------- | ---------- |
| builds (%)   | 100.0 | 100.0    | 0.0        |
| components   | 100.0 | 86.1     | +13.9      |
| props        | 100.0 | 67.9     | +32.1      |
| invalidProps | 100.0 | 94.7     | +5.3       |
| spacing      | 99.9  | 41.4     | +58.5      |
| off-catalog  | 0.0   | 13.7     | -13.7      |
| cost         | 0.05  | 0.05     | +0.00      |
| turns        | 7.7   | 10.8     | -3.1       |
| seconds      | 15.9  | 18.3     | -2.4       |
