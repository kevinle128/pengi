#!/usr/bin/env node
// pengi — Claude Code SubagentStart hook
//
// SessionStart context is parent-thread only and never reaches subagents, so
// without this every Task-spawned agent runs pengi-unaware (issue #252).
// When pengi mode is active, inject the same ruleset into each subagent.
//
// Scoping (opt-in, issue #506): set pengi_SUBAGENT_MATCHER to a regex and
// the ruleset is injected only into subagents whose agent_type matches. The
// regex is unanchored and case-insensitive — "explore|general" matches either,
// "^general$" is exact. Unset means inject into every subagent, as before.

const { getpengiInstructions } = require('./pengi-instructions');
const { getSubagentActivation } = require('./pengi-codex-session');
const { isCodex, readMode, writeHookOutput } = require('./pengi-runtime');
const vm = require('vm');

// A bad regex must never crash the hook; treat it as "no matcher" and inject.
let matcherRe = null;
try {
  if (process.env.pengi_SUBAGENT_MATCHER) {
    matcherRe = new RegExp(process.env.pengi_SUBAGENT_MATCHER, 'i');
  }
} catch (e) {
  matcherRe = null;
}

function allowsAgent(agentType) {
  if (!matcherRe || !agentType) return true;
  // .test() is synchronous, so a backtracking-heavy matcher like (a+)+$ would
  // block the event loop and the fallback timer below could never fire (#658).
  try {
    return vm.runInNewContext('re.test(s)', { re: matcherRe, s: agentType }, { timeout: 100 });
  } catch (e) {
    return true;
  }
}

if (isCodex) {
  let input = '';
  let done = false;
  function finish() {
    if (done) return;
    done = true;
    let payload = null;
    try {
      payload = JSON.parse(input.replace(/^\uFEFF/, ''));
    } catch (e) {}
    if (!payload) return;
    const agentType = String(payload.agent_type || '').trim();
    if (!allowsAgent(agentType)) return;
    const activation = getSubagentActivation(payload.session_id);
    if (!activation) return;
    try {
      writeHookOutput('SubagentStart', activation.mode, activation.context);
    } catch (e) {}
  }
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { input += chunk; });
  process.stdin.on('end', () => { finish(); process.exit(0); });
  process.stdin.on('error', () => { finish(); process.exit(0); });
  setTimeout(() => { finish(); process.exit(0); }, 1000);
  return;
}

const mode = readMode();

// Absent flag or off → pengi isn't active; inject nothing.
if (!mode || mode === 'off') {
  process.exit(0);
}

function inject() {
  try {
    writeHookOutput('SubagentStart', mode, getpengiInstructions(mode));
  } catch (e) {
    // Silent fail — a stdout error at hook exit must not surface as a hook failure.
  }
}

// No matcher → keep the original synchronous, stdin-independent path. On Windows
// the PowerShell `if {}` wrapper can swallow the piped JSON so stdin 'end' never
// fires (#443); the default path must not wait on stdin or it would stall every
// subagent spawn.
if (!matcherRe) {
  inject();
  process.exit(0);
}

// Matcher set → read agent_type from stdin and skip only on a definite
// mismatch. Missing/unparseable agent_type, a stdin error, or the timeout all
// fail open (inject), so scoping never silently drops the persona.
let input = '';
let done = false;

function finish() {
  if (done) return;
  done = true;

  let agentType = '';
  try {
    // Strip UTF-8 BOM some shells prepend when piping (breaks JSON.parse)
    agentType = String(JSON.parse(input.replace(/^\uFEFF/, '')).agent_type || '').trim();
  } catch (e) {
    // Unparseable payload — fall through and inject to be safe.
  }
  if (!allowsAgent(agentType)) {
    process.exit(0);
  }
  inject();
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; });
// Exit on 'end' (not just finish()) so the ref'd fallback timer below can't
// add its full 1000ms to the normal fast path.
process.stdin.on('end', () => { finish(); process.exit(0); });
// Never block the session (#443): recover on stdin error or a short fallback.
// The fallback stays ref'd: on Windows a stuck ref'd stdin keeps the loop
// alive and an unref'd timer is never scheduled, so the hook hung to the
// external watchdog instead of exiting at 1s (#790).
process.stdin.on('error', () => { finish(); process.exit(0); });
setTimeout(() => { finish(); process.exit(0); }, 1000);
