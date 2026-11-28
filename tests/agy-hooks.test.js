#!/usr/bin/env node
// Antigravity CLI (agy) adapter. Hooks speak agy's hooks.json contract: a
// top-level pengi group, JSON on every stdout (empty stdout is invalid), and
// injectSteps.systemMessage for SessionStart and PreInvocation. The installer
// merges into an existing hooks.json without touching unrelated groups.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const rootFwd = root.replace(/\\/g, '/');
const TEMPLATE = 'hooks/agy-hooks.json';
const { ispengiHook } = require('../scripts/agy-hooks');

for (const key of [
  'CURSOR_VERSION', 'CURSOR_PROJECT_DIR', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT',
  'CLAUDE_CONFIG_DIR', 'PLUGIN_DATA', 'COPILOT_PLUGIN_DATA', 'QODER_SESSION_ID',
  'CODEBUDDY_PLUGIN_ROOT', 'CODEBUDDY_CONFIG_DIR', 'pengi_SUBAGENT_MATCHER',
  'pengi_DEFAULT_MODE', 'XDG_CONFIG_HOME',
]) {
  delete process.env[key];
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pengi-agy-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

function run(script, env, input = '', cwd = undefined) {
  return spawnSync(process.execPath, [path.join(root, 'hooks', script), '--antigravity'], {
    env: { ...process.env, ...env },
    input,
    cwd,
    encoding: 'utf8',
  });
}

function cli(args, env, cwd = undefined) {
  return spawnSync(process.execPath, [path.join(root, 'scripts', 'agy-hooks.js'), ...args], {
    env: { ...process.env, ...env },
    cwd,
    encoding: 'utf8',
  });
}

function parse(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), result.stdout, 'stdout must be one JSON object and nothing else');
  return JSON.parse(result.stdout);
}

function text(output) {
  assert.deepEqual(Object.keys(output), ['injectSteps']);
  const message = output.injectSteps[0] && output.injectSteps[0].systemMessage;
  assert.equal(typeof message.systemMessage, 'string');
  return message.systemMessage;
}

function agyEnv(name, extra = {}) {
  const home = path.join(temp, name, 'home');
  const project = path.join(temp, name, 'project');
  const hookDir = path.join(temp, name, 'hook-cwd');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(path.join(hookDir, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(hookDir, 'lib', 'decoy.js'), 'export function decoyOnly() {}');
  return {
    home,
    project,
    hookDir,
    flag: path.join(home, '.gemini', 'config', '.pengi-active'),
    env: {
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: path.join(home, '.config'),
      ...extra,
    },
  };
}

function writeFlag(c, mode) {
  fs.mkdirSync(path.dirname(c.flag), { recursive: true });
  fs.writeFileSync(c.flag, mode);
}

function writeExport(dir, name) {
  fs.mkdirSync(path.join(dir, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'lib', name + '.js'), 'export function ' + name + '() {}');
}

test('agy hooks template is a pengi group with the two events that can inject context', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, TEMPLATE), 'utf8'));
  assert.deepEqual(Object.keys(config), ['pengi']);
  assert.deepEqual(Object.keys(config.pengi).sort(), ['PreInvocation', 'SessionStart']);
  assert.match(config.pengi.SessionStart[0].command, /pengi-activate\.js/);
  assert.match(config.pengi.PreInvocation[0].command, /pengi-mode-tracker\.js/);
  assert.equal(config.pengi.UserPromptSubmit, undefined);
  assert.equal(config.pengi.SubagentStart, undefined);
  for (const entries of Object.values(config.pengi)) {
    assert.ok(Array.isArray(entries) && entries.length === 1);
    for (const entry of entries) {
      assert.equal(entry.type, 'command');
      assert.match(entry.command, /^node "pengi_DIR\/hooks\/pengi-[\w-]+\.js" --antigravity$/);
      assert.equal(entry.timeout, 15);
      const script = entry.command.match(/hooks\/([\w.-]+\.js)/)[1];
      assert.ok(fs.existsSync(path.join(root, 'hooks', script)));
    }
  }
});

