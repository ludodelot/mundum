/* The little of the ZIP format that .docx files need. No dependencies. */
(() => {
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n });
  const crc32 = data => { let c = -1; for (const b of data) c = c >>> 8 ^ TABLE[(c ^ b) & 255]; return ~c >>> 0 };
  const LIMIT = 300e6; /* a small file can expand without end: stop there */

  async function inflate(data, budget) {
    const out = [], reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      budget.left -= value.length;
      if (budget.left < 0) { reader.cancel(); throw Error('The file is too large') }
      out.push(value);
    }
    return new Uint8Array(await new Blob(out).arrayBuffer());
  }

  /* Returns read(name) -> Uint8Array or null, and the names. Each part is expanded only when it is read. */
  function unzip(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer), entries = new Map, budget = { left: LIMIT };
    let end = bytes.length - 22;
    while (end >= 0 && end > bytes.length - 65558 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw Error('Not a ZIP file');
    for (let i = view.getUint32(end + 16, true), n = view.getUint16(end + 10, true); n--;) {
      if (view.getUint32(i, true) !== 0x02014b50) throw Error('Damaged ZIP file');
      const length = view.getUint16(i + 28, true);
      entries.set(new TextDecoder().decode(bytes.subarray(i + 46, i + 46 + length)), { method: view.getUint16(i + 10, true), size: view.getUint32(i + 20, true), at: view.getUint32(i + 42, true) });
      i += 46 + length + view.getUint16(i + 30, true) + view.getUint16(i + 32, true);
    }
    return {
      names: [...entries.keys()],
      async read(name) {
        const e = entries.get(name);
        if (!e) return null;
        const from = e.at + 30 + view.getUint16(e.at + 26, true) + view.getUint16(e.at + 28, true), data = bytes.subarray(from, from + e.size);
        if (e.method === 0) return data;
        if (e.method === 8) return inflate(data, budget);
        throw Error('Unknown compression');
      },
    };
  }

  /* files: [[name, string or Uint8Array]]. Stored without compression: simple, and any program reads it. */
  function zip(files) {
    const parts = [], index = [];
    let at = 0;
    for (const [path, content] of files) {
      const name = new TextEncoder().encode(path), data = typeof content === 'string' ? new TextEncoder().encode(content) : content;
      const head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46)), crc = crc32(data);
      head.setUint32(0, 0x04034b50, true);
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      for (const [v, i] of [[head, 4], [entry, 6]]) {
        v.setUint16(i, 20, true); v.setUint16(i + 2, 0x800, true); v.setUint16(i + 8, 0x21, true); /* 1 January 1980: the same document always gives the same file */
        v.setUint32(i + 10, crc, true); v.setUint32(i + 14, data.length, true); v.setUint32(i + 18, data.length, true); v.setUint16(i + 22, name.length, true);
      }
      entry.setUint32(42, at, true);
      parts.push(head, name, data);
      index.push(entry, name);
      at += 30 + name.length + data.length;
    }
    const end = new DataView(new ArrayBuffer(22)), size = index.reduce((n, p) => n + p.byteLength, 0);
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, size, true); end.setUint32(16, at, true);
    return new Blob([...parts, ...index, end]);
  }

  const api = { zip, unzip, crc32 };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.Zip = api;
})();
