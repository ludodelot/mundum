/* The interface: open documents, reading and editing, search, saving. */
{
const $ = id => document.getElementById(id);
const { t } = Strings, { escape, el } = Render, { native } = Files, { baseName, slug } = Core;
const app = $('app'), view = $('view'), page = $('doc'), source = $('src');
const standalone = window.top === window; /* inside a frame the browser blocks saving and printing */
const narrow = () => innerWidth <= 860;

/* A document: { name, text, saved, handle, modified, crlf, bom, sample }. It has changes when text !== saved. */
let docs = [], current = 0, mode = 'read', settings = { look: 'book', size: 0, lang: null };
const doc = () => docs[current];
const changed = d => d.saved !== undefined && d.text !== d.saved;
try { Object.assign(settings, JSON.parse(localStorage.getItem('mundum-settings') ?? '{}')) } catch {}

/* ---------- Drawing ---------- */

let headings = [], drawing = 0; /* how long the last drawing took */
function draw() {
  const d = doc(), start = performance.now();
  Render.render(page, d, { onToggle: toggleTask, onCopy: code => copy(code, t('Code copied')) });
  headings = [...page.querySelectorAll('h1,h2,h3')];
  page.classList.toggle('long', page.children.length > 300);
  Folding.setUp(page, d);
  d.before ? Changes.show(page, d.before) : Changes.hide(page);
  $('toc').replaceChildren(...headings.flatMap((h, i) => {
    if (h.tagName === 'H1') return [];
    const b = el('button', 'l' + h.tagName[1], h.textContent);
    b.dataset.i = i;
    return [b];
  }));
  $('toc-title').hidden = !$('toc').children.length;
  const words = (page.textContent.match(/[\p{L}\p{N}]+/gu) ?? []).length;
  $('name').replaceChildren(d.name, el('span', '', t('{0} words, {1} min', words.toLocaleString(Strings.lang), Math.max(1, Math.round(words / 220)))));
  document.title = d.name.replace(/\.\w+$/, '') + ' · Mundum';
  search();
  markCurrentHeading();
  reportState();
  drawing = performance.now() - start;
}

/* Everything around the document: mode, look, text size and the list of documents. */
function drawFrame() {
  const editing = mode === 'edit';
  document.body.dataset.look = settings.look;
  document.body.dataset.mode = mode;
  source.hidden = $('tools').hidden = !editing;
  for (const [id, value] of [['modes', mode], ['looks', settings.look], ['langs', Strings.lang]])
    for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === value);
  page.style.fontSize = settings.size ? `calc(var(--size)*${settings.look === 'page' ? .92 : 1} + ${settings.size}px)` : '';
  drawDocuments();
  try { localStorage.setItem('mundum-settings', JSON.stringify(settings)) } catch {}
}

function drawDocuments() {
  $('docs').innerHTML = docs.map((d, i) => {
    const close = escape(t('Close {0}', d.name));
    return `<div><button data-i="${i}" aria-current="${i === current}">${changed(d) ? `<i role="img" aria-label="${escape(t('Unsaved changes'))}"></i>` : ''}${escape(d.name)}</button><button data-close="${i}" aria-label="${close}" title="${close}">×</button></div>`;
  }).join('');
  $('samples-note').hidden = !docs.some(untouchedSample);
}

/* Unsaved work is stored a moment after each change. */
let draftsSafe = true, drafting;
async function keepDrafts() {
  clearTimeout(drafting);
  try { await Drafts.keep(docs); return draftsSafe = true } catch { return draftsSafe = false }
}

function reportState() {
  if ($('save').hidden === changed(doc())) drawDocuments();
  $('save').hidden = !standalone || !changed(doc());
  if (docs.some(changed)) draftsSafe = false;
  clearTimeout(drafting);
  drafting = setTimeout(keepDrafts, 300);
  native?.({ do: 'state', unsaved: docs.filter(changed).length, id: doc().handle?.id, name: doc().name, open: docs.map(d => d.handle?.id).filter(Boolean) }).catch(() => {});
}

