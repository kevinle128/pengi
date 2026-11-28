# Contributing

## Ruleset changes

Changes to `skills/`, `AGENTS.md`, host rule copies (`.cursor/`, `.windsurf/`, `.clinerules/`, `.agents/`, `.qoder/`, `.kiro/`, `.github/copilot-instructions.md`), or generated skill packages (`.codex-plugin/skills/`, `.openclaw/skills/`) affect every session.

Include a brief rationale and verification evidence (such as a test or benchmark run under `benchmarks/agentic/run.py`) showing the change improves the target behavior without regressing existing tasks.

Keep rule copies and generated skill packages in sync:

```bash
node scripts/check-rule-copies.js
node scripts/build-codex-skills.js
node scripts/build-openclaw-skills.js
```

## Hooks, adapters, scripts, and docs

Before opening a PR, run:

```bash
npm test
node scripts/check-rule-copies.js
node scripts/check-versions.js
```

Keep each PR focused on one change.

For skill utility scripts:

```bash
cd skills/pengi/scripts && bun run test && bun run typecheck
```

Note: the CSV correctness test in `tests/correctness.test.js` requires `pandas` in Python and is skipped automatically when `pandas` is not installed.