test('hook detection matches pengi commands and ignores other entries', () => {
  assert.equal(ispengiHook({
    command: 'node "/opt/p/hooks/pengi-activate.js" --antigravity',
  }), true);
  assert.equal(ispengiHook({ command: 'echo keep-me' }), false);
  assert.equal(ispengiHook({ matcher: '.*', hooks: [] }), false);
});

test('SessionStart injects the default-level ruleset and indexes payload.cwd, not the hook cwd', () => {
  const c = agyEnv('start', { pengi_DEFAULT_MODE: 'ultra' });
  writeExport(c.project, 'usefulHelper');
  const output = parse(run('pengi-activate.js', c.env, JSON.stringify({
    conversationId: 'conv-1',
    hookEventName: 'SessionStart',
    cwd: c.project,
    workspacePaths: [c.hookDir],
    lastUserInput: '',
  }), c.hookDir));
  const body = text(output);
  assert.match(body, /^pengi MODE ACTIVE — level: ultra/);
  assert.match(body, /Also question the request/);
  assert.doesNotMatch(body, /Build what was asked/);
  assert.match(body, /usefulHelper/);
  assert.doesNotMatch(body, /decoyOnly/);
  assert.doesNotMatch(body, /STATUSLINE SETUP NEEDED/);
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'ultra');
  assert.equal(fs.existsSync(path.join(c.home, '.claude')), false);
});

test('SessionStart falls back to workspacePaths[0] when cwd is absent', () => {
  const c = agyEnv('roots', { pengi_DEFAULT_MODE: 'full' });
  const viaPaths = path.join(temp, 'roots', 'via-paths');
  writeExport(viaPaths, 'fromWorkspace');
  const output = parse(run('pengi-activate.js', c.env, JSON.stringify({
    hookEventName: 'SessionStart',
    workspacePaths: [viaPaths],
  }), c.hookDir));
  const body = text(output);
  assert.match(body, /fromWorkspace/);
  assert.doesNotMatch(body, /decoyOnly/);
});

test('SessionStart with no workspace root does not index the hooks.json directory', () => {
  const c = agyEnv('no-root', { pengi_DEFAULT_MODE: 'full' });
  const output = parse(run('pengi-activate.js', c.env, JSON.stringify({
    hookEventName: 'SessionStart',
    workspacePaths: [],
  }), c.hookDir));
  const body = text(output);
  assert.match(body, /^pengi MODE ACTIVE — level: full/);
  assert.doesNotMatch(body, /decoyOnly/);
});

test('SessionStart in off mode emits {} and writes no flag', () => {
  const c = agyEnv('off', { pengi_DEFAULT_MODE: 'off' });
  const result = run('pengi-activate.js', c.env, '{}', c.hookDir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '{}');
  assert.equal(fs.existsSync(c.flag), false);
});

test('SessionStart stays on Antigravity output when PLUGIN_DATA and CURSOR_VERSION are set', () => {
  const c = agyEnv('leak', { pengi_DEFAULT_MODE: 'full' });
  const pluginData = path.join(c.home, 'plugin-data');
  fs.mkdirSync(pluginData, { recursive: true });
  c.env.PLUGIN_DATA = pluginData;
  c.env.CURSOR_VERSION = '3.20.17';
  c.env.CURSOR_PROJECT_DIR = c.project;
  const output = parse(run('pengi-activate.js', c.env, JSON.stringify({ cwd: c.project })));
  assert.match(text(output), /^pengi MODE ACTIVE — level: full/);
  assert.equal(output.hookSpecificOutput, undefined);
  assert.equal(output.additional_context, undefined);
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'full');
  assert.equal(fs.existsSync(path.join(pluginData, '.pengi-active')), false);
  assert.equal(fs.existsSync(path.join(c.home, '.cursor', '.pengi-active')), false);
});

