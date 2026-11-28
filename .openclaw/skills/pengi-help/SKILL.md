---
name: pengi-help
description: "Quick reference for pengi's modes, skills, and commands. One-shot display."
homepage: https://github.com/DietrichGebert/pengi
license: MIT
---

# pengi Help

Display this reference card when invoked. One-shot, do NOT change mode,
write flag files, or persist anything.

## Levels

| Level | Trigger | What change |
|-------|---------|-------------|
| **Lite** | `/pengi lite` | Build what was asked, name the smaller option in one line. |
| **Full** | `/pengi` | The smallest complete change, a check where the logic needs one, and a reply that names what was skipped and any risk. Default. |
| **Ultra** | `/pengi ultra` | Also questions the request and pushes back before building. |

Level sticks until changed or session end.

## Skills

| Skill | Trigger | What it does |
|-------|---------|--------------|
| **pengi** | `/pengi` | Lazy mode itself: least new code, clear replies that name skipped work and risks. |
| **pengi-review** | `/pengi-review` | Quality review of a diff: bugs, security, load, missing tests, speed, what to cut. Each finding says what goes wrong and how to fix it. |
| **pengi-audit** | `/pengi-audit` | The same quality review for the whole repo, ranked. |
| **pengi-debt** | `/pengi-debt` | Harvest `shortcut:` comments into a tracked ledger. |
| **pengi-gain** | `/pengi-gain` | Measured-impact scoreboard: less code, less cost, more speed. |
| **pengi-help** | `/pengi-help` | This card. |

Codex mode switching accepts `$pengi full` and `$pengi:pengi full`.
One-shot skills use `$pengi:pengi-review` and `$pengi:pengi-help`.
Claude Code and OpenCode use the slash-command forms above (OpenCode ships all
six as slash commands).

## Deactivate

Say "stop pengi" or "normal mode". Resume anytime with `/pengi`.
`/pengi off` also works.

## Band (Claude Code)

`/pengi band` hides the band above the prompt, the same command brings it back.
`/pengi band on` and `/pengi band off` set it directly. The level stays.
`/pengi band import` adds your past Claude Code sessions (cost, agent time, tokens) to the board.

## Configure Default Mode

Default mode = `full`, auto-active every session. Change it:

**Environment variable** (highest priority):
```bash
export pengi_DEFAULT_MODE=ultra
```

**Config file** (`~/.config/pengi/config.json`, Windows: `%APPDATA%\pengi\config.json`):
```json
{ "defaultMode": "lite" }
```

Set `"off"` to disable auto-activation on session start, activate manually
with `/pengi` when wanted.

Resolution: env var > config file > `full`.

## Update

Enable auto-update once: open `/plugin`, go to Marketplaces, pick pengi, Enable auto-update. Claude Code then pulls new versions at startup (run `/reload-plugins` when it prompts). Manual refresh: `/plugin marketplace update pengi` then `/reload-plugins`.

If `/plugin` is not recognized, your Claude Code is out of date. Update it (`npm install -g @anthropic-ai/claude-code@latest`, or `brew upgrade claude-code`) and restart. Other hosts use their own update flow.

## More

Full docs + examples: https://github.com/DietrichGebert/pengi
