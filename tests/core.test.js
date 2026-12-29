const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../src/core.js');

test('splits frontmatter from the body', () => {
  const r = Core.splitFrontmatter('---\ntitle: "Hola: mundo"\ntags: [a, b]\nlista:\n  - uno\n  - dos\n---\n# T\n');
  assert.deepEqual(r.props, [['title', ['Hola: mundo']], ['tags', ['a', 'b']], ['lista', ['uno', 'dos']]]);
  assert.equal(r.body, '# T\n');
});
test('a horizontal rule is not frontmatter', () => {
  assert.equal(Core.splitFrontmatter('Hola\n\n---\n\nAdiós').body, 'Hola\n\n---\n\nAdiós');
});
test('toggles only the requested task and ignores tasks in code', () => {
  const t = '---\na: 1\n---\n```\n- [ ] código\n```\n- [ ] uno\n  - [x] dos\n> 1. [ ] tres\n';
  assert.equal(Core.toggleTask(t, 0), t.replace('- [ ] uno', '- [x] uno'));
  assert.equal(Core.toggleTask(t, 1), t.replace('- [x] dos', '- [ ] dos'));
  assert.equal(Core.toggleTask(t, 2), t.replace('1. [ ] tres', '1. [x] tres'));
});
test('toggling twice gives back the same file', () => {
  const t = '* [ ] a\n\n\n+ [x] b   \n\ttexto';
  assert.equal(Core.toggleTask(Core.toggleTask(t, 0), 0), t);
});
test('keeps line endings and byte order marks', () => {
  for (const t of ['a\r\nb\r\n', 'a\nb\n', '', '\uFEFF# a\r\n']) assert.equal(Core.encodeText(Core.decodeText(t)), t);
});
test('takes footnotes out, except inside code', () => {
  const r = Core.takeFootnotes('Hola[^1]\n\n[^1]: nota\n~~~\n[^2]: código\n~~~');
  assert.deepEqual(r.notes, [{ key: '1', text: 'nota' }]);
  assert.match(r.text, /\[\^2\]: código/);
});
test('names and anchors with accents', () => {
  assert.equal(Core.baseName('notas/Pan de Aceite.md'), 'pan de aceite');
  assert.equal(Core.slug('¿Qué hacemos primero?'), 'qué-hacemos-primero');
});

test('finds added, replaced, moved and removed blocks', () => {
  const d = (a, b) => Core.diff([...a], [...b]);
  assert.deepEqual(d('abc', 'abc'), { added: [], removedAt: [] });
  assert.deepEqual(d('abc', 'abxc'), { added: [2], removedAt: [] });
  assert.deepEqual(d('abc', 'axc'), { added: [1], removedAt: [] });
  assert.deepEqual(d('abc', 'ac'), { added: [], removedAt: [1] });
  assert.deepEqual(d('abc', 'ab'), { added: [], removedAt: [2] });
  assert.deepEqual(d('', 'ab'), { added: [0, 1], removedAt: [] });
  assert.deepEqual(d('abcdef', 'xbcdfy'), { added: [0, 5], removedAt: [4] });
});
test('comparing a rewritten huge file stays fast', () => {
  const list = (n, p) => Array.from({ length: n }, (_, i) => p + i), start = Date.now();
  assert.equal(Core.diff(list(20000, 'a'), list(20000, 'b')).added.length, 20000);
  assert.ok(Date.now() - start < 1000);
});