test('PreInvocation tracks lastUserInput on invocationNum 0 and emits {} otherwise', () => {
  const c = agyEnv('prompt', { pengi_DEFAULT_MODE: 'full' });
  writeFlag(c, 'full');

  const skipped = run('pengi-mode-tracker.js', c.env, JSON.stringify({
    hookEventName: 'PreInvocation',
    invocationNum: 1,
    lastUserInput: '/pengi ultra',
    prompt: '/pengi ultra',
  }));
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.equal(skipped.stdout, '{}');
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'full');

  const sw = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    hookEventName: 'PreInvocation',
    invocationNum: 0,
    lastUserInput: '/pengi lite',
    prompt: 'do not read this prompt field',
  }))));
  assert.match(sw, /^pengi MODE CHANGED — level: lite/);
  assert.match(sw, /Build what was asked/);
  assert.doesNotMatch(sw, /Also question the request/);
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'lite');

  const report = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: '/pengi',
  }))));
  assert.equal(report, 'pengi MODE ACTIVE — level: lite');
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'lite');

  const fallback = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: null,
    prompt: '/pengi',
  }))));
  assert.equal(fallback, 'pengi MODE ACTIVE — level: lite');

  const def = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: '/pengi default ultra',
  }))));
  assert.match(def, /pengi DEFAULT SET — new sessions start in ultra/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(c.home, '.config', 'pengi', 'config.json'), 'utf8')).defaultMode, 'ultra');
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'lite');

  const off = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: '/pengi off',
  }))));
  assert.equal(off, 'pengi MODE OFF');
  assert.equal(fs.existsSync(c.flag), false);

  writeFlag(c, 'full');
  const stop = text(parse(run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: 'Stop pengi.',
  }))));
  assert.equal(stop, 'pengi MODE OFF');
  assert.equal(fs.existsSync(c.flag), false);

  const band = run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: '/pengi band off',
  }));
  assert.equal(band.status, 0, band.stderr);
  assert.equal(band.stdout, '{}');
  assert.equal(fs.existsSync(path.join(c.home, '.claude', '.pengi-band')), false);

  writeFlag(c, 'full');
  const plain = run('pengi-mode-tracker.js', c.env, JSON.stringify({
    invocationNum: 0,
    lastUserInput: 'add a normal mode toggle next to dark mode',
  }));
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(plain.stdout, '{}');
  assert.equal(fs.readFileSync(c.flag, 'utf8'), 'full');
});

test('a broken stdin payload still exits 0 with {}', () => {
  const c = agyEnv('bad-json', { pengi_DEFAULT_MODE: 'full' });
  const result = run('pengi-mode-tracker.js', c.env, '{');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '{}');
});

test('installer merges into ~/.gemini/config/hooks.json and leaves other groups alone', () => {
  const home = path.join(temp, 'install', 'home');
  fs.mkdirSync(path.join(home, '.gemini', 'config'), { recursive: true });
  const file = path.join(home, '.gemini', 'config', 'hooks.json');
  const theirs = {
    'agent-memory': {
      enabled: true,
      PreToolUse: [{ matcher: '.*', hooks: [{ type: 'command', command: 'echo memory', timeout: 10 }] }],
    },
    'orca-status': {
      enabled: false,
      PostToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'echo orca', timeout: 5 }] }],
    },
    pengi: {
      enabled: true,
      SessionStart: [{ type: 'command', command: 'echo keep-me', timeout: 1 }],
    },
  };
  fs.writeFileSync(file, JSON.stringify(theirs));
  const env = { HOME: home, USERPROFILE: home };
  const activate = { type: 'command', command: `node "${rootFwd}/hooks/pengi-activate.js" --antigravity`, timeout: 15 };
  const tracker = { type: 'command', command: `node "${rootFwd}/hooks/pengi-mode-tracker.js" --antigravity`, timeout: 15 };

  let result = cli(['install'], env);
  assert.equal(result.status, 0, result.stderr);
  let config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(config['agent-memory'], theirs['agent-memory']);
  assert.deepEqual(config['orca-status'], theirs['orca-status']);
  assert.equal(config.pengi.enabled, true);
  assert.deepEqual(config.pengi.SessionStart, [theirs.pengi.SessionStart[0], activate]);
  assert.deepEqual(config.pengi.PreInvocation, [tracker]);

  result = cli(['install'], env);
  assert.equal(result.status, 0, result.stderr);
  config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(config.pengi.SessionStart.length, 2);
  assert.equal(config.pengi.PreInvocation.length, 1);
  assert.equal(config.pengi.enabled, true);

  result = cli(['uninstall'], env);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    'agent-memory': theirs['agent-memory'],
    'orca-status': theirs['orca-status'],
    pengi: theirs.pengi,
  });
});