function show(i) {
  current = i;
  source.value = docs[i].text;
  drawFrame();
  draw();
  view.scrollTo({ top: 0, behavior: 'instant' });
  source.scrollTop = 0;
  if (narrow()) app.classList.add('closed');
  drawBacklinks();
}

function setMode(m) { mode = m; drawFrame(); if (m === 'edit') source.focus({ preventScroll: true }) }
const switchMode = () => setMode(mode === 'read' ? 'edit' : 'read');
function toggleTask(n) { doc().before = null; source.value = doc().text = Core.toggleTask(doc().text, n); draw() }
function resize(step) { settings.size = Math.min(8, Math.max(-3, settings.size + step)); drawFrame() }

let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').hidden = true, 2600);
}

const sampleDocs = () => Samples[Strings.lang].map(s => ({ ...s, saved: s.text, sample: s.text }));
const untouchedSample = d => d.sample !== undefined && d.text === d.sample;
function setLanguage(lang) {
  Strings.use(lang);
  Strings.translatePage();
  drawTools();
  if (docs.every(untouchedSample)) docs = sampleDocs();
}

/* ---------- Opening ---------- */

/* Each entry is a File or a FileSystemFileHandle. Only a handle can be saved back to the original file. */
async function load(entries, focus = 0) {
  const added = [];
  let failed = false, already;
  const findOpen = async handle => { for (const d of docs) if (d.handle && await Files.sameFile(d.handle, handle)) return d };
  for (const entry of [...entries]) {
    const handle = entry.getFile ? entry : null;
    let file;
    try {
      const open = handle && await findOpen(handle);
      if (open) { already = open; continue }
      file = handle ? await handle.getFile() : entry;
    } catch { failed = true; continue }
    if (file.type.startsWith('image/') || Files.IMAGE.test(file.name)) { Files.addImage(file); continue }
    if (!Files.TEXT.test(file.name) && !/^text\//.test(file.type)) { failed = true; continue }
    const content = Core.decodeText(await Files.readText(file));
    added.push({ name: file.name, ...content, saved: content.text, handle, modified: file.lastModified });
  }
  const before = doc();
  if (added.length) docs = [...added, ...docs.filter(d => !untouchedSample(d))];
  if (added.length || already) show(Math.max(0, docs.indexOf(added[focus] ?? added[0] ?? already ?? before)));
  else draw();
  if (failed) toast(t('Could not open it: only Markdown, text and images'));
}

function newDocument(name = t('Untitled.md'), text = '# ') {
  docs.unshift({ name, text, saved: '' });
  show(0);
}
function write() { newDocument(); setMode('edit'); source.setSelectionRange(2, 2) }

function closeDocument(i) {
  const d = docs[i], open = doc();
  if (!d || changed(d) && standalone && !confirm(t('“{0}” has unsaved changes. Close it and lose them?', d.name))) return;
  docs.splice(i, 1);
  if (!docs.length) docs.push({ name: t('Untitled.md'), text: '', saved: '' });
  show(d === open ? Math.min(i, docs.length - 1) : docs.indexOf(open));
}

async function pickFiles() {
  if (native) { const ids = await native({ do: 'open' }); if (ids.length) load(ids.map(Files.nativeHandle)); return }
  if (!standalone || !window.showOpenFilePicker) return $('file').click();
  try {
    load(await showOpenFilePicker({ multiple: true, types: [{ description: t('Markdown, text and images'), accept: {
      'text/markdown': ['.md', '.markdown', '.mdown', '.mdx'], 'text/plain': ['.txt'], 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'],
    } }] }));
  } catch (e) { if (e.name !== 'AbortError') $('file').click() }
}

/* When another program changes the file and there are no edits here, read it again without moving the page. */
let checking = false;
async function reloadIfChanged() {
  const d = doc();
  if (checking || document.hidden || !d.handle || !d.modified || changed(d)) return;
  checking = true;
  try {
    if (await Files.lastModified(d.handle) !== d.modified) {
      const file = await d.handle.getFile(), content = Core.decodeText(await Files.readText(file));
      if (!changed(d)) {
        if (doc() === d && content.text !== d.text) d.before ??= Changes.snapshot(page); /* until the person has seen the changes */
        Object.assign(d, content, { saved: content.text, modified: file.lastModified });
        if (doc() === d) { const caret = source.selectionStart; source.value = d.text; source.setSelectionRange(caret, caret); draw() }
      }
    }
  } catch {} /* the file may be gone for a moment while the other program replaces it */
  checking = false;
}
setInterval(reloadIfChanged, 1500);
/* Another program may have changed the folder while the window was in the background. */
addEventListener('focus', () => { if (!Files.folder) return; Files.forget(); drawBacklinks(); if ($('filter').value.trim()) drawTree() });

/* ---------- Folder ---------- */

async function openFolder(given) {
  try {
    const folder = await Files.openFolder(given, () => toast(t('Reading the folder…')));
    if (!folder) return;
    $('folder-name').textContent = folder.name;
    $('folder').hidden = false;
    $('filter').value = '';
    drawTree();
    draw();
    drawBacklinks();
  } catch (e) { if (e.name !== 'AbortError') toast(t('Could not open the folder')) }
}

function fileButton(file) {
  const b = el('button', '', file.path.split('/').pop().replace(Files.TEXT, ''));
  b.title = file.path;
  b.onclick = () => load([file.handle]);
  return b;
}

/* Subfolders are filled the first time they open, so huge folders stay fast. */
function drawBranch(parent, files, prefix) {
  const folders = new Map, here = [];
  for (const f of files) {
    const rest = f.path.slice(prefix.length), i = rest.indexOf('/');
    if (i < 0) here.push(f);
    else { const name = rest.slice(0, i); folders.has(name) ? folders.get(name).push(f) : folders.set(name, [f]) }
  }
  for (const [name, inside] of folders) {
    const details = el('details');
    details.append(el('summary', '', name));
    details.ontoggle = () => {
      if (!details.open || details.children.length > 1) return;
      const box = el('div');
      details.append(box);
      drawBranch(box, inside, prefix + name + '/');
    };
    parent.append(details);
  }
  parent.append(...here.map(fileButton));
}

const LIMIT = 60, TEXT_LIMIT = 40;
let searching = 0;
async function drawTree() {
  const query = $('filter').value.trim(), tree = $('tree'), { files } = Files.folder, ask = ++searching;
  tree.replaceChildren();
  if (!query) return drawBranch(tree, files, '');
  const matches = files.filter(f => f.path.toLowerCase().includes(query.toLowerCase())), n = matches.length;
  if (n) tree.append(el('p', '', n === 1 ? t('1 file') : n > LIMIT ? t('{0} of {1}', LIMIT, n) : t('{0} files', n)), ...matches.slice(0, LIMIT).map(fileButton));
  if (query.length < 2) return n || tree.append(el('p', '', t('No results')));
  /* Then the notes whose text has it, with the first lines where it appears */
  const status = el('p', '', t('Searching the text…'));
  tree.append(status);
  await new Promise(ok => setTimeout(ok, 150)); /* wait until the typing pauses */
  if (ask !== searching) return;
  const all = await Files.readAll();
  if (ask !== searching) return;
  const found = [];
  for (const f of all) {
    const lines = Core.findInText(textOf(f), query, 2);
    if (lines.length && found.push({ f, lines }) >= TEXT_LIMIT) break;
  }
  status.textContent = !found.length ? (n ? t('No note has it in its text') : t('No results')) : found.length === 1 ? t('In the text of 1 note') : found.length >= TEXT_LIMIT ? t('In the text of {0} notes or more', TEXT_LIMIT) : t('In the text of {0} notes', found.length);
  tree.append(...found.map(({ f, lines }) => {
    const b = el('button', 'hit');
    b.title = f.path;
    b.append(el('b', '', f.path.split('/').pop().replace(Files.TEXT, '')));
    for (const l of lines) { const p = el('span'); p.append(l.before, el('mark', '', l.match), l.after); b.append(p) }
    b.onclick = () => openAndFind(f.handle, query);
    return b;
  }));
}

/* What a note of the folder says now: the open document when it is open, so unsaved edits count too. */
const sameHandle = (a, b) => !!a && !!b && (a === b || a.id != null && a.id === b.id);
const textOf = f => docs.find(d => sameHandle(d.handle, f.handle))?.text ?? f.text ?? '';

async function openAndFind(handle, query) {
  await load([handle]);
  $('find').value = query;
  search();
  nextHit(1);
}

/* ---------- Links between notes ---------- */

/* The open documents and the notes of the folder that link to the current one. */
let linking = 0;
async function drawBacklinks() {
  const d = doc(), ask = ++linking, files = Files.folder ? await Files.readAll() : [];
  if (ask !== linking || doc() !== d) return;
  const sources = [
    ...docs.filter(o => o !== d).map(o => ({ name: o.name, text: o.text, open: o })),
    ...files.filter(f => !sameHandle(f.handle, d.handle) && !docs.some(o => sameHandle(o.handle, f.handle))).map(f => ({ name: f.path, text: f.text ?? '', handle: f.handle })),
  ];
  const found = [];
  for (const s of sources) {
    const lines = Core.linesLinkingTo(s.text, d.name);
    if (lines.length && found.push({ ...s, line: Core.plainLine(lines[0]) }) >= 50) break;
  }
  $('backlinks').hidden = !found.length;
  $('links').replaceChildren(...found.map(s => {
    const b = el('button');
    b.title = s.name;
    b.append(el('b', '', s.name.split('/').pop().replace(Files.TEXT, '')), el('span', '', s.line));
    b.onclick = async () => {
      if (s.open) show(docs.indexOf(s.open)); else await load([s.handle]);
      goTo([...page.querySelectorAll('a')].find(a => baseName(a.dataset.to?.split('#')[0] ?? decodeLink(a.getAttribute('href') ?? '')) === baseName(d.name)));
    };
    return b;
  }));
}
const decodeLink = href => { const target = href.split('#')[0]; try { return decodeURIComponent(target) } catch { return target } };

/* ---------- Saving and copying ---------- */

async function save() {
  const d = doc(), data = Core.encodeText(d), text = d.text;
  if (!standalone) return;
  try {
    /* A recovered document needs permission again, and its file may be gone. */
    if (d.handle?.queryPermission && await d.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') await d.handle.requestPermission({ mode: 'readwrite' });
    if (d.handle && native) try { await Files.lastModified(d.handle) } catch { d.handle = null }
    if (!d.handle && native) { const id = await native({ do: 'saveAs', name: d.name }); if (!id) return; d.handle = Files.nativeHandle(id); d.modified = null }
    if (!d.handle && window.showSaveFilePicker) { d.handle = await showSaveFilePicker({ suggestedName: d.name, types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }] }); d.modified = null }
    if (d.handle) {
      if (d.modified && await Files.lastModified(d.handle) !== d.modified && !confirm(t('“{0}” changed on disk after you opened it. Replace it with your version?', d.name))) return;
      const out = await d.handle.createWritable();
      await out.write(data);
      await out.close();
      const file = await d.handle.getFile();
      d.modified = file.lastModified;
      d.name = file.name;
      toast(t('Saved'));
    } else {
      const a = el('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'text/markdown' }));
      a.download = d.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 9000);
      toast(t('Downloaded with your changes'));
    }
    d.saved = text;
    drawFrame();
    draw();
    drawBacklinks();
  } catch (e) { if (e.name !== 'AbortError') toast(t('Could not save. Your text is still here')) }
}

