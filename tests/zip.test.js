const test = require('node:test');
const assert = require('node:assert/strict');
const { zip, unzip, crc32 } = require('../src/zip.js');

test('packs and unpacks', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const pack = unzip(await zip([['a.xml', '<a>ñ</a>'], ['dir/b.bin', new Uint8Array([0, 255, 1])]]).arrayBuffer());
  assert.deepEqual(pack.names, ['a.xml', 'dir/b.bin']);
  assert.equal(new TextDecoder().decode(await pack.read('a.xml')), '<a>ñ</a>');
  assert.deepEqual([...await pack.read('dir/b.bin')], [0, 255, 1]);
  assert.equal(await pack.read('nothing'), null);
});
test('refuses what is not a ZIP file', () => {
  assert.throws(() => unzip(new ArrayBuffer(3)), /Not a ZIP/);
  assert.throws(() => unzip(new TextEncoder().encode('# Just text, and long enough to look for an end').buffer), /Not a ZIP/);
});
