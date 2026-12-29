const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/* A stand-in for macOS's `open` prints what it receives, so this runs anywhere. */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mundum-test-'));
fs.writeFileSync(path.join(dir, 'open'), '#!/bin/bash\nprintf "%s\\n" "$@"\n', { mode: 0o755 });
fs.writeFileSync(path.join(dir, 'My plan.md'), '# Plan');
test.after(() => fs.rmSync(dir, { recursive: true }));
const run = (args, input) => spawnSync(path.join(__dirname, '../mac/mundum'), args, { cwd: dir, input, encoding: 'utf8', env: { ...process.env, PATH: dir + ':' + process.env.PATH, TMPDIR: dir } });

test('the command opens files with spaces in their name', () => {
  assert.deepEqual(run(['My plan.md']).stdout.trim().split('\n'), ['-b', 'io.github.ludodelot.mundum', '--', 'My plan.md']);
});
test('the command opens piped text', () => {
  const file = run([], '# From a pipe\n').stdout.trim().split('\n').at(-1);
  assert.equal(fs.readFileSync(file, 'utf8'), '# From a pipe\n');
});
test('the command complains about files that do not exist', () => {
  const r = run(['nope.md']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /nope\.md does not exist/);
});