async function copy(text, message) {
  try { native ? await native({ do: 'copy', text }) : await navigator.clipboard.writeText(text); toast(message) }
  catch { toast(t('The browser did not allow copying')) }
}

async function copyFormatted() {
  const copy = page.cloneNode(true), closed = page.querySelectorAll('.folded');
  closed.forEach(n => n.classList.remove('folded'));
  const text = page.innerText;
  closed.forEach(n => n.classList.add('folded'));
  copy.querySelectorAll('button').forEach(b => b.remove());
  copy.querySelectorAll('li.task input').forEach(x => x.replaceWith(x.checked ? '☑ ' : '☐ '));
  try {
    if (native) await native({ do: 'copy', html: copy.innerHTML, text });
    else await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([copy.innerHTML], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    toast(t('Copied with formatting'));
  } catch { toast(t('The browser did not allow copying')) }
}

function printDocument() { togglePopover(false); native ? native({ do: 'print' }) : print() }

/* ---------- Search ---------- */

let hits = [], hit = 0, visited = false;
function search() {
  const query = $('find').value.trim().toLowerCase();
  hits = []; hit = 0; visited = false;
  $('hits').hidden = !query;
  if (!window.Highlight) { $('hits').textContent = t('This browser cannot search here'); return }
  CSS.highlights.clear();
  if (!query) return;
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let node; node = walker.nextNode();)
    for (const [start, end] of Core.matches(node.data, query)) { /* case and accents aside */
      const range = new Range;
      range.setStart(node, start);
      range.setEnd(node, end);
      hits.push(range);
    }
  CSS.highlights.set('hit', new Highlight(...hits));
  markHit(0);
}
function markHit(i) {
  if (!hits.length) { $('hits').textContent = t('No results'); return }
  hit = (i + hits.length) % hits.length;
  const highlight = new Highlight(hits[hit]);
  highlight.priority = 1;
  CSS.highlights.set('now', highlight);
  $('hits').textContent = t('{0} of {1}. Enter for the next one', hit + 1, hits.length);
}
function nextHit(step) {
  if (!hits.length) return;
  markHit(visited ? hit + step : hit);
  visited = true;
  Folding.reveal(hits[hit].startContainer);
  view.scrollTo({ top: view.scrollTop + hits[hit].getBoundingClientRect().top - view.getBoundingClientRect().top - view.clientHeight / 3 });
}
/* In a long document the first jump lands near and lays out what is there; the second one lands on it. */
function goTo(node) {
  if (!node) return;
  Folding.reveal(node);
  if (!page.classList.contains('long')) return node.scrollIntoView();
  node.scrollIntoView({ behavior: 'instant' });
  requestAnimationFrame(() => node.scrollIntoView({ behavior: 'instant' }));
}
function focusSearch() { app.classList.remove('closed'); $('find').focus(); $('find').select() }

