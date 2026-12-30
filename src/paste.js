/* Turns formatted text (from Word, Google Docs, a web page or an email) into Markdown.
   The HTML is parsed in a separate document that never loads or runs anything. */
(() => {
  const BLOCK = new Set('ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY CENTER DD DIV DL DT FIGCAPTION FIGURE FOOTER H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION TABLE UL'.split(' '));
  const SKIP = new Set('STYLE SCRIPT META LINK TITLE HEAD NOSCRIPT TEMPLATE BUTTON INPUT SELECT TEXTAREA SVG O:P'.split(' '));
  const css = (n, name) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i').exec(n.getAttribute?.('style') ?? '')?.[1].trim().toLowerCase();

  const escape = s => s.replace(/[\\`*[\]]|<(?=[a-z/!?])|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/giu, '\\$&');
  const escapeStart = s => s.replace(/^(#{1,6}|[-+>]|={2,}|-{2,})(?=\s|$)/, '\\$1').replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
  /* **word ** is not bold in Markdown: the spaces go outside */
  function around(mark, s) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    return m[2] ? m[1] + mark + m[2] + mark + m[3] : s;
  }

  function inline(node, on = {}) {
    if (node.nodeType === 3) { const s = node.data.replace(/[ \t\r\n\f]+/g, ' ').replace(/\u00a0/g, ' '); return on.code ? s : escape(s) }
    if (node.nodeType !== 1 || SKIP.has(node.nodeName.toUpperCase()) || /ignore/.test(css(node, 'mso-list') ?? '')) return '';
    const tag = node.nodeName;
    if (on.raw && tag === 'X-MD') return node.textContent;
    if (tag === 'BR') return on.cell ? ' ' : '\\\n';
    if (tag === 'IMG') { const src = node.getAttribute('src') ?? '', alt = escape(node.getAttribute('alt') ?? ''); return /^https?:/.test(src) || on.images?.(src) ? `![${alt}](${on.images?.(src) || src})` : '' }
    if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP' || tag === 'TT') { const s = node.textContent, tick = s.includes('`') ? '``' : '`'; return s.trim() ? tick + (tick === '``' ? ` ${s} ` : s) + tick : s }
    const weight = css(node, 'font-weight'), slant = css(node, 'font-style'), line = css(node, 'text-decoration') ?? css(node, 'text-decoration-line') ?? '';
    const heavy = weight ? weight === 'bold' || +weight >= 600 : tag === 'B' || tag === 'STRONG', leaning = slant ? slant === 'italic' : tag === 'I' || tag === 'EM' || tag === 'CITE';
    const bold = heavy && !on.bold, italic = leaning && !on.italic, struck = (tag === 'S' || tag === 'DEL' || tag === 'STRIKE' || /line-through/.test(line)) && !on.struck;
    const now = { ...on, bold: on.bold || bold, italic: on.italic || italic, struck: on.struck || struck };
    let s = [...node.childNodes].map(n => inline(n, now)).join('');
    if (tag === 'MARK') s = around('==', s);
    if (struck) s = around('~~', s);
    if (italic) s = around('*', s);
    if (bold) s = around('**', s);
    if (tag === 'A') { const href = node.getAttribute('href') ?? ''; if (/^(https?:|mailto:|tel:)/i.test(href) && s.trim()) return around('', s).replace(/^(\s*)([\s\S]*?)(\s*)$/, (all, a, b, c) => `${a}[${b}](${href.replace(/[()\s]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29')})${c}`) }
    return s;
  }
  const tidy = s => s.replace(/[ \t]+/g, ' ').replace(/ *\\\n */g, '\\\n').replace(/^(\s|\\\n)+|(\s|\\\n)+$/g, '').replace(/(\*\*|~~|==)(\s*)\1/g, '$2');

  const hasBlock = node => [...node.children].some(c => BLOCK.has(c.nodeName) || hasBlock(c));
  const indent = (s, by) => s.split('\n').map((l, i) => i && l ? ' '.repeat(by) + l : l).join('\n');

  function list(node, on) {
    const ordered = node.nodeName === 'OL', items = [];
    let n = +node.getAttribute('start') || 1;
    for (const li of node.children) {
      if (li.nodeName === 'UL' || li.nodeName === 'OL') { const inner = list(li, on); if (items.length) items[items.length - 1] += '\n' + indent('\n' + inner, 2).slice(1); else items.push(inner); continue }
      if (li.nodeName !== 'LI') continue;
      const box = li.querySelector(':scope>input[type=checkbox],:scope>label>input[type=checkbox],:scope>p>input[type=checkbox]'), marker = ordered ? n++ + '. ' : '- ';
      const parts = blocks(li, on), tight = parts.reduce((s, p, i) => s + (i ? /^(- |\d+\. )/.test(p) ? '\n' : '\n\n' : '') + p, '');
      items.push(marker + (box ? box.checked || box.hasAttribute('checked') ? '[x] ' : '[ ] ' : '') + indent(tight, marker.length));
    }
    return items.join('\n');
  }

  function table(node, on) {
    const rows = [...node.querySelectorAll('tr')].filter(r => r.closest('table') === node).map(r => [...r.children].flatMap(c => [tidy(inline(c, { ...on, cell: true, bold: c.nodeName === 'TH' || on.bold })).replace(/\\?\n/g, ' ').replace(/\|/g, '\\|'), ...Array(Math.max(0, Math.min(50, +c.getAttribute('colspan') || 1) - 1)).fill('')]));
    const width = Math.max(0, ...rows.map(r => r.length));
    if (!rows.length || !width) return '';
    if (rows.length === 1 && width === 1) return rows[0][0]; /* a table used as a box */
    const side = [...node.querySelector('tr').children].map(c => ({ center: ' :---: |', right: ' ---: |' })[css(c, 'text-align') ?? c.getAttribute('align')] ?? ' --- |');
    const line = r => '| ' + Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ') + ' |';
    return [line(rows[0].map(c => c.replace(/^\*\*([^*]+)\*\*$/, '$1'))), '|' + Array.from({ length: width }, (_, i) => side[i] ?? ' --- |').join(''), ...rows.slice(1).map(line)].join('\n');
  }

  /* Word writes its lists as paragraphs: the level is in the style, and the bullet or number is text. */
  const wordItem = n => n.nodeName === 'P' && /\blevel(\d)/.exec(css(n, 'mso-list') ?? '')?.[1];
  function wordList(items, on) {
    const widths = [], numbers = [];
    return items.map(p => {
      const level = wordItem(p) - 1, mark = [...p.querySelectorAll('span')].find(s => /ignore/.test(css(s, 'mso-list') ?? ''))?.textContent.trim() ?? '', ordered = /^\(?[\da-z]{1,4}[.)]/i.test(mark);
      numbers.length = level + 1;
      numbers[level] = (numbers[level] ?? (parseInt(mark) || 1) - 1) + 1;
      const marker = ordered ? numbers[level] + '. ' : '- ', before = Array.from({ length: level }, (_, i) => widths[i] ?? 2).reduce((a, b) => a + b, 0);
      widths.length = level;
      widths[level] = marker.length;
      return ' '.repeat(before) + marker + tidy(inline(p, on));
    }).join('\n');
  }

  function blocks(parent, on = {}) {
    const out = [];
    let run = [], items = [];
    const flush = () => {
      const s = tidy(run.map(n => inline(n, on)).join(''));
      if (s) out.push(s.split('\n').map(escapeStart).join('\n'));
      run = [];
      if (items.length) out.push(wordList(items, on));
      items = [];
    };
    for (const n of parent.childNodes) {
      if (n.nodeType === 1 && wordItem(n)) { if (run.length) flush(); items.push(n); continue }
      if (items.length && n.nodeType === 3 && !n.data.trim()) continue;
      const tag = n.nodeName;
      if (n.nodeType !== 1 || !(BLOCK.has(tag) || hasBlock(n))) { if (items.length && n.nodeType === 1) flush(); if (n.nodeType === 1 || n.nodeType === 3) run.push(n); continue }
      flush();
      const level = /^H([1-6])$/.exec(tag)?.[1];
      if (level) { const s = tidy(inline(n, { ...on, bold: true })).replace(/\\\n/g, ' '); if (s) out.push('#'.repeat(level) + ' ' + s) }
      else if (tag === 'HR') out.push('---');
      else if (tag === 'UL' || tag === 'OL') { const s = list(n, on); if (s) out.push(s) }
      else if (tag === 'TABLE') { const s = table(n, on); if (s) out.push(s) }
      else if (tag === 'PRE') { const s = n.textContent.replace(/\n$/, ''), fence = s.includes('```') ? '````' : '```'; out.push(`${fence}${/language-([\w+#-]+)/.exec(n.className + ' ' + n.firstElementChild?.className)?.[1] ?? ''}\n${s}\n${fence}`) }
      else if (tag === 'BLOCKQUOTE') out.push(blocks(n, on).join('\n\n').split('\n').map(l => l ? '> ' + l : '>').join('\n'));
      else out.push(...blocks(n, on));
    }
    flush();
    return out;
  }

  /* images(src) can give an address for the pictures that are not on the web */
  function toMarkdown(html, { images } = {}) {
    const page = new DOMParser().parseFromString(html, 'text/html');
    return blocks(page.body, { images }).join('\n\n');
  }

  /* Editors of code also copy HTML, only to keep their colours. That is plain text. */
  const isFormatted = data => !data.types.some(t => /vscode|jetbrains/i.test(t))
    && /<(h[1-6]|strong|b|em|i|a|ul|ol|li|table|blockquote|pre|mark|del|s)\b|mso-list|font-weight:\s*(bold|[6-9]00)|font-style:\s*italic/i.test(data.getData('text/html'));
  /* What to put in the document for a paste, or null for the plain text the browser would use. */
  function read(data) {
    if (!isFormatted(data)) return null;
    const text = toMarkdown(data.getData('text/html')), plain = data.getData('text/plain');
    return text && text !== plain ? text : null;
  }

  /* For documents that are already read into nodes: <x-md> holds Markdown that goes in as it is. */
  globalThis.Paste = { toMarkdown, read, blocksOf: body => blocks(body, { raw: true }).join('\n\n') };
})();
