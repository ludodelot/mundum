/* The text box where you write: keys, buttons, colours, and find and replace. What each one does to the text is in writing.js. */
(() => {
  const { t } = Strings, { icon } = Render;
  const apple = /Mac|iPhone|iPad/.test(navigator.platform), cmd = apple ? '⌘' : 'Ctrl+', alt = apple ? '⌥⌘' : 'Ctrl+Alt+';
  let source, under;

  /* execCommand is the only way that keeps the browser's undo history. */
  function apply(edit) {
    if (!edit) return false;
    const { from, to, text, start, end } = edit;
    source.focus({ preventScroll: true });
    if (text !== source.value.slice(from, to)) {
      source.setSelectionRange(from, to);
      document.execCommand(text ? 'insertText' : 'delete', false, text);
    }
    source.setSelectionRange(start, end);
    return true;
  }
  const at = fn => apply(fn(source.value, source.selectionStart, source.selectionEnd));
  const style = kind => at((s, a, b) => Writing.style(s, a, b, kind)), wrap = mark => at((s, a, b) => Writing.wrap(s, a, b, mark)), table = what => at((s, a) => Writing.table(s, a, what));

  /* ---------- Buttons ---------- */

  const newTable = () => {
    const from = source.selectionStart, value = source.value, before = !from || value.slice(0, from).endsWith('\n\n') ? '' : value[from - 1] === '\n' ? '\n' : '\n\n', name = t('Column');
    const text = `${before}| ${name} | ${name} |\n| --- | --- |\n|  |  |\n${value[from] && value[from] !== '\n' ? '\n' : ''}`;
    apply({ from, to: from, text, start: from + before.length + 2, end: from + before.length + 2 + name.length });
  };
  const tools = () => [
    ['bold', t('Bold'), cmd + 'B', () => wrap('**')], ['italic', t('Italic'), cmd + 'I', () => wrap('*')], ['mark', t('Highlight'), '', () => wrap('==')],
    ['heading', t('Heading'), alt + '2', () => style('heading')], ['list', t('List'), '', () => style('list')], ['numbered', t('Numbered list'), '', () => style('numbered')], ['task', t('Task'), '', () => style('task')], ['quote', t('Quote'), '', () => style('quote')],
    ['link', t('Link'), cmd + 'K', () => at(Writing.link)], ['code', t('Code'), '', () => wrap('`')], ['table', t('Table'), '', newTable],
  ];
  /* With the caret in a table, the bar offers what you can do to it */
  const tableTools = () => [
    ['row', t('Add row'), '', () => table('row')], ['column', t('Add column'), '', () => table('column')], ['align', t('Align column'), '', () => table('align')],
    ['drop-row', t('Delete row'), '', () => table('dropRow')], ['drop-column', t('Delete column'), '', () => table('dropColumn')],
  ];
  let inTable = false;
  function drawTools() {
    document.getElementById('tools').innerHTML = [...tools().map((x, i) => [x, i]).filter(([x]) => !inTable || ['bold', 'italic', 'mark', 'link', 'code'].includes(x[0])), ...inTable ? tableTools().map((x, i) => [x, i + 100]) : []]
      .map(([[image, name, key], i]) => `<button data-i="${i}"${i > 99 ? ' class="t"' : ''} title="${name}${key && ' ' + key}" aria-label="${name}">${icon(image)}</button>`).join('');
  }
  const act = i => i > 99 ? tableTools()[i - 100][3]() : tools()[i][3]();

  /* ---------- Keys ---------- */

  function key(e) {
    if (e.isComposing) return;
    const main = apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey, done = () => { e.preventDefault(); e.stopPropagation() };
    if (e.key === 'Enter' && !main && !e.altKey) { if (e.shiftKey ? false : at(Writing.enter)) done() }
    else if (e.key === 'Tab' && !main && !e.altKey) { if (at((s, a, b) => Writing.tab(s, a, b, e.shiftKey))) done() }
    else if (main && e.altKey && /^Digit[0-6]$/.test(e.code)) { style(e.code === 'Digit0' ? 'body' : 'h' + e.code[5]); done() }
    else if (main && !e.altKey && !e.shiftKey) {
      const run = { b: () => wrap('**'), i: () => wrap('*'), k: () => at(Writing.link) }[e.key.toLowerCase()];
      if (run) { run(); done() }
    }
  }

  function paste(e) {
    const data = e.clipboardData, a = source.selectionStart, b = source.selectionEnd, plain = data.getData('text/plain').trim();
    /* An address over some words makes a link */
    const link = a !== b && /^https?:\/\/\S+$/.test(plain) && !/^https?:|\n/.test(source.value.slice(a, b)), text = link ? `[${source.value.slice(a, b)}](${plain})` : Paste.read(data);
    if (!text || Writing.inCode(source.value, a)) return;
    e.preventDefault();
    apply({ from: a, to: b, text, start: a + text.length, end: a + text.length });
  }

  /* ---------- Colours ---------- */

  /* A layer with the same text lies under the text box, and that is the one you see. It never holds any HTML:
     colours are painted over plain text, so what you write and what you see cannot differ. */
  const LIMIT = 120000, KINDS = ['head', 'sign', 'code', 'link', 'quote'];
  const canPaint = !!window.Highlight && !!CSS.highlights;
  let node;
  const range = (a, b) => new StaticRange({ startContainer: node, startOffset: a, endContainer: node, endOffset: b });
  function paint() {
    if (!canPaint) return;
    const text = source.value, on = text.length <= LIMIT;
    under.parentElement.classList.toggle('painted', on);
    for (const k of KINDS) CSS.highlights.delete('md-' + k);
    if (!on) { node.data = ''; return }
    const last = text + '\n'; /* a final line break takes up a line only when something follows */
    if (node.data !== last) node.data = last;
    const found = Object.fromEntries(KINDS.map(k => [k, []])), add = (k, a, b) => { if (b > a) found[k].push(range(a, b)) };
    let from = 0, fence = '', front = /^---\n/.test(text) && text.indexOf('\n---', 3) > 0;
    for (const line of text.split('\n')) {
      const to = from + line.length, mark = /^[\s>]*(`{3,}|~{3,})/.exec(line)?.[1];
      if (front) { add('sign', from, to); if (from && /^---\s*$/.test(line)) front = false }
      else if (fence) { add('code', from, to); if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = '' }
      else if (mark) { fence = mark; add('code', from, to) }
      else {
        const head = /^ {0,3}#{1,6}(?=\s)/.exec(line);
        if (head) { add('sign', from, from + head[0].length); add('head', from + head[0].length, to) }
        const lead = !head && /^\s*(?:>\s?)*(?:(?:[-*+]|\d+[.)])(?=\s)(?:\s+\[[ xX]\](?=\s))?)?/.exec(line)[0];
        if (lead && lead.trim()) add('sign', from, from + lead.length);
        if (/^\s*>/.test(line)) add('quote', from + lead.length, to);
        for (const m of line.matchAll(/(`+)(?!`).+?(?<!`)\1(?!`)|!?\[\[[^\]\n]+\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/[^\s)>]+|\*+|~~|==|\\?\|/g)) {
          const a = from + m.index, b = a + m[0].length;
          if (m[0][0] === '`') add('code', a, b); else if (/^(!?\[|http)/.test(m[0])) add('link', a, b); else if (m.index >= (lead || '').length) add('sign', a, b);
        }
      }
      from = to + 1;
    }
    for (const k of KINDS) CSS.highlights.set('md-' + k, new Highlight(...found[k]));
  }
  function follow() {
    under.style.width = source.clientWidth + 'px';
    under.scrollTop = source.scrollTop;
  }

  /* ---------- Find and replace ---------- */

  let spots = [], spot = -1, query = '';
  /* The places in the text, to paint them together with the ones on the page */
  function search(q) {
    query = q;
    spots = Writing.find(source.value, q);
    spot = Math.max(0, spots.findIndex(i => i >= source.selectionStart));
    return spots.length;
  }
  const painted = () => canPaint && node.data ? spots.map(i => range(i, i + query.length)) : [];
  function top(i) {
    if (!canPaint || !node.data) return source.scrollHeight * i / Math.max(1, source.value.length);
    const r = new Range;
    r.setStart(node, i);
    r.setEnd(node, i);
    return r.getBoundingClientRect().top - under.getBoundingClientRect().top + under.scrollTop;
  }
  function goTo(i) {
    if (!spots.length) return null;
    spot = (i + spots.length) % spots.length;
    source.scrollTo({ top: top(spots[spot]) - source.clientHeight / 3, behavior: 'instant' });
    return canPaint && node.data ? range(spots[spot], spots[spot] + query.length) : null;
  }
  function replace(by, all) {
    if (!spots.length) return 0;
    const n = all ? spots.length : 1, back = document.activeElement, place = source.scrollTop, i = spots[spot];
    if (all) { const text = Writing.replaceAll(source.value, query, by); apply({ from: 0, to: source.value.length, text, start: 0, end: 0 }) }
    else apply({ from: i, to: i + query.length, text: by, start: i + by.length, end: i + by.length });
    source.scrollTop = place;
    back?.focus({ preventScroll: true });
    return n;
  }

  function setUp(box) {
    source = box;
    under = document.getElementById('under');
    node = under.appendChild(document.createTextNode(''));
    source.addEventListener('keydown', key);
    source.addEventListener('paste', paste);
    source.addEventListener('scroll', follow);
    new ResizeObserver(follow).observe(source);
    document.addEventListener('selectionchange', () => {
      if (document.activeElement !== source) return;
      const now = !!Writing.tableAt(source.value, source.selectionStart);
      if (now !== inTable) { inTable = now; drawTools() }
    });
    document.getElementById('tools').onmousedown = e => e.preventDefault(); /* keeps the selection in the editor */
  }

  globalThis.Editor = { setUp, drawTools, act, paint: () => { paint(); follow() }, search, painted, goTo, replace, get spot() { return spot }, get count() { return spots.length } };
})();
