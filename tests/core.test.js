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

test('formulas are not confused with money', () => {
  const inline = s => Core.MATH.inline.exec(s)?.[1], block = s => Core.MATH.block.exec(s)?.[1];
  assert.equal(inline('$x^2$ is'), 'x^2');
  assert.equal(inline('$x$, and'), 'x');
  assert.equal(inline(String.raw`$a\$b$`), String.raw`a\$b`);
  for (const money of ['$5 and $10', '$5-$10', '$20,000 or $30,000', '$ 5 $', '$5']) assert.equal(inline(money), undefined, money);
  assert.equal(block('$$\na\n+ b\n$$\nafter'), 'a\n+ b');
  assert.equal(block('$$a$$'), 'a');
  assert.equal(block('$$a$$ and text'), undefined);
  const start = Date.now();
  inline('$' + 'a '.repeat(50000)); block('$$' + 'a\n'.repeat(50000));
  assert.ok(Date.now() - start < 500);
});

test('long texts parsed in pieces give the same page', () => {
  const marked = require('../vendor/marked.min.js'), filler = 'Some words with a [link][far].\n\n'.repeat(260);
  for (const open of ['', '```js\na\n\n', '~~~~\n~~~\n\n', '<!-- a\n\n', '<pre>\n\n', '<script>\n</pre>\n\n', '- item\n\n  ```\n\n', '> quote\n\n']) {
    for (const close of ['', '```\n\n', '~~~~\n\n', '-->\n\n', '</pre>\n\n', '</script>\n\n']) {
      const text = '# Title\n\n' + open + filler + '[far]: https://a.b\n\n' + close + filler + '## End\n\n' + filler;
      assert.ok(Core.parseMarkdown(marked, text) === marked.parse(text), JSON.stringify([open, close]));
    }
  }
});

test('finds the notes a text links to', () => {
  const text = '---\nlink: "[[Not this]]"\n---\nSee [[Pan de aceite]], [[Plan#Costs|the costs]] and ![[Diagram]].\n'
    + 'Also [the recipe](recetas/Pan%20de%20aceite.md#masa "Bread"), [web](https://a.b/c.md), [mail](mailto:a@b.c) and [top](#arriba).\n'
    + '![photo](foto.png) ![[foto.jpg]] `[[in code]]`\n```\n[[in a block]]\n```\n';
  assert.deepEqual(Core.linkTargets(text).map(l => l.target), ['Pan de aceite', 'Plan', 'Diagram', 'recetas/Pan de aceite.md']);
  assert.deepEqual(Core.linesLinkingTo(text, 'notas/Pan de aceite.md'), [
    'See [[Pan de aceite]], [[Plan#Costs|the costs]] and ![[Diagram]].',
    'Also [the recipe](recetas/Pan%20de%20aceite.md#masa "Bread"), [web](https://a.b/c.md), [mail](mailto:a@b.c) and [top](#arriba).',
  ]);
  assert.deepEqual(Core.linesLinkingTo(text, 'Pan.md'), []);
});

test('finds text ignoring case and accents, with a short excerpt', () => {
  const text = '# Café\n\nLa CAFETERÍA abre en marzo.\nOtra línea\n' + 'x'.repeat(200) + ' cafetería ' + 'y'.repeat(200);
  const r = Core.findInText(text, 'cafeteria');
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { line: 2, before: 'La ', match: 'CAFETERÍA', after: ' abre en marzo.' });
  assert.equal(r[1].match, 'cafetería');
  assert.ok(r[1].before.startsWith('…') && r[1].after.endsWith('…') && r[1].before.length < 50);
  assert.deepEqual(Core.findInText(text, 'café', 1).map(h => h.match), ['Café']);
  assert.deepEqual(Core.findInText('e\u0301te\u0301', 'ete'), [{ line: 0, before: '', match: 'e\u0301te\u0301', after: '' }]);
  assert.deepEqual(Core.findInText(text, '  '), []);
  assert.deepEqual(Core.findInText(text, 'nada'), []);
});

test('matches keep the original positions', () => {
  assert.deepEqual(Core.matches('Café, CAFE y cafe\u0301!', 'cafe'), [[0, 4], [6, 10], [13, 18]]);
  assert.deepEqual(Core.matches('🙂 Niño', 'nino'), [[3, 7]]);
  assert.deepEqual(Core.matches('abc', ''), []);
});

test('turns a line of Markdown into plain words', () => {
  assert.equal(Core.plainLine('> - [ ] See **[[Plan#Costs]]** and [the recipe](pan.md) or [[Pan|el pan]]'), 'See Plan › Costs and the recipe or el pan');
  assert.equal(Core.plainLine('## Title with `code` and ==mark=='), 'Title with code and mark');
});
