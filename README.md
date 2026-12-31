<p align="center">
  <img src="assets/banner.png" alt="pengi — Principal Engineer" width="100%">
</p>

# pengi

[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![npm](https://img.shields.io/npm/v/@anhle128/pengi?style=flat-square&color=111111&label=npm)](https://www.npmjs.com/package/@anhle128/pengi)

**Principal Engineer** mode for AI coding agents — minimal-diff engineering rules, 24 principle skills, 20 execution playbooks, and verification tooling.

pengi keeps coding agents focused on the smallest complete change that solves the problem: read before writing, reuse existing code and standard libraries first, avoid unnecessary abstractions, leave one focused test for non-trivial logic, and never cut validation, error handling, security, or accessibility.

## How it works

Before writing new code, the agent evaluates options in order and stops at the first one that fully solves the task:

1. **Does it need to exist?** Skip unrequested features, options, and configurability.
2. **Already in the codebase?** Reuse existing helpers, components, services, and patterns.
3. **Standard library or platform feature?** Prefer built-in primitives over custom wrappers.
4. **Installed dependency?** Use what is already installed; never add a dependency for a few lines.
5. **One clear line?** Prefer direct, readable code over multi-layer indirection.
6. **Minimum complete implementation:** Write only what the task requires, including callers, tests, and fixtures affected by the change.

Every non-trivial logic change (branches, loops, parsers, money, security, or new scripts) ships with a small test or assert-based check. Every reply closes with one or two lines stating what was skipped or not checked and any risk the user should know.

## Levels

| Level | Behavior |
|-------|----------|
| `lite` | Build what was asked and note any smaller alternative in one line. |
| `full` | Default. Apply the full ruleset, principles, and playbooks. |
| `ultra` | Also challenge requirements and push back on parts not justified by the goal. |
| `off` | Disable pengi for the current session or thread. |

## What's included

The canonical ruleset lives in [`skills/pengi/SKILL.md`](skills/pengi/SKILL.md), with a compact always-on version in [`AGENTS.md`](AGENTS.md) for rule-file-only hosts.

### Core commands & skills

| Command | Purpose |
|---------|---------|
| `/pengi [lite \| full \| ultra \| off]` | Set intensity level, toggle on/off, or report the current level. |
| `/pengi band [on \| off]` | Claude Code only: toggle the prompt status band. |
| `/pengi band import` | Claude Code only: import past Claude Code sessions into the local board (`~/.config/pengi/band/`). |
| `/pengi-review [target]` | Review a diff (`uncommitted`, `staged`, `branch`, or PR link) for bugs, security, load, missing tests, performance, and unnecessary code. |
| `/pengi-audit [target]` | Map and audit a repository, ranking findings by severity and impact. |
| `/pengi-debt [marker]` | Collect `shortcut:` (or custom marker) comments into a tracked debt ledger. |
| `/pengi-gain` | Display measured benchmark impact metrics. |
| `/pengi-help` | Print a quick command reference. |

### Bundled skill library (`skills/`)

In addition to the 6 core skills above, pengi ships 44 modular skills and scripts:

- **24 Principles (`skills/principle-*/`):** Leaf principles covering architecture (`model-the-domain`, `boundary-discipline`, `type-system-discipline`, `make-operations-idempotent`, `migrate-callers-then-delete-legacy-apis`, `separate-before-serializing-shared-state`), execution (`laziness-protocol`, `foundational-thinking`, `redesign-from-first-principles`, `attack-the-premise`, `subtract-before-you-add`, `minimize-reader-load`, `outcome-oriented-execution`, `experience-first`, `exhaust-the-design-space`, `build-the-lever`), verification (`prove-it-works`, `fix-root-causes`, `sequence-verifiable-units`, `test-behavior-not-implementation`, `explain-the-number`), delegation (`guard-the-context-window`, `never-block-on-the-human`), and meta (`encode-lessons-in-structure`).
- **20 Playbooks (`skills/pengi/playbooks/`):** Step-by-step checklists for `investigation`, `bug-fix`, `perf-issue`, `hillclimb`, `runtime-forensics`, `trace-forensics`, `feature`, `refactoring`, `prototype`, `visual-parity`, `authoring-a-skill`, `eval`, `babysit`, `shipping`, `autonomous-run`, `session-pickup`, `pause-safely`, `multi-phase-plan`, `worktree-cleanup`, and `opening-a-pr`.
- **Workflow & engineering skills:** `architect`, `plan-architecture`, `figure-it-out`, `why`, `tdd`, `correct`, `no-comments`, `no-prose`, `reframe`, `unslop`, `technical-writing`, `show-me-your-work`, `typescript-best-practices`, `benchmark-checklist`, `agent-config-audit`, `rules-check-drift`, `ablate-ai-layer`.
- **Verification & surface-control skills:** `verify-this`, `control-cli`, `control-ui`, `create-verification-skill`, `maintain-verification-skill`, `create-formal-verification-skill`, `maintain-formal-verification-skill`, `statechart`.
- **Utility scripts:**
  - `skills/pengi/scripts/watch-pr/watch-pr` — Bun CLI for monitoring GitHub PRs and stacked PR queues.
  - `skills/pengi/scripts/worktree-audit.sh` — Read-only git worktree audit table.
  - `skills/show-me-your-work/scripts/log.sh` — TSV decision-log appender with spreadsheet formula escaping.
  - `skills/statechart/scripts/statechart` — TLA+/TLC state-graph checker and Mermaid renderer.

## Install

### Claude Code

Send as two separate prompts:

```text
/plugin marketplace add anhle128/pengi
```

```text
/plugin install pengi@pengi
```

### Codex

```bash
codex plugin marketplace add anhle128/pengi
codex plugin add pengi@pengi
```

Open `/hooks` in Codex, review and trust the lifecycle hooks, and start a new thread. Mode state is scoped per root thread and inherited by that thread's subagents. Use `$pengi default off` for opt-in threads, and `$pengi lite|full|ultra|off` (or `$pengi:pengi`) to switch modes.

### OpenCode

```bash
opencode plugin add @anhle128/pengi
```

### Other agents

Copy [`AGENTS.md`](AGENTS.md) into your project, or install [`skills/pengi/SKILL.md`](skills/pengi/SKILL.md) as a skill. Full per-host setup instructions (Copilot CLI, Cursor, Gemini CLI, Hermes, Pi, Qoder, Antigravity, Windsurf, Cline, and more) are in **[INSTALL.md](INSTALL.md)**. Adapter details and host capabilities are documented in **[docs/agent-portability.md](docs/agent-portability.md)**.

## Configuration

Configuration is optional. Default level is `full`.

- **Default mode:** Set `pengi_DEFAULT_MODE` (`lite`, `full`, `ultra`, or `off`) or write `{ "defaultMode": "full" }` to `~/.config/pengi/config.json` (`%APPDATA%\pengi\config.json` on Windows).
- **Subagent filtering:** Set `pengi_SUBAGENT_MATCHER` to a case-insensitive regex to restrict which subagent types receive injected rules (unset injects into all subagents).
- **Disable codebase map:** Set `pengi_MAP=0` to skip optional `SessionStart` codebase mapping.

## Development

Run the test suite and rule-alignment checks:

```bash
npm test
node scripts/check-rule-copies.js
```

When modifying skills:

- Regenerate Codex plugin skills: `node scripts/build-codex-skills.js`
- Install local checkout into Codex: `npm run codex:local`
- Regenerate OpenClaw skills: `node scripts/build-openclaw-skills.js`
- Test `watch-pr`: `cd skills/pengi/scripts && bun run test && bun run typecheck`

## Credits & License

Maintained by **Kevin Le** (`anhle128`).

Built on the open-source foundations of:

- [ponytail](https://github.com/DietrichGebert/ponytail) (MIT) — lazy senior dev ruleset, multi-agent adapters, hooks, and band UI.
- [pstack](https://github.com/poteto/pstack) (MIT) — engineering principles, playbooks, verification skills, and utility scripts.
- [coleam00/skills](https://github.com/coleam00/skills) (MIT) — `plan-architecture`, `agent-config-audit`, `rules-check-drift`, and `ablate-ai-layer`.

Licensed under the [MIT License](LICENSE).