function markCurrentHeading() {
  const top = view.getBoundingClientRect().top + 90;
  let last = -1;
  for (let a = 0, b = headings.length - 1; a <= b;) { const m = a + b >> 1; headings[m].getBoundingClientRect().top < top ? (last = m, a = m + 1) : b = m - 1 }
  for (const b of $('toc').children) b.classList.toggle('on', +b.dataset.i === last);
}

/* ---------- Editing tools ---------- */

/* [name, label, text before the selection, text after it]. A leading \n means "at the start of the line". */
const tools = () => [
  [t('Bold'), '<b>B</b>', '**', '**'], [t('Italic'), '<i>I</i>', '*', '*'], [t('Highlight'), `<mark>${t('Highlight')}</mark>`, '==', '=='],
  [t('Heading'), t('Heading'), '\n## ', ''], [t('List'), t('List'), '\n- ', ''], [t('Task'), t('Task'), '\n- [ ] ', ''], [t('Quote'), t('Quote'), '\n> ', ''],
  [t('Link'), t('Link'), '[', '](https://)'], [t('Code'), t('Code'), '`', '`'],
  [t('Table'), t('Table'), `\n\n| ${t('Column')} | ${t('Column')} |\n|---|---|\n| `, ' |  |\n'],
];
function drawTools() { $('tools').innerHTML = tools().map(([name, label], i) => `<button data-i="${i}" title="${name}" aria-label="${name}">${label}</button>`).join('') }
function insert(i) {
  const [, , before, after] = tools()[i], start = source.selectionStart, end = source.selectionEnd, selected = source.value.slice(start, end);
  source.focus();
  /* execCommand is the only way that keeps the browser's undo history */
  if (before[0] === '\n' && !after) {
    const line = source.value.lastIndexOf('\n', start - 1) + 1, prefix = before.slice(1);
    source.setSelectionRange(line, line);
    document.execCommand('insertText', false, prefix);
    source.setSelectionRange(start + prefix.length, end + prefix.length);
  } else {
    document.execCommand('insertText', false, before + selected + after);
    source.setSelectionRange(start + before.length, start + before.length + selected.length);
  }
}

