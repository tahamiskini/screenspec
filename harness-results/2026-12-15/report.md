# Accuracy harness report

- Date: 2026-12-15
- Model: claude-sonnet-5-5
- Runs: 24
- Total cost: $1.11

## By screen and condition

Scores are 0-100: mean, with the range when runs differ. A run that did not build scores 0. Off-catalog is a count, not a score: components and props the design system has but the catalog lacks.

| Screen            | Condition | Runs | Builds | Components  | Props        | Invalid props | Spacing     | Off-catalog      | Cost  | Turns      | Time         |
| ----------------- | --------- | ---- | ------ | ----------- | ------------ | ------------- | ----------- | ---------------- | ----- | ---------- | ------------ |
| login             | mcp       | 3    | 3/3    | 100         | 100          | 100           | 100         | 0.0              | $0.02 | 5 (5-6)    | 9 (8-9) s    |
| login             | baseline  | 3    | 3/3    | 80          | 73 (56-100)  | 100           | 67          | 1.0              | $0.03 | 8 (7-10)   | 11 (10-13) s |
| project-dashboard | mcp       | 3    | 3/3    | 99 (98-100) | 100 (99-100) | 100           | 78 (62-100) | 1.3 (0.0-3.0)    | $0.08 | 6          | 18 (18-19) s |
| project-dashboard | baseline  | 3    | 3/3    | 84 (83-85)  | 74 (71-79)   | 100           | 21 (18-27)  | 24.0 (23.0-25.0) | $0.06 | 10         | 22 (22-22) s |
| shadcn-login      | mcp       | 3    | 3/3    | 100         | 100          | 100           | 100         | 0.0              | $0.04 | 9 (9-10)   | 13 (12-13) s |
| shadcn-login      | baseline  | 3    | 3/3    | 90 (85-96)  | 87 (79-92)   | 100           | 87 (67-100) | 1.3 (1.0-2.0)    | $0.06 | 14 (13-15) | 20 (19-21) s |
| team-members      | mcp       | 3    | 3/3    | 100         | 100          | 100           | 100         | 0.0              | $0.04 | 7 (6-9)    | 12 (11-14) s |
| team-members      | baseline  | 3    | 3/3    | 88 (87-91)  | 63 (61-66)   | 90            | 0           | 13.7 (13.0-14.0) | $0.04 | 9 (8-10)   | 17 (16-19) s |

## MCP versus baseline

Means over every run of each condition.

| Measure      | MCP   | Baseline | Difference |
| ------------ | ----- | -------- | ---------- |
| builds (%)   | 100.0 | 100.0    | 0.0        |
| components   | 99.7  | 85.3     | +14.4      |
| props        | 99.9  | 74.3     | +25.6      |
| invalidProps | 100.0 | 97.5     | +2.5       |
| spacing      | 94.5  | 43.7     | +50.8      |
| off-catalog  | 0.3   | 10.0     | -9.7       |
| cost         | 0.05  | 0.05     | -0.00      |
| turns        | 6.9   | 10.3     | -3.4       |
| seconds      | 12.9  | 17.5     | -4.7       |
