// Second launch: what e2e.js typed without saving has to be here.
for (let i = 0; i < 100 && !document.querySelector('#docs i'); i++) await new Promise(r => setTimeout(r, 50));
const button = document.querySelector('#docs i')?.parentElement;
if (!button) throw Error('the unsaved document was not recovered');
button.click();
const text = document.querySelector('#src').value;
if (text !== '# Other note\n\nNot saved yet') throw Error('recovered something else: ' + text);
document.querySelector('#save').click();
for (let i = 0; i < 100 && document.querySelector('#docs i'); i++) await new Promise(r => setTimeout(r, 50));
const { bytes } = await webkit.messageHandlers.mac.postMessage({ do: 'read', id: dir + '/Sub folder/Other note.md' });
if (atob(bytes) !== text) throw Error('the recovered document did not save to its file');
return 'ok   recovers unsaved work after a restart and saves it to its file';
