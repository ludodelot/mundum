/* Opens Word documents as Markdown, and exports the page you read as a Word document. Everything happens on this computer. */
(() => {
  const { t } = Strings;
  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const kids = n => [...n?.children ?? []], child = (n, name) => kids(n).find(c => c.localName === name), at = (n, ...path) => path.reduce(child, n);
  const attr = (n, name) => { if (!n) return null; for (const a of n.attributes) if (a.localName === name) return a.value; return null }, val = (n, ...path) => attr(at(n, ...path), 'val');
  /* <w:b/> is on, <w:b w:val="0"/> is off, and nothing means whatever the style says */
  const flag = (props, name) => { const n = child(props, name); return n ? !/^(0|false|off|none)$/.test(attr(n, 'val') ?? '1') : undefined };

  /* ---------- Open ---------- */

  const MARK = 'F6D9DF';
  const MONO = /courier|consolas|menlo|monaco|mono\b|cascadia|source code/i;
  const PICTURE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' };

  async function open(buffer) {
    const file = Zip.unzip(buffer), parse = async name => { const data = await file.read(name); if (!data) return null; const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml'); return doc.querySelector('parsererror') ? null : doc.documentElement };
    const relations = async part => {
      const root = await parse(part.replace(/([^/]+)$/, '_rels/$1.rels')), dir = part.replace(/[^/]+$/, '');
      return new Map(kids(root).map(r => [r.getAttribute('Id'), { type: r.getAttribute('Type')?.split('/').pop(), external: r.getAttribute('TargetMode') === 'External', target: r.getAttribute('TargetMode') === 'External' ? r.getAttribute('Target') : r.getAttribute('Target')[0] === '/' ? r.getAttribute('Target').slice(1) : new URL(r.getAttribute('Target'), 'x://x/' + dir).pathname.slice(1) }]));
    };
    const main = (await rootRelations(parse))[0] ?? 'word/document.xml';
    const root = await parse(main), body = child(root, 'body');
    if (!body) throw Error('Not a Word document');
    const links = await relations(main), part = type => { const r = [...links.values()].find(r => r.type === type); return r ? parse(r.target) : null };
    const [styles, numbering, footnotes, endnotes] = await Promise.all([part('styles'), part('numbering'), part('footnotes'), part('endnotes')]);

    const byId = new Map(kids(styles).filter(s => s.localName === 'style').map(s => [attr(s, 'styleId'), s]));
    /* What a style says, or the style it is based on */
    const styled = (id, read) => { for (let s = byId.get(id), n = 0; s && n < 20; s = byId.get(val(s, 'basedOn')), n++) { const v = read(s); if (v != null) return v } };
    const styleName = id => (val(byId.get(id), 'name') ?? id ?? '').toLowerCase();
    const levels = new Map(kids(numbering).filter(n => n.localName === 'abstractNum').map(n => [attr(n, 'abstractNumId'), kids(n).filter(l => l.localName === 'lvl')]));
    const lists = new Map(kids(numbering).filter(n => n.localName === 'num').map(n => [attr(n, 'numId'), { from: val(n, 'abstractNumId'), levels: levels.get(val(n, 'abstractNumId')) ?? [], start: new Map(kids(n).filter(o => o.localName === 'lvlOverride').map(o => [attr(o, 'ilvl'), +val(o, 'startOverride')])) }]));

    const out = document.implementation.createHTMLDocument('').body, make = (tag, ...nodes) => { const n = out.ownerDocument.createElement(tag); n.append(...nodes); return n }, raw = s => { const n = make('x-md'); n.textContent = s; return n };
    const pictures = [], notes = [], noteKeys = new Map, noteLinks = new Map(await Promise.all([footnotes, endnotes].map(async (n, i) => [n, n && await relations([...links.values()].find(r => r.type === ['footnotes', 'endnotes'][i]).target)])));
    let skipped = 0;

    function level(p) {
      const id = val(p, 'pPr', 'pStyle'), name = styleName(id), own = val(p, 'pPr', 'outlineLvl') ?? styled(id, s => val(s, 'pPr', 'outlineLvl')), m = /^heading (\d)/.exec(name);
      if (name === 'title') return 1;
      if (m) return Math.min(6, +m[1]);
      return own != null && +own < 6 ? +own + 1 : 0;
    }
    function item(p) {
      const id = val(p, 'pPr', 'pStyle'), num = val(p, 'pPr', 'numPr', 'numId') ?? styled(id, s => val(s, 'pPr', 'numPr', 'numId'));
      if (!num || num === '0' || !lists.has(num)) return null;
      const depth = +(val(p, 'pPr', 'numPr', 'ilvl') ?? styled(id, s => val(s, 'pPr', 'numPr', 'ilvl')) ?? 0), list = lists.get(num), l = list.levels.find(l => attr(l, 'ilvl') === String(depth)), format = val(l, 'numFmt') ?? 'bullet';
      return { num, from: list.from, restarts: list.start.has(String(depth)), box: /^[☐☑☒]$/.exec(val(l, 'lvlText') ?? '')?.[0], depth, ordered: format !== 'bullet' && format !== 'none', start: list.start.get(String(depth)) || +(val(l, 'start') ?? 1) || 1 };
    }

    /* The text of a paragraph. `field` follows the links that Word writes as fields. */
    function inline(parent, into, field = { stack: [] }) {
      for (const n of parent.children) {
        const target = field.stack.at(-1)?.link ?? into;
        switch (n.localName) {
          case 'r': runOf(n, into, field); break;
          case 'hyperlink': { const r = (field.links ?? links).get(attr(n, 'id')), a = make('a'); if (r?.external) a.setAttribute('href', r.target); inline(n, a); target.append(r?.external ? a : fragment(a)); break }
          case 'del': case 'moveFrom': case 'pPr': case 'rPr': break;
          case 'oMath': target.append(raw('$' + Formulas.tex(n) + '$')); break;
          case 'oMathPara': target.append(raw('$$' + kids(n).filter(c => c.localName === 'oMath').map(Formulas.tex).join(' \\\\ ') + '$$')); break;
          case 'fldSimple': case 'ins': case 'moveTo': case 'smartTag': case 'sdtContent': case 'customXml': case 'bdo': case 'dir': inline(n, target, field); break;
          case 'sdt': { const box = at(n, 'sdtPr', 'checkbox'); if (box) { const input = make('input'); input.type = 'checkbox'; input.toggleAttribute('checked', flag(box, 'checked') ?? false); target.append(input) } else inline(child(n, 'sdtContent') ?? n, target, field) }
        }
      }
      return into;
    }
    const fragment = n => { const f = out.ownerDocument.createDocumentFragment(); f.append(...n.childNodes); return f };

    function runOf(r, into, field) {
      const props = child(r, 'rPr'), id = val(props, 'rStyle'), has = name => flag(props, name) ?? styled(id, s => flag(child(s, 'rPr'), name)) ?? false;
      if (has('vanish')) return;
      const font = at(props, 'rFonts') ?? (id && byId.has(id) ? at(byId.get(id), 'rPr', 'rFonts') : null), nodes = [];
      for (const n of r.children) {
        const text = { t: () => n.textContent, tab: () => ' ', noBreakHyphen: () => '-', sym: () => ({ f0fe: '☑', f0a8: '☐', f06f: '☐', f0fc: '✓', f0e0: '→' })[attr(n, 'char')?.toLowerCase()] ?? '' }[n.localName];
        if (text) { nodes.push(text()); continue }
        if (n.localName === 'br' || n.localName === 'cr') { if (!attr(n, 'type') || attr(n, 'type') === 'textWrapping') nodes.push(make('br')) }
        else if (n.localName === 'instrText') { const f = field.stack.at(-1); if (f) f.code += n.textContent }
        else if (n.localName === 'fldChar') {
          const kind = attr(n, 'fldCharType');
          if (kind === 'begin') field.stack.push({ code: '' });
          else if (kind === 'separate') { const f = field.stack.at(-1), url = /^\s*HYPERLINK\s+"([^"]+)"/.exec(f?.code ?? '')?.[1]; if (url) { f.link = make('a'); f.link.setAttribute('href', url); into.append(f.link) } }
          else field.stack.pop();
        }
        else if (n.localName === 'footnoteReference' || n.localName === 'endnoteReference') {
          const from = n.localName === 'footnoteReference' ? footnotes : endnotes, key = n.localName + attr(n, 'id'), note = kids(from).find(x => attr(x, 'id') === attr(n, 'id'));
          if (note && !noteKeys.has(key)) { noteKeys.set(key, notes.length + 1); notes.push(note) }
          if (note) nodes.push(raw(`[^${noteKeys.get(key)}]`));
        }
        else if (/^(drawing|pict|object|AlternateContent)$/.test(n.localName)) nodes.push(...drawing(n));
      }
      if (!nodes.length) return;
      let content = nodes;
      const wrap = tag => { content = [make(tag, ...content)] };
      if ((MONO.test(attr(font, 'ascii') ?? '') || /code|verbatim/.test(styleName(id))) && nodes.every(n => typeof n === 'string')) wrap('code');
      if (at(props, 'highlight') && val(props, 'highlight') !== 'none' || attr(at(props, 'shd'), 'fill') === MARK) wrap('mark');
      if (has('strike') || has('dstrike')) wrap('s');
      if (has('i')) wrap('em');
      if (has('b')) wrap('strong');
      (field.stack.at(-1)?.link ?? into).append(...content);
    }
    function drawing(n) {
      if (n.localName === 'AlternateContent') n = child(n, 'Choice') ?? n;
      const found = [], boxes = [...n.getElementsByTagNameNS('*', 'txbxContent')].filter(b => !b.parentElement.closest?.('txbxContent') && !/Fallback/.test(b.parentElement.parentElement?.parentElement?.localName ?? ''));
      for (const box of boxes) for (const p of kids(box)) if (p.localName === 'p') { found.push(make('br')); inline(p, found[found.push(make('span')) - 1]) }
      const alt = [...n.getElementsByTagNameNS('*', 'docPr')].map(d => d.getAttribute('descr') || '')[0] ?? '';
      for (const b of [...n.getElementsByTagNameNS('*', 'blip'), ...n.getElementsByTagNameNS('*', 'imagedata')]) {
        const r = links.get(attr(b, 'embed') ?? attr(b, 'id') ?? attr(b, 'link')), type = PICTURE[r?.target.split('.').pop().toLowerCase()];
        if (r?.external && /^https?:/.test(r.target)) { const img = make('img'); img.setAttribute('src', r.target); img.alt = alt; found.push(img) }
        else if (!type || !file.names.includes(r.target)) skipped++;
        else { let i = pictures.findIndex(p => p.path === r.target); if (i < 0) i = pictures.push({ path: r.target, type }) - 1; found.push(raw(`![${alt.replace(/[[\]\n\r]+/g, ' ').trim() || t('Image')}][image${i + 1}]`)) }
      }
      return found;
    }

    const isCode = p => { const id = val(p, 'pPr', 'pStyle'); return /code|preformatted|verbatim/.test(styleName(id)) };
    function blocks(parent, into) {
      const open = []; /* the lists we are inside of: { list, depth, num } */
      let code = null, quote = null;
      for (const n of kids(parent)) {
        if (n.localName === 'sdt') { open.length = 0; const inner = child(n, 'sdtContent'); /* a table of contents repeats the headings */ if (inner && !/table of contents/i.test(val(n, 'sdtPr', 'docPartObj', 'docPartGallery') ?? '')) blocks(inner, into); continue }
        if (n.localName === 'ins' || n.localName === 'customXml') { blocks(n, into); continue }
        if (n.localName === 'tbl') { open.length = 0; code = quote = null; into.append(table(n)); continue }
        if (n.localName !== 'p') continue;
        if (/^toc \d/.test(styleName(val(n, 'pPr', 'pStyle')))) continue;
        const content = inline(n, make('p')), h = level(n), li = !h && item(n), empty = !content.textContent.trim() && !content.querySelector('img,input,x-md');
        if (isCode(n)) { content.querySelectorAll('br').forEach(b => b.replaceWith('\n')); if (!code) { code = make('pre'); into.append(code) } else code.append('\n'); code.append(content.textContent); open.length = 0; quote = null; continue }
        code = null;
        if (empty) { if (at(n, 'pPr', 'pBdr', 'bottom') || at(n, 'pPr', 'pBdr', 'top')) into.append(make('hr')); quote = null; continue }
        if (h) { open.length = 0; quote = null; into.append(make('h' + h, ...content.childNodes)); continue }
        if (li) {
          quote = null;
          /* Another number for the same kind of list goes on counting, unless it says that it starts again */
          const goesOn = a => a.ordered === li.ordered && (a.num === li.num || li.box && a.box || a.from === li.from && !li.restarts);
          while (open.length && (open.at(-1).depth > li.depth || open.at(-1).depth === li.depth && !goesOn(open.at(-1)))) open.pop();
          if (open.at(-1)?.depth !== li.depth) {
            const list = make(li.ordered ? 'ol' : 'ul');
            if (li.ordered && li.start !== 1) list.setAttribute('start', li.start);
            (open.at(-1)?.list.lastElementChild ?? into).append(list);
            open.push({ ...li, list });
          }
          if (li.box) content.prepend(li.box);
          const box = /^\s*([☐☑☒✓])\s*/.exec(content.textContent);
          if (box && !content.querySelector('input')) { const text = out.ownerDocument.createTreeWalker(content, 4).nextNode(); if (text?.data.trimStart()[0] === box[1]) { text.data = text.data.trimStart().slice(1).trimStart(); const input = make('input'); input.type = 'checkbox'; input.toggleAttribute('checked', box[1] !== '☐'); content.prepend(input) } }
          open.at(-1).list.append(make('li', ...content.childNodes));
          continue;
        }
        /* A paragraph with a tick box in front, outside any list, is a task too */
        if (content.firstElementChild?.nodeName === 'INPUT' && !content.firstChild.data?.trim()) { let list = into.lastElementChild; if (!list?.matches('ul.tasks')) { list = make('ul'); list.className = 'tasks'; into.append(list) } list.append(make('li', ...content.childNodes)); open.length = 0; quote = null; continue }
        open.length = 0;
        const note = /^note (\w+)$/.exec(styleName(val(n, 'pPr', 'pStyle')))?.[1];
        if (note) {
          if (quote?.kind !== note) { quote = make('blockquote'); quote.kind = note; into.append(quote); content.replaceChildren(raw(`[!${note}] ${content.textContent.trim()}`)) }
          quote.append(content);
          continue;
        }
        if (quote?.kind) quote = null;
        if (/quote|quotation|block text/.test(styleName(val(n, 'pPr', 'pStyle')))) { if (!quote) { quote = make('blockquote'); into.append(quote) } quote.append(content); continue }
        quote = null;
        into.append(content);
      }
      return into;
    }
    function table(n) {
      const rows = kids(n).flatMap(r => r.localName === 'tr' ? [r] : r.localName === 'sdt' ? kids(child(r, 'sdtContent')).filter(x => x.localName === 'tr') : []);
      return make('table', ...rows.map((r, y) => make('tr', ...kids(r).flatMap(c => c.localName === 'sdt' ? kids(child(c, 'sdtContent')) : [c]).filter(c => c.localName === 'tc').map(c => {
        const cell = make(y ? 'td' : 'th'), side = /^(right|end|center)$/.exec(val(child(c, 'p'), 'pPr', 'jc') ?? '')?.[1];
        if (side) cell.setAttribute('align', side === 'center' ? side : 'right');
        const span = val(c, 'tcPr', 'gridSpan'), inner = make('div');
        if (span) cell.setAttribute('colspan', span);
        if (at(c, 'tcPr', 'vMerge') && val(c, 'tcPr', 'vMerge') !== 'restart') return cell;
        blocks(c, inner);
        [...inner.children].forEach((b, i) => { if (i) cell.append(make('br')); cell.append(...b.childNodes) });
        return cell;
      }))));
    }

    blocks(body, out);
    let text = Paste.blocksOf(out);
    for (let i = 0; i < notes.length; i++) text += `${i ? '\n' : '\n\n'}[^${i + 1}]: ` + kids(notes[i]).filter(p => p.localName === 'p').map(p => Paste.blocksOf(make('div', inline(p, make('p'), { stack: [], links: noteLinks.get(notes[i].parentElement) })))).join(' ').replace(/\\?\n+/g, ' ').trim();
    /* Like Google Docs does: the pictures go at the end, so the text above stays readable and the file is complete. */
    for (let i = 0; i < pictures.length; i++) {
      const url = await shrink(new Blob([await file.read(pictures[i].path)], { type: pictures[i].type }));
      text += `${i ? '\n' : '\n\n'}[image${i + 1}]: ${url ?? ''}`;
      if (!url) skipped++;
    }
    return { text: text.trim() + '\n', skipped };
  }
  async function rootRelations(parse) {
    return kids(await parse('_rels/.rels')).filter(r => /\/officeDocument$/.test(r.getAttribute('Type'))).map(r => r.getAttribute('Target').replace(/^\//, ''));
  }

  const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader; r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob) });
  const loaded = src => new Promise(ok => { const img = new Image; img.onload = () => ok(img); img.onerror = () => ok(null); img.src = src });
  const drawn = (img, most) => { const w = img.naturalWidth || 600, h = img.naturalHeight || 400, k = Math.min(1, most / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c };
  const blobOf = (canvas, type, quality) => new Promise(ok => canvas.toBlob(ok, type, quality));
  /* Photos inside a text file have to stay small */
  async function shrink(blob) {
    if (blob.size < 150000) return dataUrl(blob);
    const url = URL.createObjectURL(blob), img = await loaded(url);
    if (!img) return URL.revokeObjectURL(url), null;
    const small = await blobOf(drawn(img, 1400), 'image/webp', .82);
    URL.revokeObjectURL(url);
    return dataUrl(small && small.size < blob.size ? small : blob);
  }

  /* ---------- Export ---------- */

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const fonts = name => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`;

  function stylesXml(lang, kinds) {
    const style = (type, id, name, ppr, rpr, more = '<w:basedOn w:val="Normal"/>') => `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${more}<w:qFormat/>${ppr && `<w:pPr>${ppr}</w:pPr>`}${rpr && `<w:rPr>${rpr}</w:rPr>`}</w:style>`;
    const sizes = [44, 30, 25, 23, 22, 22], heading = i => style('paragraph', 'Heading' + i, 'heading ' + i, `<w:keepNext/><w:keepLines/><w:spacing w:before="${i === 1 ? 0 : i === 2 ? 440 : 320}" w:after="${i === 1 ? 200 : 100}" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="${i - 1}"/>`, `<w:b/><w:bCs/><w:color w:val="1B1B1E"/><w:sz w:val="${sizes[i - 1]}"/><w:szCs w:val="${sizes[i - 1]}"/>`, '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>');
    return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${fonts('Georgia')}<w:color w:val="1B1B1E"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${lang}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="312" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
${[1, 2, 3, 4, 5, 6].map(heading).join('')}
${style('paragraph', 'ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/>', '')}
${style('paragraph', 'Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="12" w:space="14" w:color="8F1D3A"/></w:pBdr><w:ind w:left="360"/>', '<w:i/><w:iCs/>')}
${style('paragraph', 'Note', 'Note', '<w:pBdr><w:left w:val="single" w:sz="24" w:space="12" w:color="8F1D3A"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F7F2F3"/><w:spacing w:after="0"/><w:ind w:left="300" w:right="120"/>', '')}
${kinds.map(k => style('paragraph', 'Note' + k, 'Note ' + k, '', '', '<w:basedOn w:val="Note"/>')).join('')}
${style('paragraph', 'SourceCode', 'Source Code', '<w:shd w:val="clear" w:color="auto" w:fill="F3F2F3"/><w:spacing w:before="0" w:after="200" w:line="276" w:lineRule="auto"/><w:ind w:left="120" w:right="120"/>', `${fonts('Consolas')}<w:noProof/><w:sz w:val="19"/><w:szCs w:val="19"/>`)}
${style('paragraph', 'Properties', 'Properties', '<w:spacing w:after="280"/>', '<w:color w:val="66646A"/><w:sz w:val="19"/><w:szCs w:val="19"/>')}
${style('paragraph', 'TableText', 'Table Text', '<w:spacing w:before="70" w:after="70" w:line="264" w:lineRule="auto"/>', '<w:sz w:val="20"/><w:szCs w:val="20"/>')}
${style('paragraph', 'FootnoteText', 'footnote text', '<w:spacing w:after="60" w:line="252" w:lineRule="auto"/>', '<w:sz w:val="18"/><w:szCs w:val="18"/>')}
${style('paragraph', 'Footer', 'footer', '<w:spacing w:after="0"/><w:jc w:val="center"/>', '<w:color w:val="66646A"/><w:sz w:val="18"/><w:szCs w:val="18"/>')}
${style('character', 'FootnoteReference', 'footnote reference', '', '<w:vertAlign w:val="superscript"/>', '')}${style('character', 'Hyperlink', 'Hyperlink', '', '<w:color w:val="8F1D3A"/><w:u w:val="single"/>', '')}${style('character', 'VerbatimChar', 'Verbatim Char', '', `${fonts('Consolas')}<w:noProof/><w:sz w:val="20"/><w:szCs w:val="20"/><w:shd w:val="clear" w:color="auto" w:fill="F3F2F3"/>`, '')}
<w:style w:type="table" w:styleId="Table"><w:name w:val="Table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="1B1B1E"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="1B1B1E"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="D9D7DB"/></w:tblBorders></w:tblPr></w:style></w:styles>`;
  }

  async function save(page, { name, lang }) {
    let inNote = false;
    const allRels = [], noteRels = [], kinds = new Set, media = [], notes = [], nums = [], letter = /-(US|CA|MX)\b/.test(navigator.language), width = letter ? 12240 : 11906, height = letter ? 15840 : 16838, margin = 1304, inner = width - 2 * margin;
    const relate = (type, target, external, rels = inNote ? noteRels : allRels) => { let i = rels.findIndex(r => r.target === target); if (i < 0) i = rels.push({ type, target, external }) - 1; return 'rId' + (i + 10) };
    const noteText = new Map([...page.querySelectorAll('.notes li')].map(li => [li.dataset.key, li]));

    const props = s => (s.code ? '<w:rStyle w:val="VerbatimChar"/>' : s.link ? '<w:rStyle w:val="Hyperlink"/>' : '') + (s.b ? '<w:b/><w:bCs/>' : '') + (s.i ? '<w:i/><w:iCs/>' : '') + (s.s ? '<w:strike/>' : '') + (s.u ? '<w:u w:val="single"/>' : '') + (s.mark ? `<w:shd w:val="clear" w:color="auto" w:fill="${MARK}"/>` : '') + (s.up ? `<w:vertAlign w:val="${s.up}"/>` : '');
    const run = (s, inside) => { const p = props(s); return `<w:r>${p && `<w:rPr>${p}</w:rPr>`}${inside}</w:r>` };
    const text = (value, s) => value.split('\n').map((line, i) => (i ? run(s, '<w:br/>') : '') + (line && run(s, `<w:t xml:space="preserve">${xml(line)}</w:t>`))).join('');

    function inline(node, s = {}) {
      if (node.nodeType === 3) return text(s.pre ? node.data : node.data.replace(/\s+/g, ' '), s);
      if (node.nodeType !== 1) return '';
      const all = more => [...node.childNodes].map(n => inline(n, { ...s, ...more })).join('');
      switch (node.nodeName.toLowerCase()) {
        case 'b': case 'strong': return all({ b: true });
        case 'i': case 'em': case 'cite': return all({ i: true });
        case 's': case 'del': return all({ s: true });
        case 'u': case 'ins': return all({ u: true });
        case 'mark': return all({ mark: true });
        case 'sub': return all({ up: 'subscript' });
        case 'code': case 'kbd': case 'samp': return all({ code: true });
        case 'br': return run(s, '<w:br/>');
        case 'button': return '';
        case 'input': return '';
        case 'img': return picture(node, s);
        case 'sup': {
          const key = /^#note-(.+)$/.exec(node.firstElementChild?.getAttribute('href') ?? '')?.[1], note = key && noteText.get(key);
          if (!note) return all({ up: 'superscript' });
          let id = notes.findIndex(n => n === note);
          if (id < 0) id = notes.push(note) - 1;
          return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${id + 1}"/></w:r>`;
        }
        case 'a': { const href = node.getAttribute('href') ?? ''; return /^(https?|mailto|tel):/i.test(href) && !s.link ? `<w:hyperlink r:id="${relate('hyperlink', href, true)}" w:history="1">${all({ link: true })}</w:hyperlink>` : all() }
        default: { const math = node.classList.contains('math') ? node.querySelector('math') : null; return math ? Formulas.omml(math) : node.classList.contains('noimg') ? text(node.textContent, { ...s, i: true }) : all() }
      }
    }
    function picture(img, s) {
      const found = media.find(m => m.img === img);
      if (!found) return img.alt ? text(img.alt, { ...s, i: true }) : '';
      const px = 9525, k = Math.min(1, inner / 15 / found.width, 860 / found.height), w = Math.round(found.width * k * px), h = Math.round(found.height * k * px), i = media.indexOf(found) + 1;
      return run({}, `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${i}" name="Image ${i}" descr="${xml(img.alt)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i}" name="${found.name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relate('image', 'media/' + found.name)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`);
    }
    for (const img of page.querySelectorAll('img[src]')) {
      const shown = await loaded(img.src);
      if (!shown) continue;
      try {
        const canvas = drawn(shown, 2400), png = await blobOf(canvas, 'image/png'), jpg = png.size > 600000 && !/^data:image\/(png|gif|webp|svg)/.test(img.src) && await blobOf(canvas, 'image/jpeg', .9), blob = jpg && jpg.size < png.size ? jpg : png;
        media.push({ img, name: `image${media.length + 1}.${blob === jpg ? 'jpeg' : 'png'}`, data: new Uint8Array(await blob.arrayBuffer()), width: shown.naturalWidth || canvas.width, height: shown.naturalHeight || canvas.height });
      } catch { /* a picture from another site cannot be copied: its description stays */ }
    }

    const BLOCK = 'p,h1,h2,h3,h4,h5,h6,ul,ol,dl,table,pre,blockquote,hr,div:not(.math),section,.math:is(div)';
    const para = (style, inside, ppr = '') => `<w:p>${style || ppr ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${ppr}</w:pPr>` : ''}${inside}</w:p>`;
    /* Blocks become paragraphs, and loose text between them does too */
    function blocks(parent, ctx = {}) {
      let out = '', loose = '';
      const flush = () => { if (loose.replace(/<[^>]+>/g, '').trim() || /<w:(drawing|sdt|footnoteReference)|<m:/.test(loose)) out += para(ctx.style, loose, ctx.ppr?.() ?? ''); loose = '' };
      for (const n of parent.childNodes) {
        if (n.nodeType !== 1 || !n.matches(BLOCK)) { loose += inline(n, ctx.text); continue }
        flush();
        out += block(n, ctx);
      }
      flush();
      return out;
    }
    function block(n, ctx) {
      const tag = n.nodeName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) return para('Heading' + tag[1], inline(n));
      if (tag === 'p') return para(ctx.style, inline(n, ctx.text), ctx.ppr?.() ?? '');
      if (tag === 'hr') return para('', '', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B9B6BC"/></w:pBdr><w:spacing w:before="200" w:after="320"/>');
      if (tag === 'pre') return para('SourceCode', text(n.textContent.replace(/\n$/, ''), {}), ctx.ppr?.() ?? '');
      if (n.matches('.math')) { const math = n.querySelector('math'); return para('', math ? `<m:oMathPara>${Formulas.omml(math)}</m:oMathPara>` : text(n.textContent, { code: true })) }
      if (tag === 'ul' || tag === 'ol') return list(n, ctx);
      if (tag === 'table') return table(n, ctx);
      if (tag === 'blockquote') return blocks(n, { ...ctx, style: 'Quote' });
      if (n.matches('.call')) { const kind = n.classList[1].replace(/\W/g, ''); kinds.add(kind); return blocks(n, { style: 'Note' + kind, text: ctx.text }) + para('', '', '<w:spacing w:after="80" w:line="120" w:lineRule="exact"/>') }
      if (n.matches('dl.props')) return para('Properties', [...n.children].map((row, i) => (i ? run({}, '<w:br/>') : '') + text(row.children[0].textContent + ': ', { b: true }) + text(row.children[1].textContent, {})).join(''));
      if (n.matches('.notes')) return '';
      return blocks(n, ctx);
    }
    function list(n, ctx) {
      const depth = Math.min(8, (ctx.depth ?? -1) + 1), ordered = n.nodeName === 'OL';
      const id = ordered ? nums.push({ depth, start: n.start || 1 }) + 1 : 1;
      return [...n.children].filter(li => li.nodeName === 'LI').map(li => {
        const box = li.querySelector(':scope>input[type=checkbox]');
        let first = true;
        const indent = 360 * (depth + 1) + 60 * depth;
        const ppr = () => { const now = first; first = false; return now && !box ? `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${id}"/></w:numPr>` : now ? `<w:ind w:left="${indent}" w:hanging="360"/>` : `<w:ind w:left="${indent}"/>` };
        let inside = blocks(li, { style: 'ListParagraph', ppr, depth });
        if (box) inside = inside.replace(/<\/w:pPr>/, m => m + `<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="${+box.checked}"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr><w:t>${box.checked ? '☒' : '☐'}</w:t></w:r></w:sdtContent></w:sdt><w:r><w:tab/></w:r>`);
        return inside || para('ListParagraph', '', ppr());
      }).join('');
    }
    function table(n, ctx) {
      const rows = [...n.rows], columns = Math.max(1, ...rows.map(r => r.cells.length));
      /* Wide columns for long texts, like the page does */
      const need = Array.from({ length: columns }, (_, c) => Math.min(40, Math.max(6, ...rows.map(r => r.cells[c]?.textContent.length ?? 0)))), total = need.reduce((a, b) => a + b), widths = need.map(x => Math.floor(inner * x / total));
      const cell = (c, i, head) => { const side = c?.classList.contains('num') ? 'right' : c?.align || c?.style.textAlign || ''; return `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/></w:tcPr>${para('TableText', c ? inline(c, head ? { b: true } : {}) : '', /^(right|center)$/.test(side) ? `<w:jc w:val="${side}"/>` : '')}</w:tc>` };
      return `<w:tbl><w:tblPr><w:tblStyle w:val="Table"/><w:tblW w:w="${widths.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((r, y) => { const head = !!r.closest('thead'); return `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${widths.map((_, i) => cell(r.cells[i], i, head)).join('')}</w:tr>` }).join('')}</w:tbl>` + para('', '', '<w:spacing w:after="80" w:line="160" w:lineRule="exact"/>');
    }

    const content = blocks(page), title = page.querySelector('h1')?.textContent.trim() || name.replace(/\.\w+$/, '');
    /* Only the notes that the text mentions, and reading them can add links but no more notes */
    inNote = true;
    const noteXml = notes.map((n, i) => `<w:footnote w:id="${i + 1}">${para('FootnoteText', `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>` + [...n.childNodes].map(c => inline(c).replace(/<w:r><w:rPr><w:rStyle w:val="FootnoteReference"\/><\/w:rPr><w:footnoteReference[^>]*><\/w:r>/g, '')).join(''))}</w:footnote>`).join('');
    const lvl = (ordered, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? ['decimal', 'lowerLetter', 'lowerRoman'][i % 3] : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${i + 1}.` : ['•', '–', '•'][i % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (i + 1) + 60 * i}" w:hanging="360"/></w:pPr><w:rPr>${ordered ? '' : fonts('Georgia')}<w:color w:val="8F1D3A"/></w:rPr></w:lvl>`;
    const abstract = (id, ordered) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, i) => lvl(ordered, i)).join('')}</w:abstractNum>`;
    const part = (tag, inside) => `${HEAD}<w:${tag} ${NS}>${inside}</w:${tag}>`, relsXml = list => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list}</Relationships>`, rel = (id, type, target, external) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : REL + type}" Target="${xml(target)}"${external ? ' TargetMode="External"' : ''}/>`;
    const own = list => list.map((r, i) => rel('rId' + (i + 10), r.type, r.target, r.external)).join('');
    const separator = (id, kind) => `<w:footnote w:type="${kind}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${kind}/></w:r></w:p></w:footnote>`;
    return Zip.zip([
      ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${TYPE}document.main+xml"/>${['styles', 'numbering', 'footnotes', 'settings'].map(p => `<Override PartName="/word/${p}.xml" ContentType="${TYPE}${p}+xml"/>`).join('')}<Override PartName="/word/footer1.xml" ContentType="${TYPE}footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
      ['_rels/.rels', relsXml(rel('rId1', 'officeDocument', 'word/document.xml') + rel('rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'))],
      ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(title)}</dc:title></cp:coreProperties>`],
      ['word/document.xml', part('document', `<w:body>${content}<w:sectPr><w:footerReference w:type="default" r:id="rId5"/><w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="1304" w:right="${margin}" w:bottom="1304" w:left="${margin}" w:header="708" w:footer="600" w:gutter="0"/></w:sectPr></w:body>`)],
      ['word/_rels/document.xml.rels', relsXml(['styles', 'numbering', 'footnotes', 'settings'].map((p, i) => rel('rId' + (i + 1), p, p + '.xml')).join('') + rel('rId5', 'footer', 'footer1.xml') + own(allRels))],
      ['word/_rels/footnotes.xml.rels', relsXml(own(noteRels))],
      ['word/styles.xml', stylesXml(lang, [...kinds])],
      ['word/settings.xml', part('settings', '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>')],
      ['word/numbering.xml', part('numbering', abstract(0, false) + abstract(1, true) + '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' + nums.map((n, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="${n.depth}"><w:startOverride w:val="${n.start}"/></w:lvlOverride></w:num>`).join(''))],
      ['word/footnotes.xml', part('footnotes', separator(-1, 'separator') + separator(0, 'continuationSeparator') + noteXml)],
      ['word/footer1.xml', part('ftr', para('Footer', '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'))],
      ...media.map(m => ['word/media/' + m.name, m.data]),
    ]);
  }

  globalThis.Docx = { open, save, NAME: /\.(docx|docm|dotx)$/i, TYPE: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
})();
