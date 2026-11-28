#!/usr/bin/env node
// pengi — UserPromptSubmit hook to track which pengi mode is active
// Inspects user input for /pengi commands and writes mode to flag file

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { getClaudeDir, getDefaultMode, isDeactivationCommand, writeDefaultMode } = require('./pengi-config');
const {
  clearMode,
  cursorRuleNotice,
  cursorRulePath,
  isAntigravity,
  isCodeBuddy,
  isCodex,
  isCopilot,
  isCursor,
  isQoder,
  readMode,
  setMode,
  writeHookOutput,
} = require('./pengi-runtime');
const { getpengiInstructions } = require('./pengi-instructions');
const {
  normalizeSessionId,
  readSessionState,
  repairSession,
  transitionSessionMode,
} = require('./pengi-codex-session');

function normalizedCommand(prompt) {
  const parts = prompt.split(/\s+/);
  return {
    arg: parts[1] || '',
    command: parts[0].replace(/^[@$]/, '/'),
    parts,
  };
}

function isControllerCommand(command) {
  return command === '/pengi' || command === '/pengi:pengi';
}

function isOneShotCommand(command) {
  return command === '/pengi-review' ||
    command === '/pengi:pengi-review' ||
    command === '/pengi-audit' ||
    command === '/pengi:pengi-audit' ||
    command === '/pengi-debt' ||
    command === '/pengi:pengi-debt' ||
    command === '/pengi-gain' ||
    command === '/pengi:pengi-gain' ||
    command === '/pengi-help' ||
    command === '/pengi:pengi-help';
}

function emitRepair(sessionId, options) {
  const result = repairSession(sessionId, getDefaultMode(), options);
  if (result && result.context) {
    writeHookOutput('UserPromptSubmit', result.mode, result.context);
  }
  return result;
}

function handleCodex(data, prompt) {
  if (!normalizeSessionId(data.session_id)) return;
  const parsed = normalizedCommand(prompt);

  if (isControllerCommand(parsed.command)) {
    if (parsed.arg === 'default') {
      const currentMode = readSessionState(data.session_id)?.mode || getDefaultMode();
      const configured = writeDefaultMode(parsed.parts[2]);
      if (configured) {
        writeHookOutput(
          'UserPromptSubmit',
          currentMode,
          'pengi DEFAULT SET — new sessions start in ' + configured + '.',
        );
      }
      return;
    }

    if (['off', 'lite', 'full', 'ultra'].includes(parsed.arg)) {
      const result = transitionSessionMode(data.session_id, parsed.arg, getDefaultMode());
      if (result && result.context) writeHookOutput('UserPromptSubmit', result.mode, result.context);
      return;
    }

    const mode = readSessionState(data.session_id)?.mode || getDefaultMode();
    writeHookOutput(
      'UserPromptSubmit',
      mode,
      'pengi MODE ACTIVE — level: ' + mode,
    );
    return;
  }

  // One-shot skills carry their own instructions and never become session mode.
  if (isOneShotCommand(parsed.command)) {
    emitRepair(data.session_id, { initialize: false });
    return;
  }

  if (isDeactivationCommand(prompt)) {
    const result = transitionSessionMode(data.session_id, 'off', getDefaultMode());
    if (result && result.context) writeHookOutput('UserPromptSubmit', result.mode, result.context);
    return;
  }

  emitRepair(data.session_id);
}

let input = '';
let done = false;

