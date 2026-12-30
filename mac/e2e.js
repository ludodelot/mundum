// Runs inside the app (see mac/e2e.sh). `dir` is a temporary folder with real files.
const $ = s => document.querySelector(s), mac = m => webkit.messageHandlers.mac.postMessage(m), ok = what => mac({ do: 'log', text: 'ok   ' + what });
/* A window covered by others counts as hidden, and the app rests while hidden. The test must not depend on that. */
Object.defineProperty(document, 'hidden', { get: () => false });
await ok('starts');
const until = async (what, test) => {
  for (let i = 0; i < 100; i++) { if (await test()) return ok(what); await new Promise(r => setTimeout(r, 50)) }
  throw Error('did not happen: ' + what);
};
const read = async f => new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(atob((await mac({ do: 'read', id: dir + '/' + f })).bytes), c => c.charCodeAt(0)));
const original = await read('Real.md');

await until('opens the file it receives', () => $('#doc h1')?.textContent === 'Real file');
await until('loads the image next to the document', () => $('#doc img')?.naturalWidth > 0);
await until('opening does not touch the file', async () => await read('Real.md') === original);
/* The window buttons are centred 26 px from the top and end at about 80 px */
await until('lines the controls up with the window buttons', () => ['#menu', '#name', '#modes', '#aa', '#brand svg'].every(q => { const r = $(q).getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - 26) < 1 }));
$('#menu').click();
await until('leaves room for the window buttons without the sidebar', () => $('#app').classList.contains('closed') && $('#menu').getBoundingClientRect().left >= 88);
$('#menu').click();
for (const theme of ['dark', 'light']) {
  $(`#themes [data-v=${theme}]`).click();
  await until(`the window follows the ${theme} theme`, () => matchMedia(`(prefers-color-scheme: ${theme})`).matches);
}
for (const mode of ['edit', 'read', 'edit', 'read']) { $(`#modes [data-v=${mode}]`).click(); await new Promise(r => setTimeout(r, 60)) }
/* Only the glides: with reduced motion there are none, just short fades of colour */
const strays = document.getAnimations().filter(a => a.constructor === Animation && a.effect.pseudoElement === '::before' && a.effect.target.matches('#modes [data-v=edit]'));
if (strays.length) throw Error('a mark stays behind when the choice changes quickly');
await ok('moves one mark, not several');
$('#themes [data-v=auto]').click();
$('#doc input[type=checkbox]').click();
$('#save').click();
await until('saves only the ticked task, keeping CRLF and BOM', async () => await read('Real.md') === original.replace('- [ ] Bread', '- [x] Bread'));
/* Writing: the keys go through the same undo history as typing */
$('#modes [data-v=edit]').click();
const src = $('#src'), press = (key, more) => src.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })), before = src.value;
src.setSelectionRange(src.value.length, src.value.length);
document.execCommand('insertText', false, '\n1. one');
press('Enter');
document.execCommand('insertText', false, 'two');
await until('continues a list', () => src.value.endsWith('\n1. one\n2. two'));
press('Tab');
await until('Tab nests an item', () => src.value.endsWith('\n1. one\n   1. two'));
await until('colours the text while you write', () => !CSS.highlights || CSS.highlights.get('md-sign')?.size > 0 && $('#pen').classList.contains('painted'));
while (src.value !== before && document.execCommand('undo'));
await until('undoes it all', () => src.value === before);
const word = await Docx.open(await (await Docx.save($('#doc'), { name: 'a.docx', lang: 'en' })).arrayBuffer());
await until('exports to Word and opens it again', () => word.text.startsWith('# Real file') && word.text.includes('- [x] Bread') && word.text.includes('data:image/'));
await until('reads formatted text', () => Paste.toMarkdown('<h1>A</h1><p><b>b</b></p>') === '# A\n\n**b**');
$('#modes [data-v=read]').click();
await new Promise(r => setTimeout(r, 300));
await mac({ do: 'write', id: dir + '/Real.md', text: '# Changed outside\n' });
await until('reloads when another program changes the file', () => $('#doc h1')?.textContent === 'Changed outside');
await until('marks what the other program changed', () => $('#doc h1').classList.contains('new') && !$('#changes').hidden);
$('#changes-done').click();
await mac({ do: 'write', id: dir + '/Real.md', text: '# Formula\n\n$x^2$ costs $5 or $10\n' });
await until('draws formulas', () => $('#doc math msup') && $('#doc p').textContent.includes('$5 or $10'));
const long = '# Long\n' + Array.from({ length: 700 }, (_, i) => `\n## Section ${i}\n\n${'Some words that fill a line. '.repeat(40)}\n`).join('');
await mac({ do: 'write', id: dir + '/Real.md', text: long });
const written = Date.now();
await until('draws a long file', () => document.querySelectorAll('#doc h2').length === 700);
if (Date.now() - written > 10000) throw Error('drawing a long file took ' + (Date.now() - written) + ' ms');
[...document.querySelectorAll('#toc button')][500].click();
await until('jumps to a far section', () => { const y = [...document.querySelectorAll('#doc h2')][500].getBoundingClientRect().top - $('#view').getBoundingClientRect().top; return y > -5 && y < 110 });
[...document.querySelectorAll('#doc h2')][500].querySelector('.fold').click();
await until('folds a section', () => [...document.querySelectorAll('#doc h2')][500].nextElementSibling.offsetHeight === 0);
await mac({ do: 'read', id: '/etc/hosts' }).then(() => { throw Error('read a file nobody opened') }, () => ok('refuses files nobody opened'));
await until('shows the folder', () => !$('#folder').hidden && $('#tree').textContent.includes('Sub folder'));
$('#filter').value = 'other';
$('#filter').dispatchEvent(new Event('input'));
[...document.querySelectorAll('#tree button')].find(b => b.textContent === 'Other note').click();
await until('opens a note from a subfolder', () => $('#doc h1')?.textContent === 'Other note');
await mac({ do: 'print' });
await new Promise(r => setTimeout(r, 2500));
$('#src').value += '\nNot saved yet';
$('#src').dispatchEvent(new Event('input'));
if (!await Mundum.keepDrafts()) throw Error('drafts could not be stored');
return 'ok   keeps unsaved work';