test('installer creates the file when absent and removes it again when only pengi lived there', () => {
  const home = path.join(temp, 'fresh', 'home');
  fs.mkdirSync(home, { recursive: true });
  const env = { HOME: home, USERPROFILE: home };
  const file = path.join(home, '.gemini', 'config', 'hooks.json');

  let result = cli(['install'], env);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Installed pengi hooks in /);
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(config), ['pengi']);
  assert.deepEqual(Object.keys(config.pengi).sort(), ['PreInvocation', 'SessionStart']);

  result = cli(['uninstall'], env);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(file), false);

  result = cli(['uninstall'], env);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No pengi hooks/);

  // enabled alone is not an event array, so it goes away with the pengi group.
  const kept = { 'agent-memory': { enabled: false } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    ...kept,
    pengi: {
      enabled: true,
      SessionStart: [{ type: 'command', command: `node "${rootFwd}/hooks/pengi-activate.js" --antigravity`, timeout: 15 }],
    },
  }));
  result = cli(['uninstall'], env);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), kept);
});

test('installer --project writes <cwd>/.agents/hooks.json', () => {
  const home = path.join(temp, 'proj', 'home');
  const project = path.join(temp, 'proj', 'repo');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  const env = { HOME: home, USERPROFILE: home };

  let result = cli(['install', '--project'], env, project);
  assert.equal(result.status, 0, result.stderr);
  const file = path.join(project, '.agents', 'hooks.json');
  assert.ok(fs.existsSync(file));
  assert.equal(fs.existsSync(path.join(home, '.gemini', 'config', 'hooks.json')), false);

  result = cli(['uninstall', '--project'], env, project);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(file), false);
});

test('installer refuses to touch a malformed hooks.json', () => {
  const home = path.join(temp, 'broken', 'home');
  fs.mkdirSync(path.join(home, '.gemini', 'config'), { recursive: true });
  const file = path.join(home, '.gemini', 'config', 'hooks.json');
  const broken = '{ "pengi": { broken';
  fs.writeFileSync(file, broken);
  const env = { HOME: home, USERPROFILE: home };

  for (const action of ['install', 'uninstall']) {
    const result = cli([action], env);
    assert.notEqual(result.status, 0, `${action} must fail on malformed JSON`);
    assert.match(result.stderr, /not valid JSON/);
    assert.equal(fs.readFileSync(file, 'utf8'), broken);
  }
});

for (const [name, config] of Object.entries({
  'root-array': [{ command: 'keep me' }],
  'group-array': { 'orca-status': [{ matcher: '.*', hooks: [] }] },
  'group-null': { 'orca-status': null },
  'pengi-array': { pengi: [] },
  'enabled-string': { pengi: { enabled: 'yes' } },
  'event-string': { pengi: { SessionStart: 'node custom-hook.js' } },
})) {
  test(`installer refuses ${name} without overwriting hooks.json`, () => {
    const c = agyEnv(`invalid-${name}`);
    const file = path.join(c.home, '.gemini', 'config', 'hooks.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const original = JSON.stringify(config, null, 2) + '\n';
    fs.writeFileSync(file, original);
    const result = cli(['install'], c.env);
    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  });
}
