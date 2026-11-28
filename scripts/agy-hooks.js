#!/usr/bin/env node
// pengi — install or remove the Antigravity CLI hooks (hooks/agy-hooks.json)
// in ~/.gemini/config/hooks.json (default) or <cwd>/.agents/hooks.json
// (--project), merging with whatever groups are already there. Only entries
// that run one of pengi's own hooks/pengi-*.js scripts are added or removed;
// every other group and every other entry stays as it was.
//
//   node scripts/agy-hooks.js install [--project]
//   node scripts/agy-hooks.js uninstall [--project]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { isShellSafe } = require('../hooks/pengi-config');

const ROOT = path.join(__dirname, '..');
const TEMPLATE = path.join(ROOT, 'hooks', 'agy-hooks.json');
const pengi_HOOK = /[\\/]hooks[\\/]pengi-[\w-]+\.js(?=["'\s]|$)/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function ispengiHook(entry) {
  return Boolean(entry && typeof entry.command === 'string' && pengi_HOOK.test(entry.command));
}

function hooksPath(scope) {
  return scope === 'project'
    ? path.join(process.cwd(), '.agents', 'hooks.json')
    : path.join(os.homedir(), '.gemini', 'config', 'hooks.json');
}

// Missing file → empty config. Malformed JSON throws a SyntaxError so the
// caller can refuse to touch the file rather than overwrite it.
function readConfig(file) {
  let config = {};
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (!isPlainObject(config)) {
    throw new Error(file + ' must contain a JSON object; nothing was changed');
  }
  for (const [group, value] of Object.entries(config)) {
    if (!isPlainObject(value)) {
      throw new Error(file + ': ' + group + ' must be an object; nothing was changed');
    }
  }
  const pengi = config.pengi;
  if (pengi) {
    for (const [key, value] of Object.entries(pengi)) {
      if (key === 'enabled') {
        if (typeof value !== 'boolean') {
          throw new Error(file + ': pengi.enabled must be a boolean; nothing was changed');
        }
        continue;
      }
      if (!Array.isArray(value)) {
        throw new Error(file + ': pengi.' + key + ' must be an array; nothing was changed');
      }
    }
  }
  return config;
}

function writeConfig(file, config) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

// The template's pengi_DIR placeholder becomes this checkout's absolute
// path. Forward slashes run unchanged under cmd, PowerShell and bash, and the
// same allowlist that guards the statusline snippet keeps shell metacharacters
// out of the command string.
function pengiEntries() {
  const root = ROOT.replace(/\\/g, '/');
  if (!isShellSafe(root)) {
    throw new Error('pengi is checked out at a path with shell metacharacters (' + ROOT +
      '); move it, or copy hooks/agy-hooks.json by hand and quote the path for your shell');
  }
  const template = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));
  const hooks = {};
  for (const [event, entries] of Object.entries(template.pengi)) {
    hooks[event] = entries.map((entry) => ({ ...entry, command: entry.command.replace(/pengi_DIR/g, root) }));
  }
  return hooks;
}

function strippengi(pengi) {
  for (const [event, entries] of Object.entries(pengi)) {
    if (!Array.isArray(entries)) continue;
    const kept = entries.filter((entry) => !ispengiHook(entry));
    if (kept.length) pengi[event] = kept;
    else delete pengi[event];
  }
}

function install(scope) {
  const file = hooksPath(scope);
  const config = readConfig(file);
  if (!config.pengi) config.pengi = {};
  strippengi(config.pengi);
  for (const [event, entries] of Object.entries(pengiEntries())) {
    config.pengi[event] = [...(config.pengi[event] || []), ...entries];
  }
  writeConfig(file, config);
  return file;
}

// Returns the file it changed, or null when there was nothing of pengi's in it.
function uninstall(scope) {
  const file = hooksPath(scope);
  if (!fs.existsSync(file)) return null;
  const config = readConfig(file);
  const before = JSON.stringify(config);
  if (config.pengi) {
    strippengi(config.pengi);
    const hasEvents = Object.values(config.pengi).some(Array.isArray);
    if (!hasEvents) delete config.pengi;
  }
  if (JSON.stringify(config) === before) return null;
  if (Object.keys(config).length === 0) {
    fs.unlinkSync(file);
  } else {
    writeConfig(file, config);
  }
  return file;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const action = args[0];
  const scope = args.includes('--project') ? 'project' : 'user';
  try {
    if (action === 'install') {
      const file = install(scope);
      console.log('Installed pengi hooks in ' + file);
      console.log('Start a new Antigravity conversation to activate.');
    } else if (action === 'uninstall') {
      const file = uninstall(scope);
      console.log(file
        ? 'Removed pengi hooks from ' + file
        : 'No pengi hooks in ' + hooksPath(scope));
    } else {
      console.error('usage: node scripts/agy-hooks.js install|uninstall [--project]');
      process.exit(1);
    }
  } catch (e) {
    if (e instanceof SyntaxError) {
      console.error(hooksPath(scope) + ' is not valid JSON; nothing was changed, fix it by hand (' + e.message + ')');
    } else {
      console.error(e.message);
    }
    process.exit(1);
  }
}

module.exports = { hooksPath, install, ispengiHook, uninstall };
