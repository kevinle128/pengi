#!/usr/bin/env node
// pengi — removes state pengi wrote outside the plugin's own files:
// the mode flag, the config file, the statusline script copy, the
// statusLine entry it added to settings.json, and its entries in
// ~/.cursor/hooks.json and ~/.gemini/config/hooks.json. Plugin files themselves are removed by each host's
// own uninstall command (see README); this only cleans up what those
// commands can't see.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { getConfigPath, getClaudeDir, getQoderDir } = require('../hooks/pengi-config');
const cursorHooks = require('./cursor-hooks');
const agyHooks = require('./agy-hooks');

const STATUSLINE_SCRIPT = /(?:^|[\s"'\\/])pengi-statusline\.(?:sh|ps1)(?=$|[\s"'])/;

function removeIfExists(filePath, label) {
  try {
    fs.unlinkSync(filePath);
    console.log(`Removed ${label}: ${filePath}`);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

removeIfExists(path.join(getClaudeDir(), '.pengi-active'), 'mode flag');
removeIfExists(path.join(getClaudeDir(), '.pengi-statusline-nudged'), 'statusline nudge flag');
removeIfExists(path.join(os.homedir(), '.cursor', '.pengi-active'), 'Cursor mode flag');
removeIfExists(path.join(os.homedir(), '.gemini', 'config', '.pengi-active'), 'Antigravity mode flag');
removeIfExists(path.join(getQoderDir(), '.pengi-active'), 'Qoder mode flag');
for (const dir of [path.join(getClaudeDir(), 'pengi-modes'), path.join(os.homedir(), '.cursor', 'pengi-modes'), path.join(os.homedir(), '.gemini', 'config', 'pengi-modes'), path.join(process.env.CODEBUDDY_CONFIG_DIR || path.join(os.homedir(), '.codebuddy'), 'pengi-modes')]) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true });
    console.log(`Removed per-project mode flags: ${dir}`);
  }
}
removeIfExists(path.join(process.env.CODEBUDDY_CONFIG_DIR || path.join(os.homedir(), '.codebuddy'), '.pengi-active'), 'CodeBuddy mode flag');
removeIfExists(path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'opencode', '.pengi-active'), 'OpenCode mode flag');
removeIfExists(getConfigPath(), 'config file');
// Statusline script copies the activate hook keeps in the config dir (#1032).
for (const name of ['pengi-statusline.sh', 'pengi-statusline.ps1']) {
  removeIfExists(path.join(getClaudeDir(), name), 'statusline script');
}

// Cursor hooks (#817): drop only pengi's entries from ~/.cursor/hooks.json,
// keep every other hook the user configured there.
try {
  const hooksFile = cursorHooks.uninstall('user');
  if (hooksFile) console.log(`Removed pengi hooks from ${hooksFile}`);
} catch (e) {
  // Schema errors are plain Errors with no e.code. Only real I/O (e.code) aborts.
  if (e && e.code) throw e;
  console.warn(`~/.cursor/hooks.json is malformed — could not remove the pengi hook entries. Remove them manually from: ${cursorHooks.hooksPath('user')} (${e.message})`);
}

// Antigravity CLI: drop only pengi's entries from ~/.gemini/config/hooks.json.
try {
  const hooksFile = agyHooks.uninstall('user');
  if (hooksFile) console.log(`Removed pengi hooks from ${hooksFile}`);
} catch (e) {
  if (e && e.code) throw e;
  console.warn(`~/.gemini/config/hooks.json is malformed — could not remove the pengi hook entries. Remove them manually from: ${agyHooks.hooksPath('user')} (${e.message})`);
}

const settingsPath = path.join(getClaudeDir(), 'settings.json');
try {
  const raw = fs.readFileSync(settingsPath, 'utf8').replace(/^\uFEFF/, '');
  const settings = JSON.parse(raw);
  const cmd = settings.statusLine && settings.statusLine.command;
  // Only remove the parts pengi owns. If the user combined statuslines
  // (e.g. caveman && pengi), keep the other plugin's command intact.
  // pengi: splits on && / ; to detect other segments — good enough; a user
  // piping statuslines together is on their own.
  if (typeof cmd === 'string' && STATUSLINE_SCRIPT.test(cmd)) {
    const parts = cmd
      .split(/&&|;/)
      .map((s) => s.trim())
      .filter(Boolean);
    const others = parts.filter((s) => !STATUSLINE_SCRIPT.test(s));
    if (others.length === 0) {
      delete settings.statusLine;
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
      console.log(`Removed pengi statusLine entry from ${settingsPath}`);
    } else {
      settings.statusLine.command = others.join(' && ');
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
      console.log(`Removed pengi statusLine segment from ${settingsPath}`);
    }
  }
} catch (e) {
  if (e.code === 'ENOENT') {
    // no settings.json — nothing to clean
  } else if (e instanceof SyntaxError) {
    // pengi: malformed settings.json — can't safely edit it; leave intact, warn
    console.warn(`settings.json is malformed — could not remove the pengi statusLine entry. Remove it manually from: ${settingsPath} (${e.message})`);
  } else {
    throw e;
  }
}
