const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'hooks/claude-codex-hooks.json'), 'utf8'));
// Claude Code replaces a longer hook output with a preview of about 2,000 characters.
const LIMIT = 10000;
// Codex gives the model about 2,500 tokens of one hook output, at 4 bytes a token, and cuts the middle out.
const CODEX_LIMIT_BYTES = 10000;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pengi-limit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Runs every command of one event the way the host does, and returns what the model gets from each.
function runEvent(t, event, mode, hostEnv = {}) {
  const temp = tempDir(t);
  const workspace = path.join(temp, 'workspace');
  // More folders than the map can list, so the map is as long as it gets.
  for (let i = 0; i < 80; i++) {
    const dir = path.join(workspace, `lib${i}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.js'), `export function usefulHelperNumber${i}() {}`);
  }
  // No settings.json here, so the one-time statusline nudge is part of the output.
  const config = path.join(temp, 'claude');
  fs.mkdirSync(config);
  fs.writeFileSync(path.join(config, '.pengi-active'), mode);
  const env = { ...process.env };
  for (const name of ['PLUGIN_DATA', 'COPILOT_PLUGIN_DATA', 'QODER_SESSION_ID', 'CODEBUDDY_PLUGIN_ROOT',
    'CURSOR_VERSION', 'CLAUDE_PROJECT_DIR', 'pengi_MAP', 'pengi_MAP_CHARS', 'pengi_SUBAGENT_MATCHER']) delete env[name];
  Object.assign(env, {
    HOME: temp, USERPROFILE: temp, XDG_CONFIG_HOME: temp, CLAUDE_CONFIG_DIR: config,
    CLAUDE_PLUGIN_ROOT: root, pengi_DEFAULT_MODE: mode,
  }, hostEnv);

  return manifest.hooks[event].flatMap((entry) => entry.hooks).map(({ command }) => {
    const result = spawnSync(process.execPath, ['-e', command.match(/^node -e "(.*)"$/)[1]], {
      cwd: workspace,
      input: JSON.stringify({ session_id: 'limit', hook_event_name: event, source: 'startup', cwd: workspace }),
      encoding: 'utf8',
      env,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    if (!result.stdout.startsWith('{')) return result.stdout;
    const out = JSON.parse(result.stdout);
    return out.additionalContext || out.additional_context || (out.hookSpecificOutput || {}).additionalContext || '';
  });
}

for (const mode of ['lite', 'full', 'ultra']) {
  test(`Claude Code gets the rules, the map and the nudge uncut in ${mode} mode`, (t) => {
    const outputs = runEvent(t, 'SessionStart', mode);
    for (const output of outputs) assert.ok(output.length <= LIMIT, `one hook printed ${output.length} characters`);
    const all = outputs.join('\n');
    for (const part of [`pengi MODE ACTIVE — level: ${mode}`, 'Never cut:', 'Codebase map', 'STATUSLINE SETUP NEEDED']) {
      assert.equal(all.split(part).length, 2, `the model must get "${part}" once`);
    }
  });

  test(`a Claude Code subagent gets the rules uncut in ${mode} mode`, (t) => {
    const [output] = runEvent(t, 'SubagentStart', mode);
    assert.match(output, /Never cut:/);
    assert.ok(output.length <= LIMIT, `the hook printed ${output.length} characters`);
  });
}

test('no start hook prints anything in off mode', (t) => {
  assert.equal(runEvent(t, 'SessionStart', 'off').join(''), '');
});

for (const [host, hostEnv] of [
  ['CodeBuddy', () => ({ CODEBUDDY_PLUGIN_ROOT: root })],
  ['Cursor', () => ({ CURSOR_VERSION: '3.20.17' })],
  ['VS Code Copilot', (t) => ({ COPILOT_PLUGIN_DATA: tempDir(t) })],
]) {
  test(`${host} gets the rules and the map in one output`, (t) => {
    const [first, ...others] = runEvent(t, 'SessionStart', 'full', hostEnv(t));
    assert.match(first, /Never cut:[^]*Codebase map/);
    assert.equal(others.join(''), '');
  });
}

for (const mode of ['lite', 'full', 'ultra']) {
  test(`Codex gets the rules once and uncut in ${mode} mode`, (t) => {
    const env = { PLUGIN_DATA: tempDir(t) };
    const [first, ...others] = runEvent(t, 'SessionStart', mode, env);
    assert.match(first, /Never cut:/);
    assert.match(first, new RegExp(`pengi is active at \\*\\*${mode}\\*\\* intensity\\.\\nComplete mode semantics: \\S`));
    assert.equal(others.join(''), '');
    const bytes = Buffer.byteLength(first);
    assert.ok(bytes <= CODEX_LIMIT_BYTES, `the hook printed ${bytes} bytes`);
  });
}
