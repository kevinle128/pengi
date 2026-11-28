---
name: pengi
description: >
  Explicitly control pengi mode for the current Codex thread.
  Use when the user invokes $pengi to inspect, enable, change, or disable
  lite, full, or ultra mode, or to configure the default for future threads.
argument-hint: "[lite|full|ultra|off|default <off|lite|full|ultra>]"
license: MIT
---

# pengi Controller

This Codex-only skill controls pengi's persistent mode for the current thread.
The lifecycle hook performs the transition and supplies the authoritative instructions for the selected mode.
Do not restate or emulate the pengi ruleset from this controller.

## Commands

- `$pengi` reports the current mode without changing it.
- `$pengi lite`, `$pengi full`, and `$pengi ultra` select a mode for the current thread.
- `$pengi off` disables pengi for the current thread.
- `$pengi default <off|lite|full|ultra>` changes only the default for future threads.

After a mode command, follow the newest `pengi CONTROL` supplied by the lifecycle hook.
The one-shot review, audit, debt, gain, and help skills do not change the persistent mode.
