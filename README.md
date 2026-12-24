# Spec Kit vs OpenSpec vs BMAD: one ticket, 32 runs

Data and scripts for the article
[Spec Kit vs OpenSpec vs BMAD: I Ran the Same Ticket 32 Times](https://alekseialeinikov.com/en/blog/topics/programming/spec-kit-vs-openspec-vs-bmad).

One billing ticket was given to a coding agent with GitHub Spec Kit 1.5.1, OpenSpec 2.4.2, BMAD Method 7.3.0 and
with no spec tool. A set of acceptance tests that no agent saw decided which runs were correct.

## What is here

| Path | What |
|---|---|
| `base/` | The starting project: `src/subscriptions.ts`, five tests, Vitest, TypeScript, Stryker |
| `TICKET.md` | The detailed ticket, every rule written out |
| `TICKET-SHORT.md` | The same ticket in four sentences |
| `PROMPTS.md` | The exact prompt of each approach |
| `acceptance/` | 36 hidden acceptance tests and the reference implementation they were checked against |
| `runs/<approach>-<condition>-<n>/` | What each run left: source, tests, run log, spec documents |
| `results/scores.jsonl` | Own tests, hidden tests, mutation score, lines and words written, per run |
| `results/usage.jsonl` | Total tokens, tool calls and wall time per run, as reported by the agent harness |
| `results/probe.jsonl` | Answers of the eight short-ticket implementations to ten billing questions |
| `tools/score.mjs` | Scores a run folder |
| `tools/probe.test.ts` | Asks an implementation the ten questions |

## Conditions

| Condition | Ticket | Model | Runs |
|---|---|---|---|
| `sonnet` | detailed | `claude-sonnet-5-6` | 4 approaches × 3 |
| `haiku` | detailed | `claude-haiku-5-5` | 4 approaches × 3 |
| `short` | four sentences | `claude-sonnet-5-6` | 4 approaches × 2 |

The agents were Claude Code subagents. The tools' commands were not registered as slash commands in those sessions,
so each agent opened the tool's instruction file for every step and followed it. Nobody reviewed a spec between steps.

## Results

Detailed ticket: all 24 runs passed 36 of 36 hidden tests.

| Approach | Tokens, `sonnet` | Time | Mutation score | Tokens, `haiku` | Time | Mutation score |
|---|---|---|---|---|---|---|
| Plain prompt | 67,995 | 47 s | 90.73% | 76,167 | 74 s | 86.86% |
| BMAD Method | 95,464 | 103 s | 90.90% | 104,620 | 146 s | 87.72% |
| OpenSpec | 110,610 | 99 s | 89.50% | 129,579 | 177 s | 86.38% |
| Spec Kit | 128,598 | 150 s | 91.75% | 141,537 | 215 s | 90.46% |

Means of three runs. The plain `sonnet` time is the mean of two runs; in the third the agent started a command that
waited for input and lost about four minutes.

Short ticket: eight runs agreed on three of ten questions. For a customer on the monthly Team plan with two seats who
asks for annual Business on day 16 of 31, four runs charged 955.23 and started a new annual period, two charged 17.38
and kept the period, two charged nothing and waited for the renewal.

## Reproduce the scoring

```bash
cd base && npm install && cd ..
ln -s ../../base/node_modules runs/plain-sonnet-1/node_modules
node tools/score.mjs runs/plain-sonnet-1
```

The run folders hold only what the agents wrote. `score.mjs` expects a git history with a commit named `ticket`
for the word counts; the test, acceptance and mutation numbers work without it.

Four run-log lines that referred to the operator's own agent settings were removed from `runs/`.

## Limits

One ticket on one small TypeScript module. Two or three runs per cell. One vendor's models. No human review step,
which is the case the tools are not designed for. Token totals include session overhead.
