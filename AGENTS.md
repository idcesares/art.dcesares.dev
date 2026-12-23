# Agent Instructions

Project-scoped skills live in `.agents/skills/`. Load each skill on demand when its phase applies.

## Skill Ownership & Workflow

1. **Discovery, Domain & Architecture (Matt Pocock)**
   - Discovery & requirements: `grill-with-docs` (invokes `grilling` + `domain-modeling`).
   - Ubiquitous language & ADRs: `domain-modeling` (creates `GLOSSARY.md` and `docs/adr/` lazily as terms and decisions settle).
   - Module & seam design: `codebase-design`; periodic refactoring surveys: `improve-codebase-architecture`.
   - Agent docs & skills: `writing-for-agents`.
   - Session transfer & environment improvement: `handoff`, `retro`.

2. **Planning, Implementation & Verification (Superpowers)**
   - Implementation planning (after discovery settles): `writing-plans`.
   - Execution & isolation: `using-git-worktrees`, `subagent-driven-development` or `executing-plans`, `dispatching-parallel-agents`, `finishing-a-development-branch`.
   - Engineering loops: `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review`, `verification-before-completion`.
   - Skill discipline: `using-superpowers`.

3. **Visual Direction & UI Quality (Uizze)**
   - UI design, states, craft, and visual finish gate: `anti-ui-slop`.

4. **Photography Operations (Project-Specific)**
   - Ingesting chat attachments or Inbox upgrades, private previews and publication: `ingest-inbox` (`npm run scan:inbox`).
   - Auditing and organizing the catalog (tags, Series, sequencing, asset health): `curate-gallery` (`npm run audit:catalog`).

## Precedence

- Discovery and requirements run through `grill-with-docs` (supersedes any global `brainstorming` skill).
- Authoring or editing `AGENTS.md` and skills runs through `writing-for-agents` (supersedes any global `writing-skills` skill).
- When building UI, follow `anti-ui-slop` alongside Superpowers' execution and verification loops.
