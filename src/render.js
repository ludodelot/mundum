/* Turns Markdown into the page you read. Everything passes through DOMPurify before reaching the document. */
(() => {
  const { t } = Strings;
  const escape = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
  const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n };

  /* Syntax that marked does not know: [[wikilinks]], ==highlights==, [^footnotes] and $formulas$. */
  const inline = (name, start, pattern, read, html) => ({
    name, level: 'inline',
    start(src) { const i = src.search(start); return i < 0 ? undefined : i },
    tokenizer(src) { const m = pattern.exec(src); if (m) return { type: name, raw: m[0], ...read(m, this.lexer) } },
    renderer(token) { return html(token, this.parser) },
  });
  const formula = (tex, display) => display ? `<div class="math" data-tex="${escape(tex)}"></div>` : `<span class="math" data-tex="${escape(tex)}"></span>`;
  marked.use({ gfm: true, extensions: [
    { name: 'mathBlock', level: 'block', start(src) { const i = src.search(/^\$\$/m); return i < 0 ? undefined : i }, tokenizer(src) { const m = Core.MATH.block.exec(src); if (m) return { type: 'mathBlock', raw: m[0], tex: m[1] } }, renderer: k => formula(k.tex, true) },
    inline('mathDisplay', /\$\$/, Core.MATH.display, m => ({ tex: m[1] }), k => `<span class="math display" data-tex="${escape(k.tex)}"></span>`),
    inline('math', /\$/, Core.MATH.inline, m => ({ tex: m[1] }), k => formula(k.tex)),
    inline('wikilink', /!?\[\[/, /^(!?)\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/,
      m => ({ embed: m[1], to: m[2], label: m[3] || m[2] }),
      k => k.embed ? `<img src="${escape(k.to)}" alt="${escape(k.label)}">` : `<a class="wiki" tabindex="0" role="link" data-to="${escape(k.to)}">${escape(k.label)}</a>`),
    inline('highlight', /==/, /^==(?=\S)([^\n]+?)==/, (m, lexer) => ({ tokens: lexer.inlineTokens(m[1]) }), (k, parser) => `<mark>${parser.parseInline(k.tokens)}</mark>`),
    inline('footnote', /\[\^/, /^\[\^([^\]\s]+)\]/, m => ({ key: m[1] }), k => `<sup><a href="#note-${escape(k.key)}">${escape(k.key)}</a></sup>`),
  ] });

  /* Images never load on their own: src is set aside before the HTML reaches the page. */
  DOMPurify.addHook('afterSanitizeAttributes', node => {
    const src = node.getAttribute?.('src');
    if (src != null && !/^data:image\//.test(src)) { node.setAttribute('data-src', src); node.removeAttribute('src') }
  });
  const clean = html => DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'picture', 'track'],
    FORBID_ATTR: ['style', 'id', 'name', 'srcset', 'background', 'poster'],
  });

  const readableDate = v => /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v + 'T12:00').toLocaleDateString(Strings.lang, { day: 'numeric', month: 'long', year: 'numeric' }) : v;

  function addProperties(root, props) {
    const title = props.find(([k]) => /^(title|t[ií]tulo)$/i.test(k));
    if (title && !root.querySelector('h1')) root.prepend(el('h1', '', title[1].join(', ')));
    const shown = props.filter(p => p !== title && p[1].length);
    if (!shown.length) return;
    const list = el('dl', 'props');
    for (const [key, values] of shown) { const row = el('div'); row.append(el('dt', '', key), el('dd', '', values.map(readableDate).join(', '))); list.append(row) }
    const h1 = root.querySelector('h1');
    if (!h1 || h1 !== root.firstElementChild) return root.prepend(list);
    const next = h1.nextElementSibling;
    (next?.tagName === 'P' ? next : h1).after(list);
  }

  /* > [!warning] Title */
  const CALLOUTS = { note: 'Note', tip: 'Tip', warning: 'Warning', important: 'Important', caution: 'Caution', danger: 'Danger', info: 'Info', example: 'Example', question: 'Question' };
  function drawCallouts(root) {
    for (const quote of root.querySelectorAll('blockquote')) {
      const p = quote.firstElementChild;
      const m = p?.tagName === 'P' && /^\[!([\w-]+)\][+-]?[ \t]*([^\n]*)\n?/.exec(p.innerHTML);
      if (!m) continue;
      const kind = m[1].toLowerCase(), box = el('div', 'call ' + kind), title = el('b', 't');
      p.innerHTML = p.innerHTML.slice(m[0].length);
      if (!p.innerHTML.trim()) p.remove();
      title.innerHTML = m[2] || escape(CALLOUTS[kind] ? t(CALLOUTS[kind]) : m[1]);
      box.append(title, ...quote.childNodes);
      quote.replaceWith(box);
    }
  }

  function drawTasks(root, onToggle) {
    root.querySelectorAll('li input[type=checkbox]').forEach((box, i) => {
      const li = box.closest('li'), text = el('div');
      li.className = 'task' + (box.checked ? ' done' : '');
      box.disabled = false;
      box.remove();
      text.append(...li.childNodes);
      li.append(box, text);
      box.setAttribute('aria-label', text.textContent.trim().split('\n')[0]);
      box.onchange = () => onToggle(i);
    });
  }

  /* Wide tables scroll on their own, and columns of figures align to the right. */
  const FIGURE = /^[-+−~≈$€£]?\s?\d[\d.,\s]*\s?(%|€|\$|£|[A-Za-z]{1,3})?$/;
  function drawTables(root) {
    for (const table of root.querySelectorAll('table')) {
      const box = el('div', 'scroll'), rows = [...table.rows];
      table.replaceWith(box);
      box.append(table);
      for (let c = 0; c < (rows[0]?.cells.length ?? 0); c++) {
        const values = rows.slice(1).map(r => r.cells[c]?.textContent.trim()).filter(Boolean);
        if (values.length && values.every(v => FIGURE.test(v))) for (const r of rows) r.cells[c]?.classList.add('num');
      }
    }
  }

  function drawCode(root, onCopy) {
    for (const pre of root.querySelectorAll('pre')) {
      const code = pre.querySelector('code');
      if (!code) continue;
      const lang = /language-([\w+#-]+)/.exec(code.className)?.[1], source = code.textContent;
      if (lang && window.hljs?.getLanguage(lang)) code.innerHTML = hljs.highlight(source, { language: lang }).value;
      const box = el('div', 'code'), button = el('button', '', t('Copy'));
      button.onclick = () => onCopy(source);
      pre.replaceWith(box);
      box.append(pre, button);
    }
  }

  /* Formulas become MathML, which the browser draws itself. KaTeX loads the first time a document needs it. */
  let katexReady;
  const loadKatex = () => katexReady ??= new Promise((ok, no) => {
    const script = el('script');
    script.src = 'vendor/katex.min.js';
    script.onload = ok;
    script.onerror = no;
    document.head.append(script);
  });
  function drawFormulas(root) {
    for (const code of root.querySelectorAll('pre>code.language-math')) { const box = el('div', 'math'); box.dataset.tex = code.textContent.trim(); code.parentElement.replaceWith(box) }
    const nodes = root.querySelectorAll('.math[data-tex]');
    for (const n of nodes) n.textContent = n.dataset.tex;
    if (!nodes.length) return;
    const drawAll = () => {
      for (const n of nodes) {
        try { katex.render(n.dataset.tex, n, { output: 'mathml', displayMode: n.matches('div,.display'), throwOnError: true, strict: 'ignore', maxExpand: 1000 }) }
        catch (e) { n.replaceChildren(el('code', '', n.dataset.tex)); n.title = e.message }
      }
    };
    window.katex ? drawAll() : loadKatex().then(drawAll, () => {});
  }

  /* ```mermaid blocks become diagrams. Mermaid draws in a hidden frame (src/diagram.html), loaded the first time a document
     needs it, and the result comes back as a picture: its styles never reach the page and nothing in it can run. */
  let frame, frameReady, asked = 0;
  const waiting = new Map, pictures = new Map; /* "theme\nsource" -> data URL, so drawing the page again does not flicker */
  const darkPage = () => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const diagramTheme = () => darkPage() ? 'dark' : 'neutral';
  const openFrame = () => frameReady ??= new Promise((ok, no) => {
    frame = el('iframe', 'drawing');
    frame.src = 'src/diagram.html';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    addEventListener('message', e => {
      if (!frame || e.source !== frame.contentWindow) return;
      const { id, svg, error, ready } = e.data ?? {};
      if (ready) return ok();
      waiting.get(id)?.({ svg, error });
      waiting.delete(id);
    });
    setTimeout(() => no(new Error(t('The diagram tool did not start'))), 30000);
    document.body.append(frame);
  });
  async function drawDiagram(source, theme) {
    const key = theme + '\n' + source;
    if (pictures.has(key)) return pictures.get(key);
    await openFrame();
    const id = ++asked, { svg, error } = await new Promise(ok => { waiting.set(id, ok); frame.contentWindow.postMessage({ id, source, theme }, '*') });
    if (error != null) throw new Error(error);
    if (pictures.size > 200) pictures.clear();
    pictures.set(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    return pictures.get(key);
  }
  function drawDiagrams(root) {
    const theme = diagramTheme();
    for (const code of root.querySelectorAll('pre>code.language-mermaid')) {
      const source = code.textContent.trim(), box = el('div', 'diagram'), pre = code.parentElement;
      box.dataset.diagram = source;
      pre.replaceWith(box);
      box.append(pre); /* the text shows until the picture is ready */
      const show = url => { const img = el('img', theme); img.alt = t('Diagram'); img.src = url; box.replaceChildren(img) };
      const known = pictures.get(theme + '\n' + source);
      if (known) { show(known); continue }
      box.classList.add('waiting');
      drawDiagram(source, theme).then(show, e => box.prepend(el('p', 'broken', t('This diagram could not be drawn: {0}', e.message)))).finally(() => box.classList.remove('waiting'));
    }
  }

  /* Local images are looked up near the document. Web images wait for a click, so opening a file sends nothing. */
  function drawImages(root, doc) {
    for (const img of root.querySelectorAll('img[data-src]')) {
      const src = img.dataset.src, known = Files.knownImage(doc, src);
      if (known) { img.src = known; continue }
      const name = Files.imageName(src), label = (img.alt && img.alt !== name ? img.alt + ' · ' : '') + (name || t('Image'));
      const web = /^https:/.test(src), holder = el(web ? 'button' : 'span', 'noimg');
      img.replaceWith(holder);
      if (web) {
        holder.textContent = t('{0}. Hosted at {1}: click to load it', label, new URL(src).host);
        holder.onclick = () => {
          img.onerror = () => { img.replaceWith(holder); holder.textContent = t('{0}. Could not be loaded', label) };
          img.src = src;
          holder.replaceWith(img);
        };
      } else {
        holder.textContent = t('{0}. Open the image or its folder too to see it', label);
        Files.findImage(doc, src).then(url => { if (url) { img.src = url; holder.replaceWith(img) } }).catch(() => {});
      }
    }
  }

  function addFootnotes(root, notes) {
    if (!notes.length) return;
    const section = el('section', 'notes');
    section.innerHTML = '<ol>' + clean(notes.map(n => `<li data-key="${escape(n.key)}">${marked.parseInline(n.text)}</li>`).join('')) + '</ol>';
    root.append(section);
  }

  function render(root, doc, { onToggle, onCopy }) {
    const { props, body } = Core.splitFrontmatter(doc.text), { text, notes } = Core.takeFootnotes(body);
    root.innerHTML = clean(Core.parseMarkdown(marked, text));
    addProperties(root, props);
    drawCallouts(root);
    drawTasks(root, onToggle);
    drawTables(root);
    addFootnotes(root, notes);
    drawFormulas(root);
    drawDiagrams(root);
    drawCode(root, onCopy);
    drawImages(root, doc);
    if (!root.textContent.trim() && !root.querySelector('img')) root.replaceChildren(el('p', 'empty', t('This document is empty. Choose Edit to write.')));
  }

  globalThis.Render = { render, escape, el };
})();
