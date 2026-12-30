/* Pure text functions. They never touch the page, so they run in Node tests too. */
(() => {
  /* Applies fn to every line outside fenced code blocks. */
  function outsideCode(text, fn) {
    let fence = '';
    return text.split('\n').map(line => {
      const m = /^[\s>]*(`{3,}|~{3,})/.exec(line);
      if (m) {
        if (!fence) fence = m[1];
        else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = '';
        return line;
      }
      return fence ? line : fn(line);
    }).join('\n');
  }

  /* Splits the frontmatter from the body. Understands plain values and lists, not all of YAML. */
  function splitFrontmatter(text) {
    const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
    const props = [];
    const clean = s => s.trim().replace(/^(["'])(.*)\1$/, '$2');
    for (const line of m ? m[1].split(/\r?\n/) : []) {
      const pair = /^([^\s:#-][^:]*):\s*(.*)$/.exec(line);
      const item = /^\s*-\s+(.*)$/.exec(line);
      if (pair) {
        const list = /^\[(.*)\]$/.exec(pair[2]);
        props.push([pair[1], (list ? list[1].split(',') : [pair[2]]).map(clean).filter(Boolean)]);
      } else if (item && props.length) props.at(-1)[1].push(clean(item[1]));
    }
    return { props, body: m ? text.slice(m[0].length) : text };
  }

  /* Pulls footnote definitions out of the body: [^1]: text */
  function takeFootnotes(body) {
    const notes = [];
    const text = outsideCode(body, line => {
      const m = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(line);
      if (!m) return line;
      notes.push({ key: m[1], text: m[2] });
      return '';
    });
    return { text, notes };
  }

  /* Ticks or unticks task number n and leaves every other character alone. */
  function toggleTask(text, n) {
    const { body } = splitFrontmatter(text);
    let i = 0;
    return text.slice(0, text.length - body.length) + outsideCode(body, line =>
      line.replace(/^([\s>]*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s)/, (all, before, mark, after) =>
        i++ === n ? before + (mark === ' ' ? 'x' : ' ') + after : all));
  }

  /* The editor works with \n. Saving puts back the original line endings and byte order mark. */
  const decodeText = raw => ({ text: raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), crlf: /\r\n/.test(raw), bom: raw[0] === '\uFEFF' });
  const encodeText = doc => (doc.bom ? '\uFEFF' : '') + (doc.crlf ? doc.text.replace(/\n/g, '\r\n') : doc.text);

  const baseName = path => path.split('/').pop().replace(/\.(md|markdown|mdown|mdx|txt)$/i, '').toLowerCase();
  const slug = s => s.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

  /* What changed between two lists of blocks: indexes of new blocks, and places where blocks disappeared without a replacement. */
  function diff(before, after) {
    let start = 0, endA = before.length, endB = after.length;
    while (start < endA && start < endB && before[start] === after[start]) start++;
    while (endA > start && endB > start && before[endA - 1] === after[endB - 1]) endA--, endB--;
    const n = endA - start, m = endB - start, added = [], removedAt = [];
    if (n * m > 4e6) { /* a rewrite of a huge file: compare by content only */
      const old = new Set(before);
      for (let j = start; j < endB; j++) if (!old.has(after[j])) added.push(j);
      return { added, removedAt };
    }
    /* Longest common subsequence of the middle part */
    const best = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      best[i][j] = before[start + i] === after[start + j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    for (let i = 0, j = 0; i < n || j < m;) {
      let gone = 0, fresh = 0;
      while ((i < n || j < m) && !(i < n && j < m && before[start + i] === after[start + j]))
        if (j < m && (i >= n || best[i][j + 1] >= best[i + 1][j])) { added.push(start + j++); fresh++ } else { i++; gone++ }
      if (gone && !fresh) removedAt.push(start + j);
      i++; j++;
    }
    return { added, removedAt };
  }

  /* $x^2$ is a formula, but "$5 and $10" is money: no spaces inside the signs, no digit after the last one. */
  const MATH = {
    block: /^\$\$[ \t]*\n?((?:(?!\$\$)[\s\S])+?)\n?[ \t]*\$\$[ \t]*(?:\n|$)/,
    display: /^\$\$(?!\s)((?:(?!\$\$)[^\n])+?)\$\$/,
    inline: /^\$(?![\s$])((?:\\.|[^\\$\n])*?(?:\\.|[^\\$\s]))\$(?!\d)/,
  };

  /* Same result as marked.parse. In some versions of WebKit the time it takes grows with the square of the length
     (37 s for 860 KB on macOS 15), so long texts go in pieces. A piece ends at an empty line followed by a heading or
     a letter at the start of a line, unless something is still open there: code, HTML or a formula. */
  const PIECE = 8000;
  function isOpen({ type, raw }) {
    if (type === 'code') {
      const fence = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
      return !!fence && !new RegExp(`\\n {0,3}${fence}${fence[0]}*[ \\t]*\\n*$`).test(raw);
    }
    if (type === 'html') {
      const start = /^ {0,3}<(!--|\?|!\[CDATA\[|!|(script|pre|style|textarea)\b)/i.exec(raw), close = start && (start[2] ? `</${start[2]}>` : { '!--': '-->', '?': '?>', '![CDATA[': ']]>', '!': '>' }[start[1].toUpperCase()]);
      return !!start && !raw.toLowerCase().includes(close.toLowerCase());
    }
    return type === 'paragraph' && /^ {0,3}\$\$/m.test(raw);
  }
  function parseMarkdown(marked, text) {
    if (text.length <= PIECE) return marked.parse(text);
    text = text.replace(/\r\n?/g, '\n');
    const lexer = new marked.Lexer(), { tokens, inlineQueue } = lexer, end = /\n[ \t]*\n(?=#{1,6} |\p{L})/gu;
    for (let from = 0, size = PIECE; from < text.length;) {
      end.lastIndex = from + size;
      const to = from + size < text.length && end.exec(text) ? end.lastIndex : text.length, count = tokens.length, queued = inlineQueue.length, links = { ...tokens.links };
      lexer.blockTokens(text.slice(from, to), tokens);
      if (to < text.length && tokens.slice(count).some(isOpen)) { tokens.length = count; inlineQueue.length = queued; tokens.links = links; size *= 2; continue }
      from = to;
      size = PIECE;
    }
    for (let i = 0; i < inlineQueue.length; i++) lexer.inlineTokens(inlineQueue[i].src, inlineQueue[i].tokens);
    return marked.parser(tokens);
  }

  /* The notes a text links to, with the line of each link: [[Note]], [[Note#Section|label]], ![[Note]] and [label](note.md).
     Web addresses, images and links inside code are left out. */
  const PICTURE = /\.(png|jpe?g|gif|webp|svg|avif|bmp|pdf)$/i;
  function linkTargets(text) {
    const links = [], { body } = splitFrontmatter(text), decode = s => { try { return decodeURIComponent(s) } catch { return s } };
    outsideCode(body, line => {
      const plain = line.replace(/`[^`\n]*`/g, '');
      for (const m of plain.matchAll(/!?\[\[([^\]|#\n]*)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g)) links.push({ target: m[1].trim(), line });
      for (const m of plain.matchAll(/(?<!!)\[[^\]\n]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)\n]*["'])?\s*\)/g)) {
        const target = decode(m[1].split('#')[0]);
        if (target && !/^[a-z][\w+.-]*:/i.test(target)) links.push({ target, line });
      }
      return line;
    });
    return links.filter(l => l.target && !PICTURE.test(l.target));
  }

  /* The lines of a text that link to the note called name ("Plan.md", "notes/Plan.md"). */
  function linesLinkingTo(text, name) {
    const base = baseName(name), lower = text.toLowerCase();
    if (!lower.includes(base) && !lower.includes(encodeURI(base).toLowerCase())) return []; /* most notes do not even mention it */
    return [...new Set(linkTargets(text).filter(l => baseName(l.target) === base).map(l => l.line.trim()))];
  }

  /* A line of Markdown as plain words, for excerpts in the sidebar. */
  const plainLine = line => line
    .replace(/!?\[\[([^\]|\n]*?)(?:\|([^\]\n]*))?\]\]/g, (all, to, label) => label ?? to.replace('#', ' › '))
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)+/, '')
    .replace(/\*\*|__|==|~~|`/g, '').trim();

  /* Where a word or phrase appears, case and accents aside ("cafeteria" finds "Cafetería"): [[start, end]] in the original text. */
  const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function matches(text, query) {
    const wanted = fold(query.trim()), found = [];
    if (!wanted || !fold(text).includes(wanted)) return found;
    let flat = '', i = 0;
    const from = []; /* from[k]: where the character that gave flat[k] starts in text */
    for (const ch of text) {
      const f = fold(ch);
      for (let k = 0; k < f.length; k++) from.push(i);
      flat += f;
      i += ch.length;
    }
    from.push(text.length);
    /* The end is where the next folded character starts, so accents written as separate marks stay with their letter */
    for (let at = flat.indexOf(wanted); at >= 0; at = flat.indexOf(wanted, at + wanted.length)) found.push([from[at], from[at + wanted.length]]);
    return found;
  }

  /* Up to max lines of a text where the query appears, each cut to about 110 characters around the first match.
     Returns [{ line, before, match, after }], line counted from 0. */
  function findInText(text, query, max = 3) {
    const found = [], lines = text.split('\n');
    if (!matches(text, query).length) return found;
    for (let i = 0; i < lines.length && found.length < max; i++) {
      const line = lines[i], [hit] = matches(line, query);
      if (!hit) continue;
      const [start, end] = hit, from = Math.max(0, start - 40), to = Math.min(line.length, end + 70);
      found.push({ line: i, before: (from ? '…' : '') + line.slice(from, start).trimStart(), match: line.slice(start, end), after: line.slice(end, to).trimEnd() + (to < line.length ? '…' : '') });
    }
    return found;
  }

  const api = { outsideCode, splitFrontmatter, takeFootnotes, toggleTask, decodeText, encodeText, baseName, slug, diff, MATH, parseMarkdown, linkTargets, linesLinkingTo, plainLine, matches, findInText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.Core = api;
})();