function finish() {
  if (done) return;
  done = true;
  try {
    // Strip UTF-8 BOM some shells prepend when piping (breaks JSON.parse)
    const data = JSON.parse(input.replace(/^\uFEFF/, ''));
    // agy fires PreInvocation again after each tool call in the same turn.
    if (isAntigravity && Number(data.invocationNum) > 0) return;
    const rawPrompt = isAntigravity
      ? (typeof data.lastUserInput === 'string' ? data.lastUserInput : data.prompt)
      : data.prompt;
    const prompt = (rawPrompt || '').trim().toLowerCase();

    if (isCodex) {
      handleCodex(data, prompt);
      return;
    }

    // Cursor with the always-on rule in the workspace: no hook can change or
    // switch off a rule, so answer the command with the notice instead of
    // writing a mode the rule would contradict (#817). Ordinary prompts
    // stay silent as usual.
    if (isCursor && (/^[/@$]pengi/.test(prompt) || isDeactivationCommand(prompt))) {
      const rule = cursorRulePath();
      if (rule) {
        writeHookOutput('UserPromptSubmit', readMode() || 'off', cursorRuleNotice(rule));
        return;
      }
    }

    // Match /pengi commands
    let modeSwitched = false;
    let deactivated = false;
    let defaultNotice = '';
    if (/^[/@$]pengi/.test(prompt)) {
      const parts = prompt.split(/\s+/);
      const cmd = parts[0].replace(/^[@$]/, '/');
      const arg = parts[1] || '';

      let mode = null;
      let isReportOnly = false;

      // /pengi-review is a one-shot skill, not a session level (#736).
      // Matching it here used to setMode('review'), which latched
      // INDEPENDENT_MODES for the rest of the session.
      if (cmd === '/pengi' || cmd === '/pengi:pengi') {
        // `/pengi default <mode>` persists the default to config (survives
        // restarts). Plain switches stay session-scoped ("sticks until session
        // end"), so this is the only path that writes config. review is not a
        // valid default (#377), so only off/lite/full/ultra are accepted.
        if (arg === 'default') {
          const dmode = parts[2];
          if (dmode === 'off' || dmode === 'lite' || dmode === 'full' || dmode === 'ultra') {
            writeDefaultMode(dmode);
            defaultNotice = 'pengi DEFAULT SET — new sessions start in ' + dmode + '.';
            if (!isQoder) writeHookOutput('UserPromptSubmit', dmode, defaultNotice);
          }
          // Qoder still needs this turn's ruleset: the block below folds the
          // notice into it. mode stays null, so the session level is untouched.
          if (!isQoder) return; // don't fall through to the session-mode switch
        }
        // `/pengi band [on|off]` shows or hides the band above the Claude Code
        // prompt (hooks/band reads this flag). It outlives the session; absent = shown.
        // Other hosts have no band, so there the word stays an unknown argument.
        if (arg === 'band' && !isCopilot && !isCodex && !isQoder && !isCodeBuddy && !isCursor && !isAntigravity) {
          // `/pengi band import`: past sessions into the board, in the background, so the prompt
          // is answered right away while the transcripts are read. Detached, it outlives this hook's
          // process.exit below.
          if (parts[2] === 'import') {
            spawn(process.execPath, [path.join(__dirname, 'pengi-band-import.js')], { detached: true, stdio: 'ignore' });
            writeHookOutput('UserPromptSubmit', readMode() || 'off', 'pengi BAND IMPORT: past Claude Code sessions (cost, agent time, tokens) are being added to the board in the background. Open the board in a minute. Confirm in one short line.');
            return;
          }
          const flag = path.join(getClaudeDir(), '.pengi-band');
          let hidden = false;
          try { hidden = fs.readFileSync(flag, 'utf8').trim() === 'off'; } catch (e) {}
          const show = parts[2] === 'on' ? true : parts[2] === 'off' ? false : hidden;
          if (show) {
            try { fs.unlinkSync(flag); } catch (e) {}
          } else {
            fs.mkdirSync(path.dirname(flag), { recursive: true });
            fs.writeFileSync(flag, 'off');
          }
          writeHookOutput('UserPromptSubmit', readMode() || 'off', show
            ? 'pengi BAND ON: the band shows above the prompt again. The pengi level is unchanged. Confirm in one short line.'
            : 'pengi BAND OFF: the band above the prompt is hidden, `/pengi band` brings it back. The pengi level is unchanged. Confirm in one short line.');
          return;
        }
        if (arg === 'lite') mode = 'lite';
        else if (arg === 'full') mode = 'full';
        else if (arg === 'ultra') mode = 'ultra';
        else if (arg === 'off') mode = 'off';
        else if (arg === '') {
          // Bare /pengi switches pengi on: off → the default level (full if
          // the default is off too); already on → keep the level, report it (#639).
          const live = readMode();
          if (live && live !== 'off') {
            isReportOnly = true;
            mode = live;
          } else {
            mode = getDefaultMode() === 'off' ? 'full' : getDefaultMode();
          }
        }
      }

      if (isReportOnly) {
        // On Qoder the ruleset block below already reports; a second write
        // here would put two JSON objects on stdout.
        if (!isQoder) {
          writeHookOutput(
            'UserPromptSubmit',
            mode,
            'pengi MODE ACTIVE — level: ' + mode,
          );
        }
      } else if (mode && mode !== 'off') {
        setMode(mode);
        modeSwitched = true;
        // pengi: Qoder needs the full ruleset every turn, so when a mode
        // switch happens we fold the confirmation into the ruleset output
        // below (one JSON on stdout) instead of emitting two separate writes.
        if (!isQoder) {
          // Cursor (#817) and Codex have no /pengi command that would load
          // the skill body for the new level, and the SessionStart ruleset is
          // filtered to the start level, so the tracker delivers that level's
          // ruleset along with the confirmation.
          const header = 'pengi MODE CHANGED — level: ' + mode;
          writeHookOutput(
            'UserPromptSubmit',
            mode,
            (isCodex || isCursor || isAntigravity) ? header + '\n\n' + getpengiInstructions(mode) : header,
          );
        }
      } else if (mode === 'off') {
        if (isQoder) setMode('off');
        else clearMode();

        deactivated = true;
        writeHookOutput('UserPromptSubmit', 'off', 'pengi MODE OFF');
      }
    }

    // Detect deactivation
    if (!modeSwitched && !deactivated && isDeactivationCommand(prompt)) {
      if (isQoder) setMode('off');
      else clearMode();

      deactivated = true;
      writeHookOutput('UserPromptSubmit', 'off', 'pengi MODE OFF');
    }

    // Qoder has no SessionStart event, so UserPromptSubmit does double duty:
    // activate the default mode on first prompt (if no flag exists yet), then
    // inject the ruleset on every prompt. Claude Code/Codex do this in
    // SessionStart via pengi-activate.js; Qoder can't, so we do it here.
    // Skip when deactivated — user just turned pengi off.
    if (isQoder && !deactivated) {
      let currentMode = readMode();
      if (!currentMode) {
        // First prompt in session — initialize from config/env default
        currentMode = getDefaultMode();
        if (currentMode !== 'off') {
          try { setMode(currentMode); } catch (e) {}
        }
      }
      if (currentMode && currentMode !== 'off') {
        // pengi: one JSON per invocation — mode-switch confirmation is
        // folded into the ruleset header so Qoder gets both in one write.
        const header = (defaultNotice ? defaultNotice + '\n\n' : '') + (modeSwitched
          ? 'pengi MODE CHANGED — level: ' + currentMode + '\n\n'
          : '');
        writeHookOutput('UserPromptSubmit', currentMode, header + getpengiInstructions(currentMode));
      } else if (defaultNotice) {
        writeHookOutput('UserPromptSubmit', currentMode, defaultNotice);
      }
    }
  } catch (e) {
    // Silent fail
  }
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; });
// Exit on 'end', not just finish(): the fallback timer below must stay ref'd
// (see #790) so it can actually fire when stdin is stuck, and a ref'd timer
// would otherwise keep the process alive for its full 1000ms on this normal
// fast path.
process.stdin.on('end', () => { finish(); process.exit(0); });

// Never hang the session. On Windows, Claude Code runs this hook through a
// PowerShell `if {}` wrapper that can swallow the piped prompt JSON, so stdin
// 'end' never fires and the hook blocks forever — freezing the session (#443).
// On error, or after a short fallback, process whatever arrived (recovering the
// mode if data came without EOF) and exit. The fallback timer MUST stay ref'd:
// on Windows a stuck ref'd stdin handle keeps the event loop alive, and an
// unref'd timer competing with it is never scheduled — so the fallback was
// dead code in exactly the #443/#790 case it exists for, and the hook hung
// until Claude Code's external 5s watchdog killed it (#790). Mirrors the
// best-effort, never-block contract the other lifecycle hooks already follow.
process.stdin.on('error', () => { finish(); process.exit(0); });
setTimeout(() => { finish(); process.exit(0); }, 1000);