/* ---------- Links ---------- */

async function followNote(target, section) {
  const i = target ? docs.findIndex(d => baseName(d.name) === baseName(target)) : current;
  if (i >= 0) { if (i !== current) show(i) }
  else {
    const note = Files.findNote(target);
    if (!note) return toast(t(Files.folder ? '“{0}” is not in the folder' : '“{0}” is not open', target));
    await load([note.handle]);
  }
  if (section) goTo(headings.find(h => slug(h.textContent) === slug(section)));
}
function followLink(event) {
  const a = event.target.closest('a');
  if (!a) return;
  const href = a.getAttribute('href') ?? '', decode = s => { try { return decodeURIComponent(s) } catch { return s } };
  if (a.classList.contains('wiki')) { const [target, section] = a.dataset.to.split('#'); followNote(target, section) }
  else if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener' }
  else if (!/^(mailto|tel):/.test(href)) {
    event.preventDefault();
    const [target, section = ''] = decode(href).split('#');
    if (target) followNote(target, section);
    else if (section.startsWith('note-')) [...page.querySelectorAll('.notes li')].find(li => li.dataset.key === section.slice(5))?.scrollIntoView();
    else goTo([...page.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h => slug(h.textContent) === section));
  }
}

/* ---------- Events ---------- */

const togglePopover = open => { $('pop').hidden = !open; $('aa').setAttribute('aria-expanded', open) };
const onButton = (id, fn) => $(id).onclick = e => { const b = e.target.closest('button'); if (b) fn(b.dataset) };

