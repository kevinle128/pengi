# pengi Codex Opt-In Lifecycle Plan

## Goal

Make a globally installed pengi plugin safely opt-in per Codex thread when `defaultMode=off`, while preserving `off`, `lite`, `full`, and `ultra` as valid defaults.
Keep the existing behavior of non-Codex hosts unchanged.
Never append the full ruleset on every prompt.
Never depend on deleting old hook context, because Codex only supports append-only `additionalContext`.

## Runtime model

### 1. Store Codex mode per session

Add `hooks/pengi-codex-session.js` and use Codex's hook `session_id` as the root-thread identity shared with its subagents.
Store state at `$PLUGIN_DATA/sessions/<sha256(session_id)>.json` so two concurrent Codex threads cannot overwrite each other and untrusted IDs never become paths.
Use Node's standard `crypto` module and atomic temporary-file-plus-rename writes.
Keep the existing single flag behavior unchanged for Claude, Copilot, and Qoder.
If a Codex hook payload has no valid `session_id`, exit successfully without reading or mutating the legacy global flag.

Use this minimal schema:

```json
{
  "version": 1,
  "mode": "off",
  "generation": 1,
  "revision": 0,
  "baseHash": null
}
```

- `mode` is one of `off`, `lite`, `full`, or `ultra`.
- `generation` changes when the parent context is replaced by `clear` or `compact`.
- `revision` changes only on a real mode transition.
- `baseHash` records which canonical base rules are present in the current parent context generation.
- `review` remains a one-shot skill and never becomes persistent session state.

Do not add a database, locks, transcript parsing, or speculative garbage collection.
The state is one tiny atomic file per Codex thread and remains owned by Codex plugin data.

### 2. Split common rules from mode control

Refactor `hooks/pengi-instructions.js` without changing the existing `getpengiInstructions(mode)` contract used by other hosts.
Add Codex-specific builders for a common base, a mode control, and a combined activation.
Derive both base and overlays from the canonical `skills/pengi/SKILL.md`; do not maintain a second handwritten rules copy.
Make the base mode-neutral and compute `baseHash` from its exact contents.
Each overlay must contain the complete semantics and example for its selected mode, rather than a relative instruction such as "stricter than lite".

The emitted structure should be equivalent to:

```text
pengi BASE <baseHash>
Apply this base only under the authoritative pengi CONTROL with the highest generation/revision.
<common rules>

pengi CONTROL generation=2 revision=3 mode=full
This control supersedes every earlier pengi CONTROL.
<complete full-mode semantics>
```

For `mode=off`, the control explicitly suspends the base and all earlier controls until a newer active control appears.
Codex cannot remove an older `lite` control during `lite -> full`; the later complete `full` control invalidates it.
Compaction eventually removes the historical controls, after which the hook emits only one fresh base and the current control.

### 3. Apply an explicit lifecycle state machine

| Event | State and model context |
|---|---|
| `startup`, default `off` | Create `off` state with no base and emit no model context. |
| `startup`, default `lite/full/ultra` | Create state and emit one base plus the configured mode control. |
| `resume`, valid state and matching base hash | Preserve the thread mode and emit nothing because Codex replays persisted hook context. |
| `resume`, active state with stale base hash | Emit the new base plus current control once and update `baseHash`. |
| `resume`, missing or corrupt state | Reinitialize from the configured default; emit an authoritative `off` control for default-off recovery, or one base plus control for an active default. |
| `clear` | Treat the cleared history as a clean context, increment generation, reset to the configured default, and emit only the new default activation when active. |
| `compact`, active | Preserve mode, increment generation, and emit one fresh base plus current control because compact removed the old developer context. |
| `compact`, off | Preserve `off`, increment generation, clear `baseHash`, and emit nothing. |
| `off -> active`, no matching base | Emit base plus target control. |
| `off -> active`, matching base present | Emit only the target control. |
| active mode A `->` active mode B | Emit only the complete target control. |
| active `-> off` | Emit only an authoritative off control and retain `baseHash` while the base remains in history. |
| mode `->` same mode | Do not change revision and do not emit model context. |
| bare `$pengi` | Report status only and do not create a control. |
| `$pengi default X` | Update future-session configuration only and do not change the current thread. |
| ordinary prompt with active state but missing/stale base | Repair once by emitting base plus current control. |
| `SubagentStart`, active | Read the parent's session state and emit a complete base plus current control into the new subagent context. |
| `SubagentStart`, off | Emit nothing. |

`pengi-review`, `pengi-audit`, `pengi-debt`, `pengi-gain`, and `pengi-help` remain one-shot skills and must not mutate the persistent mode.

## Hook integration

### `hooks/pengi-runtime.js`

Keep host detection and output serialization here.
Expose the legacy state helpers only to non-Codex paths and route Codex state through `pengi-codex-session.js`.
Continue emitting Codex context only through `hookSpecificOutput.additionalContext`.

### `hooks/pengi-activate.js`

Read bounded stdin for Codex so the hook can use `session_id` and `source`.
Implement distinct `startup`, `resume`, `clear`, and `compact` transitions instead of always overwriting live state with `getDefaultMode()`.
Retain the current synchronous statusline and activation path for non-Codex hosts.

### `hooks/pengi-mode-tracker.js`

