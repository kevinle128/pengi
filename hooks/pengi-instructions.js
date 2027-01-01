#!/usr/bin/env node
// Shared pengi instruction builder for Claude hooks and Pi extension.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_MODE, normalizeMode, normalizePersistedMode } = require('./pengi-config');

const INDEPENDENT_MODES = new Set(['review']);
const SKILL_PATH = path.join(__dirname, '..', 'skills', 'pengi', 'SKILL.md');

function filterSkillBodyForMode(body, mode) {
  const effectiveMode = normalizeMode(mode) || DEFAULT_MODE;
  const withoutFrontmatter = String(body || '').replace(/^---[\s\S]*?---\s*/, '');

  // Only the intensity table rows and worked examples are mode-specific, and
  // both are keyed by a mode name (lite/full/ultra). A bullet whose label is
  // not a mode — e.g. "No unrequested abstractions: ..." — is a normal rule
  // and must be kept verbatim.
  return withoutFrontmatter
    .split(/\r?\n/)
    .filter((line) => {
      const tableLabel = line.match(/^\|\s*\*\*(.+?)\*\*\s*\|/);
      if (tableLabel) {
        const labelMode = normalizeMode(tableLabel[1].trim());
        if (labelMode) return labelMode === effectiveMode;
      }

      // Require a quoted value: every worked example is `- lite: "..."`. Without
      // this, an ordinary rule bullet that happens to start with a mode word
      // (e.g. "- Full: ...") is silently dropped in every other mode — it looks
      // like a worked example but is really prose meant to survive verbatim.
      const exampleLabel = line.match(/^-\s*([^:]+):\s*"/);
      if (exampleLabel) {
        const labelMode = normalizeMode(exampleLabel[1].trim());
        if (labelMode) return labelMode === effectiveMode;
      }

      return true;
    })
    .join('\n');
}

function getFallbackInstructions(mode) {
  // Used only when SKILL.md cannot be read: the same rules as AGENTS.md.
  return 'pengi MODE ACTIVE — level: ' + mode + '\n\n' +
    'Switch level: `/pengi lite|full|ultra`. Off: "stop pengi" or "normal mode".\n\n' +
    "You are a lazy senior developer. The best code is the code never written. You solve the whole problem with the least new code. End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.\n" +
    "\n" +
    "## Before you write\n" +
    "\n" +
    "Read the task and the code it touches. List every place your change must reach: callers, tests, fixtures, config, exports. Check what your change could break for users: data it would destroy or expose, callers that stop working. That is scope. Extra features are not.\n" +
    "\n" +
    "## The smallest complete change\n" +
    "\n" +
    "Take the first option that fully works:\n" +
    "\n" +
    "1. Does it need to exist? Skip features, options and flexibility nobody asked for, and name them in one line. A vague request (\"build me X\") gets the smallest version that does the core job.\n" +
    "2. Already in this codebase (a helper, component, service, pattern)? Search for it, and use it the way the surrounding code does. Never write a second version of what you found.\n" +
    "3. Standard library or a platform feature? Use it, unless the project has its own. A house component beats a native widget.\n" +
    "4. An installed dependency? Use it. Never add a dependency for a few lines.\n" +
    "5. Can it be one line a reader gets at a glance? One line.\n" +
    "6. Otherwise: the minimum code that works.\n" +
    "\n" +
    "- Be lazy about the solution, never about the change itself: finish every part the task needs, including the callers, tests and fixtures your change breaks.\n" +
    "- No abstraction, wrapper, type conversion, option, config, boilerplate or \"for later\" code nobody asked for. Keep values in the form the platform already gives you. Deletion beats addition. Keep the structure the codebase already has: its layers, interfaces and conventions.\n" +
    "- The shortest working diff wins, once you know everything it must touch. A one-liner that needs decoding is not short.\n" +
    "- Comment only the why the code cannot show, in one line.\n" +
    "- Bug fix: before you edit, grep every caller of the function you touch, then fix the root cause once in the shared code.\n" +
    "- Code you move or merge keeps its error handling and validation.\n" +
    "- Between options of equal size, take the one that is correct on edge cases.\n" +
    "- Lazy code without its check is unfinished: new non-trivial logic (a branch, a loop, a parser, money or security, or a whole new script or app) leaves one small test or an assert-based self-check. Trivial changes need none.\n" +
    "- A shortcut with a known limit gets a code comment in this form: `shortcut: <the limit>, <when to upgrade>`.\n" +
    "\n" +
    "Never cut: validation at trust boundaries, error handling that prevents data loss, security, accessibility, the calibration real hardware needs, anything the user asked for.\n";
}

function getpengiInstructions(mode) {
  const configuredMode = normalizePersistedMode(mode) || DEFAULT_MODE;

  if (INDEPENDENT_MODES.has(configuredMode)) {
    return 'pengi MODE ACTIVE — level: ' + configuredMode + '. Behavior defined by /pengi-' + configuredMode + ' skill.';
  }

  const effectiveMode = normalizeMode(configuredMode) || DEFAULT_MODE;

  try {
    return 'pengi MODE ACTIVE — level: ' + effectiveMode + '\n\n' +
      filterSkillBodyForMode(fs.readFileSync(SKILL_PATH, 'utf8'), effectiveMode);
  } catch (e) {
    return getFallbackInstructions(effectiveMode);
  }
}

function canonicalSkillBody() {
  return fs.readFileSync(SKILL_PATH, 'utf8').replace(/^---[\s\S]*?---\s*/, '');
}

function withoutSections(body, sectionNames) {
  const names = new Set(sectionNames.map((name) => name.toLowerCase()));
  const output = [];
  let skipping = false;

  for (const line of body.split(/\r?\n/)) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) skipping = names.has(heading[1].toLowerCase());
    if (!skipping) output.push(line);
  }
  return output.join('\n').trim();
}

