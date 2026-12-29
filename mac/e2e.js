// Se ejecuta dentro de la app (ver mac/e2e.sh). `dir` es una carpeta temporal con archivos de verdad.
const $ = s => document.querySelector(s), log = [];
const until = async (what, f) => { for (let i = 0; i < 100; i++) { if (await f()) return log.push('ok   ' + what); await new Promise(r => setTimeout(r, 50)) } throw Error('no ocurrió: ' + what + '\n' + log.join('\n')) };
const read = async f => { const r = await webkit.messageHandlers.mac.postMessage({ a: 'leer', id: dir + '/' + f }); return new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(atob(r.bytes), c => c.charCodeAt(0))) };
const original = await read('Real.md');

await until('abre el archivo recibido', () => $('#doc h1')?.textContent === 'Prueba real');
await until('carga la imagen que está junto al documento', () => $('#doc img')?.naturalWidth > 0);
await until('abrir no toca el archivo', async () => await read('Real.md') === original);
$('#doc input[type=checkbox]').click();
$('#save').click();
await until('guarda solo la tarea marcada, con CRLF y BOM', async () => await read('Real.md') === original.replace('- [ ] Pan', '- [x] Pan'));
await webkit.messageHandlers.mac.postMessage({ a: 'guardar', id: dir + '/Real.md', texto: '# Cambiado fuera\n' });
await until('se actualiza cuando otro programa lo cambia', () => $('#doc h1')?.textContent === 'Cambiado fuera');
await webkit.messageHandlers.mac.postMessage({ a: 'leer', id: '/etc/hosts' }).then(() => { throw Error('leyó un archivo no abierto') }, () => log.push('ok   no lee archivos que nadie abrió'));
await until('muestra la carpeta', () => !$('#folder').hidden && $('#tree').textContent.includes('Sub carpeta'));
$('#ff').value = 'otra'; $('#ff').dispatchEvent(new Event('input'));
[...document.querySelectorAll('#tree button')].find(b => b.textContent === 'Otra nota').click();
await until('abre una nota de una subcarpeta', () => $('#doc h1')?.textContent === 'Otra nota');
await webkit.messageHandlers.mac.postMessage({ a: 'imprimir' });
await new Promise(r => setTimeout(r, 2500));
return log.join('\n');
