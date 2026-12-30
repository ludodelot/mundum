const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('every interface string has a Spanish translation', () => {
  const dictionary = read('src/strings.js'), used = new Set;
  for (const f of ['src/app.js', 'src/render.js', 'src/editor.js']) for (const m of read(f).matchAll(/(?:\bt\(|\? |: )'([^'\n]+)'(?=[,)]| :|, target)/g)) if (m[1] !== '{}' && m[1] !== 'Markdown' && !m[1].endsWith('+') && /^[A-Z“{]/.test(m[1]) || /^\d (file|replaced|picture)/.test(m[1])) used.add(m[1]);
  for (const m of read('src/docx.js').matchAll(/\bt\('([^'\n]+)'/g)) used.add(m[1]);
  for (const m of read('index.html').matchAll(/data-t>([^<]+)</g)) used.add(m[1]);
  for (const m of read('index.html').matchAll(/(?:placeholder|aria-label)="([^"]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 50, `only found ${used.size}`);
  assert.deepEqual([...used].filter(s => !dictionary.includes(`'${s}':`)), []);
});
test('the page and the offline cache only point to files that exist', () => {
  const files = [...read('index.html').matchAll(/(?:src|href)="([^"#:]+)"/g), ...read('sw.js').matchAll(/'((?:src|vendor|icons|fonts)\/[^']+)'/g), ...[...read('src/style.css').matchAll(/url\(\.\.\/([^)]+)\)/g)]].map(m => m[1]);
  assert.ok(files.length > 30);
  assert.deepEqual(files.filter(f => !fs.existsSync(path.join(root, f))), []);
});