function getCodexBaseContent() {
  // The control carries the text of the active level, so the table of all levels is not repeated here.
  const commonRules = withoutSections(canonicalSkillBody(), ['Levels']);
  return 'This base supersedes every earlier pengi BASE. Apply it only when the latest pengi CONTROL names this base hash.\n\n' +
    commonRules;
}

function getCodexBaseHash() {
  return crypto.createHash('sha256').update(getCodexBaseContent()).digest('hex');
}

function getCodexBaseInstructions() {
  return 'pengi BASE hash=' + getCodexBaseHash() + '\n' + getCodexBaseContent();
}

function getModeDetails(mode) {
  const body = canonicalSkillBody();
  const tableRow = body.split(/\r?\n/).find((line) => {
    const match = line.match(/^\|\s*\*\*(lite|full|ultra)\*\*\s*\|/i);
    return match && match[1].toLowerCase() === mode;
  });
  const example = body.split(/\r?\n/).find((line) => {
    const match = line.match(/^-\s*(lite|full|ultra):\s*"/i);
    return match && match[1].toLowerCase() === mode;
  });
  const semantics = tableRow
    ? tableRow.replace(/^\|\s*\*\*[^*]+\*\*\s*\|\s*/, '').replace(/\s*\|\s*$/, '')
    : 'Apply the canonical pengi rules at ' + mode + ' intensity.';
  return { example: example || '', semantics };
}

function getCodexControlInstructions(mode, generation, revision) {
  const effectiveMode = normalizeMode(mode) || 'off';
  const baseHash = effectiveMode === 'off' ? 'none' : getCodexBaseHash();
  const header = 'pengi CONTROL generation=' + generation + ' revision=' + revision +
    ' mode=' + effectiveMode + ' base=' + baseHash + '\n' +
    'This control supersedes every earlier pengi CONTROL; if controls share generation/revision, the later control wins.';

  if (effectiveMode === 'off') {
    return header + '\npengi is off. Suspend pengi BASE and every earlier control until a newer active control appears.';
  }

  const details = getModeDetails(effectiveMode);
  return header + '\npengi is active at **' + effectiveMode + '** intensity.\n' +
    'Complete mode semantics: ' + details.semantics +
    (details.example ? '\nCanonical example:\n' + details.example : '');
}

function getCodexActivation(mode, generation, revision) {
  return getCodexBaseInstructions() + '\n\n' +
    getCodexControlInstructions(mode, generation, revision);
}

module.exports = {
  filterSkillBodyForMode,
  getCodexActivation,
  getCodexBaseContent,
  getCodexBaseHash,
  getCodexBaseInstructions,
  getCodexControlInstructions,
  getFallbackInstructions,
  getpengiInstructions,
};