Parse the Codex session ID and run transitions against that session's state.
Inject the common base only when `baseHash` is absent or stale.
Emit only the target overlay for real mode changes when the matching base already exists.
Make identical switches idempotent.
Stop treating `pengi-review` as a persistent mode.
Leave Qoder's every-turn behavior and other legacy-host behavior unchanged.

### `hooks/pengi-subagent.js`

Read the Codex parent session ID before choosing a mode.
Always give an active subagent a complete base plus current overlay because it starts with a new context.
Preserve `pengi_SUBAGENT_MATCHER`, invalid-regex fail-open behavior, and the existing no-hang fallback.

Factor the bounded stdin reader so `SessionStart`, `UserPromptSubmit`, and `SubagentStart` share the same BOM handling, error recovery, and short timeout.

## Codex-only controller skill

Do not turn the portable `skills/pengi/SKILL.md` into a controller because Claude, Copilot, Qoder, OpenCode, Pi, Hermes, Gemini, Devin, MCP, and OpenClaw rely on its full body.
Generate a Codex-specific skill root under `.codex-plugin/skills/`.

The generated tree should contain:

```text
.codex-plugin/skills/
  pengi/SKILL.md
  pengi/agents/openai.yaml
  pengi-review/SKILL.md
  pengi-audit/SKILL.md
  pengi-debt/SKILL.md
  pengi-gain/SKILL.md
  pengi-help/SKILL.md
```

- The Codex `pengi` skill is a small controller that describes explicit mode switching and contains no ruleset body.
- Its `agents/openai.yaml` sets `policy.allow_implicit_invocation: false` so `defaultMode=off` cannot be bypassed by automatic skill selection.
- The other five skill files are generated verbatim from their canonical `skills/` sources.
- `.codex-plugin/plugin.json` points `skills` to `./.codex-plugin/skills/`.

Add `scripts/build-codex-skills.js` following the existing OpenClaw generator pattern.
Keep generated files committed and fail tests when they drift.

## Files to modify

- `hooks/pengi-instructions.js`
- `hooks/pengi-runtime.js`
- `hooks/pengi-activate.js`
- `hooks/pengi-mode-tracker.js`
- `hooks/pengi-subagent.js`
- `hooks/pengi-codex-session.js` (new)
- `.codex-plugin/plugin.json`
- `.codex-plugin/skills/**` (generated)
- `scripts/build-codex-skills.js` (new)
- `tests/codex-lifecycle.test.js` (new)
- `tests/codex-skills.test.js` (new)
- `tests/hooks.test.js`
- `tests/hooks-windows.test.js`
- `package.json`
- `README.md`
- `docs/agent-portability.md`

Do not modify generated changelogs or the local Codex source checkout.

## Verification

### Automated lifecycle checks

Use real Codex-shaped stdin payloads and temporary shared `PLUGIN_DATA` directories.

- Cover startup defaults `off`, `lite`, `full`, and `ultra`; confirm `review` is rejected as a default.
- Confirm `off -> full` emits one base plus one full control.
- Confirm `lite -> full` emits only a full control and never a second base.
- Confirm repeated same-mode commands emit no model context.
- Confirm `full -> ultra -> off -> lite` keeps one base in the generation and increments authoritative controls only on transitions.
- Confirm `active -> off -> active` reuses the base until compact or clear removes it.
- Confirm active compact emits exactly one fresh base plus current control and off compact emits nothing.
- Confirm resume does not duplicate a matching base and plugin-rule hash changes repair it once.
- Confirm clear resets to each configured default.
- Confirm two session IDs sharing one `PLUGIN_DATA` directory never affect each other's mode or subagents.
- Confirm subagents inherit their parent's mode and receive a complete activation in their own context.
- Confirm malformed JSON, missing session IDs, corrupt state, and interrupted writes fail safely without changing another session.
- Confirm one-shot skills never change persistent mode.
- Preserve assertions for Codex's JSON output shape and non-Codex host behavior.

### Packaging checks

- Confirm the Codex manifest points at the generated skill root.
- Confirm exactly six Codex skills are generated.
- Confirm the controller contains no canonical ladder/rules body.
- Confirm implicit invocation is disabled only for the Codex controller.
- Confirm the five one-shot skills equal their canonical sources byte for byte.
- Confirm the committed generated tree equals the generator output.

### Windows regression checks

Extend the open-stdin/no-EOF tests to `pengi-activate.js` and `pengi-subagent.js` after they begin consuming stdin.
Keep the existing mode-tracker timeout regression covered.

### Commands

```bash
node scripts/build-codex-skills.js
node --test tests/codex-lifecycle.test.js tests/codex-skills.test.js tests/hooks-windows.test.js
npm test
```

### Manual Codex smoke test

1. Configure `defaultMode=off` and start two root Codex threads against the same installed plugin.
2. Leave thread B in research mode and verify it receives no pengi context.
3. Run `$pengi full` in thread A and verify the rules activate once.
4. Repeat `$pengi full`, then switch `full -> lite -> ultra -> off -> full`, and verify only controls change after the first base.
5. Spawn subagents from A and B and verify only A's subagent receives pengi.
6. Resume A and verify no base duplication.
7. Compact A and verify one fresh base plus the current control is injected.
8. Clear A and verify it returns to the configured default.

## Known host boundary

Codex currently does not dispatch the compact `SessionStart` reinjection path for long-lived child subagent sessions.
Document that host limitation instead of compensating by injecting the full ruleset on every `UserPromptSubmit`.