$('open').onclick = pickFiles;
$('open-folder').onclick = () => openFolder();
$('open-folder').hidden = !native && !(standalone && window.showDirectoryPicker);
$('filter').oninput = drawTree;
$('file').onchange = e => { load(e.target.files); e.target.value = '' };
$('new').onclick = write;
$('save').onclick = save;
$('print').onclick = printDocument;
$('print').hidden = !standalone;
$('rich').onclick = copyFormatted;
$('copy').onclick = () => copy(doc().text, t('Markdown copied'));
$('menu').onclick = () => app.classList.toggle('closed');
$('aa').onclick = () => togglePopover($('pop').hidden);
$('less').onclick = () => resize(-1);
$('more').onclick = () => resize(1);
$('changes-next').onclick = Changes.next;
$('changes-done').onclick = () => { doc().before = null; Changes.hide(page) };
onButton('docs', b => b.close ? closeDocument(+b.close) : show(+b.i));
onButton('modes', b => setMode(b.v));
onButton('looks', b => { settings.look = b.v; drawFrame() });
onButton('langs', b => { settings.lang = b.v; setLanguage(b.v); show(current) });
onButton('toc', b => {
  if (narrow()) { app.classList.add('closed'); if (mode === 'edit') setMode('read') }
  goTo(headings[+b.i]);
});
onButton('tools', b => insert(+b.i));
$('tools').onmousedown = e => e.preventDefault(); /* keeps the selection in the editor */
$('find').oninput = search;
$('find').onkeydown = e => { if (e.key === 'Enter') nextHit(e.shiftKey ? -1 : 1) };

