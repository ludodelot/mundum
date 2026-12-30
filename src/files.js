/* Where documents and images come from: the browser's file pickers, or the Mac app. */
(() => {
  const TEXT = /\.(md|markdown|mdown|mdx|txt)$/i;
  const IMAGE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
  const SKIP = new Set(['node_modules', 'Pods', 'vendor']);

  /* The Mac app answers messages such as { do: 'read', id }. In a browser this is undefined. */
  const port = window.webkit?.messageHandlers?.mac;
  const native = port && (message => port.postMessage(message));
  const bytes = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0));

  /* A file of the Mac app, with the same shape as the browser's FileSystemFileHandle. */
  const nativeHandle = id => ({
    id, kind: 'file', name: id.split('/').pop(),
    lastModified: () => native({ do: 'modified', id }),
    async getFile() {
      const r = await native({ do: 'read', id });
      return new File([bytes(r.bytes)], r.name, { lastModified: r.modified, type: IMAGE.test(r.name) ? 'image/*' : '' });
    },
    async createWritable() {
      let text = '';
      return { write: async s => { text += s }, close: () => native({ do: 'write', id, text }) };
    },
  });

  const lastModified = async handle => handle.lastModified ? handle.lastModified() : (await handle.getFile()).lastModified;
  const sameFile = async (a, b) => a.id ? a.id === b.id : !!(await a.isSameEntry?.(b));

  /* UTF-8, or Windows-1252 when the bytes are not valid UTF-8. */
  async function readText(file) {
    const data = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data) }
    catch { return new TextDecoder('windows-1252').decode(data) }
  }

  /* The open folder: { name, files: [{ path, handle }], images: Map(lowercase name -> handle) } */
  let folder = null;
  async function openFolder(given, onStart) {
    if (native) {
      const r = given ?? await native({ do: 'openFolder' });
      if (!r) return null;
      folder = { name: r.name, files: r.files.map(f => ({ path: f.path, handle: nativeHandle(f.id) })), images: new Map };
    } else {
      const root = await showDirectoryPicker(), files = [], images = new Map;
      onStart?.();
      const walk = async (dir, path) => {
        for await (const [name, handle] of dir.entries()) {
          if (name[0] === '.' || SKIP.has(name)) continue;
          if (handle.kind === 'directory') await walk(handle, path + name + '/');
          else if (TEXT.test(name)) files.push({ path: path + name, handle });
          else if (IMAGE.test(name)) images.set(name.toLowerCase(), handle);
        }
      };
      await walk(root, '');
      folder = { name: root.name, files, images };
    }
    folder.files.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    found.clear();
    reading = null;
    return folder;
  }

  /* The text of every note in the folder, for links between notes and for searching the folder. Read once, eight files at a
     time, and again only for files whose date changed. Files over 2 MB are left out. */
  let reading = null;
  function readAll() {
    const mine = folder;
    if (!mine) return Promise.resolve([]);
    return reading ??= (async () => {
      const queue = [...mine.files];
      await Promise.all(Array.from({ length: 8 }, async () => {
        for (let f; f = queue.shift();) {
          try {
            const modified = await lastModified(f.handle);
            if (f.text != null && f.modified === modified) continue;
            const file = await f.handle.getFile();
            f.text = file.size > 2e6 ? '' : Core.decodeText(await readText(file)).text;
            f.modified = file.lastModified;
          } catch { f.text ??= '' }
        }
      }));
      return mine.files;
    })();
  }

  /* After another program may have changed the folder: the next readAll looks at the dates again. */
  const forget = () => { reading = null };

  /* A note of the folder, by path when the link has one and by name otherwise. */
  function findNote(target) {
    const path = target.replace(TEXT, '').replace(/^(\.\.?\/)+/, '').toLowerCase();
    return folder?.files.find(f => ('/' + f.path.replace(TEXT, '').toLowerCase()).endsWith('/' + path))
      ?? folder?.files.find(f => Core.baseName(f.path) === Core.baseName(target));
  }

  const loose = new Map; /* images opened by hand: lowercase name -> URL */
  const found = new Map; /* images already resolved for a document */
  const addImage = file => loose.set(file.name.toLowerCase(), URL.createObjectURL(file));
  const imageName = src => { const n = src.split(/[?#]/)[0].split('/').pop(); try { return decodeURIComponent(n) } catch { return n } };
  const imageKey = (doc, src) => (doc.handle?.id ?? '') + '|' + src;

  /* URL of an image that is already loaded, so drawing the page again does not flicker. */
  const knownImage = (doc, src) => loose.get(imageName(src).toLowerCase()) ?? found.get(imageKey(doc, src));

  async function findImage(doc, src) {
    const name = imageName(src);
    let file = await folder?.images.get(name.toLowerCase())?.getFile();
    if (!file && native && doc.handle?.id) {
      let path = src;
      try { path = decodeURIComponent(src) } catch {}
      const r = await native({ do: 'image', document: doc.handle.id, src: path });
      if (r) file = new File([bytes(r.bytes)], name, { type: r.type });
    }
    if (!file) return null;
    const url = URL.createObjectURL(file);
    found.set(imageKey(doc, src), url);
    return url;
  }

  globalThis.Files = { TEXT, IMAGE, native, nativeHandle, lastModified, sameFile, readText, openFolder, readAll, forget, findNote, addImage, imageName, knownImage, findImage, get folder() { return folder } };
})();
