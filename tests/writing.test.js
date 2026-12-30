const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/writing.js');

/* | marks the caret, or both ends of the selection. ¦ is used in tables, where | is text. */
function run(before, fn, mark = '^') {
  const start = before.indexOf(mark), last = before.lastIndexOf(mark), text = before.replaceAll(mark, ''), end = last === start ? start : last - 1;
  const r = fn(text, start, end);
  if (!r) return null;
  const out = text.slice(0, r.from) + r.text + text.slice(r.to);
  return out.slice(0, r.start) + mark + (r.end > r.start ? out.slice(r.start, r.end) + mark : '') + out.slice(r.end);
}
const enter = s => run(s, W.enter), tab = s => run(s, W.tab), back = s => run(s, (t, a, b) => W.tab(t, a, b, true));
const wrap = (s, m) => run(s, (t, a, b) => W.wrap(t, a, b, m)), style = (s, k) => run(s, (t, a, b) => W.style(t, a, b, k));
const table = (s, k) => run(s, (t, a) => W.table(t, a, k));

test('Enter continues lists, tasks and quotes', () => {
  assert.equal(enter('- a^'), '- a\n- ^');
  assert.equal(enter('  * a^b'), '  * a\n  * ^b');
  assert.equal(enter('- [x] done^'), '- [x] done\n- [ ] ^');
  assert.equal(enter('> words^'), '> words\n> ^');
  assert.equal(enter('> - a^'), '> - a\n> - ^');
});
test('Enter on an empty item leaves the list, one level at a time', () => {
  assert.equal(enter('- a\n- ^'), '- a\n^');
  assert.equal(enter('- a\n  - ^'), '- a\n- ^');
  assert.equal(enter('> a\n> ^'), '> a\n^');
});
test('Enter keeps numbered lists in order', () => {
  assert.equal(enter('1. a^\n2. b\n3. c\n\nend'), '1. a\n2. ^\n3. b\n4. c\n\nend');
  assert.equal(enter('9) a^'), '9) a\n10) ^');
  assert.equal(enter('1. a^\n   - x\n2. b'), '1. a\n2. ^\n   - x\n3. b');
  assert.equal(enter('1. a^\n1. b'), '1. a\n1. ^\n1. b');
});
test('Enter does nothing special in plain text, in code or before the marker', () => {
  for (const s of ['hello^', '```\n- a^\n```', '^- a', '-^', '- a^b^', 'a - b^', '---^']) assert.equal(enter(s), null, s);
});
test('Tab nests list items and Shift Tab brings them back', () => {
  assert.equal(tab('- a\n- b^'), '- a\n  - b^');
  assert.equal(back('- a\n  - b^'), '- a\n- b^');
  assert.equal(tab('1. a\n2. b^\n'), '1. a\n   1. b^\n');
  assert.equal(back('1. a\n   1. b^'), '1. a\n2. b^');
  assert.equal(tab('- a\n^- b\n- c^'), '- a\n  ^- b\n  - c^');
  assert.equal(back('- a^'), '- a^');
  assert.equal(tab('plain^'), null);
});
test('Tab moves between cells and adds a row at the end', () => {
  const t = '| a | b |\n|---|---|\n| c | d |';
  assert.equal(tab(t.replace('a', 'a^')), t.replace('b', '^b^'));
  assert.equal(tab(t.replace('b', 'b^')), t.replace('c', '^c^'));
  assert.equal(back(t.replace('c', 'c^')), t.replace('b', '^b^'));
  assert.equal(tab(t.replace('d', 'd^') + '\n\nend'), t + '\n| ^ |  |\n\nend');
  assert.equal(tab('| a \\| b^ | c |\n|---|---|'), '| a \\| b | ^c^ |\n|---|---|');
});
test('Enter adds a row to a table, and leaves it from an empty one', () => {
  assert.equal(enter('| a^ | b |\n|---|---|\n| c | d |'), '| a | b |\n|---|---|\n| ^ |  |\n| c | d |');
  assert.equal(enter('| a | b |\n|---|---|\n| c | d |\n| ^ |  |'), '| a | b |\n|---|---|\n| c | d |\n^');
});
test('adds, removes and aligns columns and rows', () => {
  const t = '| a^ | b |\n|---|---|\n| c | d |';
  assert.equal(table(t, 'column'), '| a | ^ | b |\n| --- | --- | --- |\n| c |  | d |');
  assert.equal(table(t, 'dropColumn'), '| ^b^ |\n| --- |\n| d |');
  assert.equal(table(t, 'align'), '| ^a^ | b |\n| :-: | --- |\n| c | d |');
  assert.equal(table('| a | b |\n|---|---|\n| c^ | d |\n| e | f |', 'dropRow'), '| a | b |\n|---|---|\n| ^e | f |');
  assert.equal(table(t, 'dropRow'), null);
});
test('bold and italic go on and off', () => {
  assert.equal(wrap('a ^word^ b', '**'), 'a **^word^** b');
  assert.equal(wrap('a **^word^** b', '**'), 'a ^word^ b');
  assert.equal(wrap('a ^**word**^ b', '**'), 'a ^word^ b');
  assert.equal(wrap('a **^word^** b', '*'), 'a ***^word^*** b');
  assert.equal(wrap('a ***^word^*** b', '*'), 'a **^word^** b');
  assert.equal(wrap('a wo^rd b', '**'), 'a **^word^** b');
  assert.equal(wrap('a ^word ^b', '**'), 'a **^word^** b');
  assert.equal(wrap('a ^', '**'), 'a **^**');
});
test('styles whole lines, and takes the style off again', () => {
  assert.equal(style('ti^tle', 'h2'), '## ti^tle');
  assert.equal(style('## ti^tle', 'h2'), 'ti^tle');
  assert.equal(style('## ti^tle', 'heading'), '### ti^tle');
  assert.equal(style('# ti^tle', 'body'), 'ti^tle');
  assert.equal(style('^a\nb^', 'numbered'), '^1. a\n2. b^');
  assert.equal(style('^1. a\n2. b^', 'task'), '^- [ ] a\n- [ ] b^');
  assert.equal(style('^- a\n\n- b^', 'list'), '^a\n\nb^');
  assert.equal(style('^a\nb^', 'quote'), '^> a\n> b^');
});
test('makes links', () => {
  assert.equal(run('a ^word^', W.link), 'a [word](^https://^)');
  assert.equal(run('^https://x.org^', W.link), '[^](https://x.org)');
});
test('finds and replaces without minding capitals', () => {
  assert.deepEqual(W.find('Uno uno UNO', 'uno'), [0, 4, 8]);
  assert.equal(W.replaceAll('Uno uno UNO', 'uno', '$1'), '$1 $1 $1');
  assert.equal(W.replaceAll('aaa', 'aa', 'b'), 'ba');
  assert.equal(W.replaceAll('text', '', 'b'), 'text');
  assert.equal(W.words("Don't stop, señor 3"), 4);
});