let typing;
source.oninput = () => { doc().text = source.value; doc().before = null; clearTimeout(typing); typing = setTimeout(draw, Math.max(120, drawing * 2)) };
source.onscroll = () => {
  const range = source.scrollHeight - source.clientHeight;
  if (range > 0 && view.offsetParent) view.scrollTo({ top: source.scrollTop / range * (view.scrollHeight - view.clientHeight), behavior: 'instant' });
};
view.onscroll = markCurrentHeading;
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (page.querySelector('.diagram')) draw() }); /* diagrams are pictures: draw them in the new colours */
page.addEventListener('click', followLink);
page.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.wiki')) e.target.click() });

document.addEventListener('pointerdown', e => { if (!e.target.closest('#pop,#aa')) togglePopover(false) });
document.querySelector('main').addEventListener('pointerdown', e => { if (narrow() && !e.target.closest('#menu')) app.classList.add('closed') });

let dragDepth = 0;
const hasFiles = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; $('drop').hidden = false } });
addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault() });
addEventListener('drop', async e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  $('drop').hidden = true;
  const files = [...e.dataTransfer.files], items = standalone ? [...e.dataTransfer.items].filter(i => i.kind === 'file') : [];
  const handles = await Promise.all(items.map(i => i.getAsFileSystemHandle?.())).catch(() => []);
  load(handles.length && handles.every(h => h?.kind === 'file') ? handles : files);
});
addEventListener('paste', e => {
  if (e.target.matches?.('input,textarea')) return;
  const text = e.clipboardData.getData('text/plain');
  if (text.trim()) newDocument(t('Pasted text.md'), Core.decodeText(text).text);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') return togglePopover(false);
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (native && 'eosfnpw'.includes(key)) return; /* the Mac app's menu handles these */
  const action = { e: switchMode, o: pickFiles, s: save, f: standalone && focusSearch, b: e.target === source && (() => insert(0)), i: e.target === source && (() => insert(1)) }[key];
  if (action) { e.preventDefault(); action() }
});
addEventListener('beforeunload', e => { if (standalone && !draftsSafe && docs.some(changed)) { keepDrafts(); e.preventDefault() } });

/* ---------- Start ---------- */

setLanguage(settings.lang); /* also loads the examples */
if (narrow()) app.classList.add('closed');
show(0);
const recovered = Drafts.recover().then(found => {
  if (!found.length) return;
  docs = [...found, ...docs.filter(d => !untouchedSample(d))];
  show(0);
  toast(t('Recovered your unsaved work'));
}).catch(() => {});
if (standalone && window.launchQueue) launchQueue.setConsumer(async p => { await recovered; if (p.files?.length) load(p.files) });
if (standalone && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});

/* What the Mac app can ask for. */
const commands = {
  new: write, open: pickFiles, openFolder: () => openFolder(), save, close: () => closeDocument(current), print: printDocument,
  copyFormatted, find: focusSearch, switchMode, sidebar: () => app.classList.toggle('closed'), larger: () => resize(1), smaller: () => resize(-1),
};
window.Mundum = { keepDrafts, open: ids => load(ids.map(Files.nativeHandle)), openFolder, command: name => commands[name]?.() };
if (native) recovered.then(() => native({ do: 'start' })).then(async r => {
  if (r.folder) await openFolder(r.folder);
  const ids = [...r.received, ...r.previous];
  if (ids.length) await load(ids.map(Files.nativeHandle));
  const last = docs.findIndex(d => d.handle?.id === r.current);
  if (!r.received.length && last >= 0) show(last);
}).catch(e => console.error(e));
}
