/* Unsaved work survives closing, crashing and restarting. It stays in this browser (or in the Mac app) until it is saved or closed. */
(() => {
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
  const tab = id(), stored = new Map; /* key -> text already stored */
  let db;

  const done = request => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error) });
  const open = () => db ??= new Promise((ok, no) => {
    const request = indexedDB.open('mundum', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'key' });
    request.onsuccess = () => ok(request.result);
    request.onerror = () => no(request.error);
  });

  /* Each tab holds a lock while it lives, so another tab does not take its drafts. */
  const liveTabs = async () => navigator.locks ? new Set((await navigator.locks.query()).held.map(l => l.name)) : new Set;
  navigator.locks?.request('mundum-' + tab, () => new Promise(() => {})).catch(() => {});

  const worthKeeping = d => d.text !== d.saved && (d.handle || /[^#\s]/.test(d.text));

  /* Makes the store match the open documents. Resolves once it is on disk. */
  async function keep(docs) {
    const wanted = new Map;
    for (const d of docs) if (worthKeeping(d)) wanted.set(d.key ??= id(), d);
    const put = [...wanted].filter(([key, d]) => stored.get(key) !== d.text), gone = [...stored.keys()].filter(key => !wanted.has(key));
    if (!put.length && !gone.length) return;
    const tx = (await open()).transaction('drafts', 'readwrite', { durability: 'strict' }), store = tx.objectStore('drafts');
    const finished = new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error) });
    const kept = [];
    for (const [key, { name, text, saved, handle, modified, crlf, bom }] of put) {
      store.put({ key, tab, name, text, saved, modified, crlf, bom, path: handle?.id, handle: handle?.id ? null : handle });
      kept.push([key, text]);
    }
    for (const key of gone) store.delete(key);
    await finished;
    for (const [key, text] of kept) stored.set(key, text);
    for (const key of gone) stored.delete(key);
  }

  async function recover() {
    const [live, all] = [await liveTabs(), await done((await open()).transaction('drafts').objectStore('drafts').getAll())];
    return all.filter(d => !live.has('mundum-' + d.tab)).map(({ path, tab, ...d }) => {
      stored.set(d.key, null); /* null: stored again under this tab the next time */
      return { ...d, handle: path ? Files.nativeHandle(path) : d.handle };
    });
  }

  globalThis.Drafts = { keep, recover };
})();
