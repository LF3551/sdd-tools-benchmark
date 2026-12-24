# Prompts

Every run got the same first paragraph, then one paragraph for its approach. `<dir>` is the run's own copy of `base/`
with `TICKET.md` added (and, for three approaches, the tool installed by its own installer).

## Common part

You are a developer working alone on the project in `<dir>`. Work only inside this folder and do not read anything
outside it (`node_modules` is a link, leave it as it is). Nobody is available to answer questions: when something is
unclear, decide yourself and note the assumption in `RUNLOG.md`. The work is finished when `npm test` and
`npm run typecheck` pass. Do not change `TICKET.md`. In your last message list the files you changed, the number of
tests, and your assumptions.

In the short-ticket runs the last sentence ended with: "…and your assumptions, in at most ten short lines."

## plain

Implement the ticket in `TICKET.md`.

## speckit

GitHub Spec Kit is installed in this project (`.specify/`, `.claude/skills/speckit-*`). Implement `TICKET.md` with its
spec-driven flow. The skills are not registered as slash commands in this session, so for each step open the `SKILL.md`
in the skill's folder and follow it exactly as if the command had been typed with the argument shown. Do not skip a step
and do not shorten the documents a skill asks for.

1. `speckit-constitution` Create principles focused on code quality, testing, and maintainability.
2. `speckit-specify` followed by the full text of `TICKET.md`
3. `speckit-plan` Keep the existing stack: TypeScript and Vitest, no new dependencies.
4. `speckit-tasks`
5. `speckit-implement`
6. `speckit-converge`, then implement and converge again until it reports `Converged` (two rounds at most)

## openspec

OpenSpec is installed in this project (`openspec/`, `.claude/skills/openspec-*`). Implement `TICKET.md` with its flow.
The skills are not registered as slash commands in this session, so for each step open the `SKILL.md` in the skill's
folder and follow it exactly as if the command had been typed with the argument shown. Where a skill calls the
`openspec` CLI, run it as `OPENSPEC_TELEMETRY=0 npx -y @fission-ai/openspec@2.4.2 …`. Do not skip a step.

1. `openspec-propose` followed by the full text of `TICKET.md`
2. `openspec-apply-change`
3. `openspec-archive-change`

## bmad

BMad Method is installed in this project (`.claude/skills/bmad*`). Implement `TICKET.md` with it. The skills are not
registered as slash commands in this session, so for each step open the `SKILL.md` in the skill's folder and follow it
exactly as if it had been invoked. Run unattended (`workflow.interactive=false`) and accept defaults.

1. `bmad` with the request `bmad setup`
2. `bmad-agent-dev` with the request: Implement the ticket in TICKET.md.
