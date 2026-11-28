# Ponytail Codex Opt-In Context

## Task statement

Implement the approved `.plans/ponytail-codex-opt-in_plan.md` design under the Ralph workflow.
Make globally installed Ponytail opt-in per Codex thread and make runtime mode changes reliable without duplicating the full ruleset.

## Desired outcome

Codex users can keep Ponytail globally installed with `defaultMode=off`, activate it later with `$ponytail lite|full|ultra`, switch modes safely, and turn it off without affecting other Codex threads.
Every supported default remains valid.
Claude, Copilot, Qoder, and other non-Codex behavior remains compatible.
The implementation is covered by lifecycle, packaging, Windows no-hang, and full regression tests.

## Known facts and evidence

Codex hook `additionalContext` is append-only developer context and has no replace or delete operation.
The current Codex path stores one global `.ponytail-active` file under `PLUGIN_DATA`, so concurrent Codex sessions can overwrite each other.
The current SessionStart hook ignores stdin and always resets state from the configured default.
The current UserPromptSubmit hook writes a mode flag but injects only a short mode-changed message for Codex.
The current review command can enter a persistent `review` mode even though review is intended to be one-shot.
The current Codex manifest exposes the portable full Ponytail skill directly, allowing explicit skill injection to duplicate hook-injected rules.
Codex SessionStart payloads distinguish `startup`, `resume`, `clear`, and `compact`, and hooks receive a `session_id` shared with child agents.
The approved design stores one atomic JSON state file per hashed Codex session ID and uses a common base plus authoritative generation/revision controls.
The existing OpenClaw skill generator and drift test provide a repository-native precedent for generated host-specific skills.
Codex's plugin loader always adds `<plugin-root>/skills` before adding the manifest's custom skills path, so a custom Codex skill root alone does not replace or hide the portable skills.
The portable skills therefore need OpenAI product metadata that excludes Codex, otherwise duplicate names make explicit invocation ambiguous and the full portable Ponytail skill remains eligible for implicit invocation.

## Constraints

Follow the repository `AGENTS.md`, including root-cause fixes, minimal robust code, and runnable checks for non-trivial logic.
Do not modify generated changelogs or the external Codex source checkout.
Use `apply_patch` for source edits and preserve existing user changes.
Keep the portable `skills/ponytail/SKILL.md` canonical and avoid a second handwritten rules copy.
Do not inject the full ruleset on every UserPromptSubmit.
Do not depend on removing prior context.
Keep long Markdown edits at one full sentence per physical line.
Ralph requires fresh verification, architect approval, a changed-files-only ai-slop-cleaner pass, post-cleaner regression verification, and completion-state audit.
The installed OMX bundle does not include `docs/shared/agent-tiers.md`; delegation will use the LOW, STANDARD, and THOROUGH definitions embedded in the Ralph skill.

## Unknowns and open questions

Exact existing test helpers may favor adapting `tests/hooks.test.js` over adding all lifecycle cases to one new file.
Codex SubagentStart payload field names and matcher behavior must be preserved from current fixtures while adding session-aware reads.
Package publication may or may not need `.codex-plugin/` added to the npm `files` list; repository packaging tests will determine the correct scope.
The generated Codex controller wording must remain explicit-only while still telling users how to query and switch the current mode.

## Likely codebase touchpoints

- `hooks/ponytail-codex-session.js`
- `hooks/ponytail-instructions.js`
- `hooks/ponytail-runtime.js`
- `hooks/ponytail-activate.js`
- `hooks/ponytail-mode-tracker.js`
- `hooks/ponytail-subagent.js`
- `.codex-plugin/plugin.json`
- `.codex-plugin/skills/**`
- `scripts/build-codex-skills.js`
- `tests/codex-lifecycle.test.js`
- `tests/codex-skills.test.js`
- `tests/hooks.test.js`
- `tests/hooks-windows.test.js`
- `package.json`
- `README.md`
- `docs/agent-portability.md`

## Acceptance evidence

Run the focused lifecycle, generated-skill, and Windows hook tests.
Run the complete `npm test` suite.
Inspect changed files for diagnostics and unintended generated-file drift.
Obtain at least STANDARD architect verification, using THOROUGH review because the change spans lifecycle state, packaging, and more than twenty files once generated skills are included.
