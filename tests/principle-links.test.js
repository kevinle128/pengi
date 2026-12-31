const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const skillsDir = path.join(__dirname, '..', 'skills');
const principles = fs.readdirSync(skillsDir).filter(name => name.startsWith('principle-'));

test('each principle links to other principles that exist', () => {
  for (const name of principles) {
    const text = fs.readFileSync(path.join(skillsDir, name, 'SKILL.md'), 'utf8');
    const links = [...text.matchAll(/\*\*(principle-[a-z-]+)\*\*/g)].map(match => match[1]);
    assert.ok(links.length > 0, `${name} links to no principle`);
    for (const link of links) {
      assert.ok(principles.includes(link), `${name} links to ${link}, which does not exist`);
      assert.notEqual(link, name, `${name} links to itself`);
    }
  }
});
