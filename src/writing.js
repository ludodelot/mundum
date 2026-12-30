/* What the keys and buttons of the editor do to the text. Pure functions, so they run in Node tests too.
   Each one returns { from, to, text, start, end }: put text between from and to, then select from start to end.
   null means "nothing special here", and the browser does what it always does. */
(() => {
  const ITEM = /^([ \t]*(?:>[ \t]?)*[ \t]*)([-*+]|\d{1,9}[.)])([ \t]+)(\[[ xX]\][ \t]+)?/;
  const lineAt = (text, at) => { const from = text.lastIndexOf('\n', at - 1) + 1, end = text.indexOf('\n', at), to = end < 0 ? text.length : end; return { from, to, text: text.slice(from, to) } };
  const edit = (from, to, text, start, end = start) => ({ from, to, text, start, end });

  function inCode(text, at) {
    let fence = '';
    for (const line of text.slice(0, text.lastIndexOf('\n', at - 1) + 1).split('\n')) {
      const m = /^[\s>]*(`{3,}|~{3,})/.exec(line);
      if (!m) continue;
      if (!fence) fence = m[1];
      else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = '';
    }
    return !!fence;
  }

  /* ---------- Tables ---------- */

  const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const pipes = line => [...line.matchAll(/\\.|\|/g)].filter(m => m[0] === '|').map(m => m.index);
  /* Where each cell starts and ends inside its line */
  function cellsOf(line) {
    const cuts = pipes(line), cells = [];
    let from = 0;
    for (const cut of [...cuts, line.length]) { cells.push([from, cut]); from = cut + 1 }
    if (cuts.length && !line.slice(0, cuts[0]).trim()) cells.shift();
    if (cuts.length && !line.slice(cuts.at(-1) + 1).trim()) cells.pop();
    return cells;
  }
  function tableAt(text, at) {
    const isRow = l => pipes(l.text).length > 0, here = lineAt(text, at), rows = [here];
    if (!isRow(here)) return null;
    while (rows[0].from > 0) { const up = lineAt(text, rows[0].from - 1); if (!isRow(up)) break; rows.unshift(up) }
    while (rows.at(-1).to < text.length) { const down = lineAt(text, rows.at(-1).to + 1); if (!isRow(down)) break; rows.push(down) }
    if (rows.length < 2 || !RULE.test(rows[1].text) || inCode(text, rows[0].from)) return null;
    const row = rows.indexOf(here), cells = cellsOf(here.text), column = cells.findIndex(([, to]) => at - here.from <= to);
    return { rows, row, columns: cellsOf(rows[0].text).length, column: column < 0 ? cells.length - 1 : column };
  }
  const emptyRow = n => '|' + '  |'.repeat(n);
  const isBlank = line => cellsOf(line).every(([a, b]) => !line.slice(a, b).trim());
  function selectCell(line, i) {
    const [a, b] = cellsOf(line.text)[i], inside = line.text.slice(a, b), lead = inside.trim() ? inside.length - inside.trimStart().length : Math.min(1, inside.length);
    return [line.from + a + lead, line.from + a + lead + inside.trim().length];
  }
  function addRow(text, { rows, row, columns }) {
    const after = rows[Math.max(row, 1)], line = emptyRow(columns);
    return edit(after.to, after.to, '\n' + line, after.to + 3);
  }

  const swapRows = (rows, change) => {
    const lines = rows.map((r, i) => { const cells = cellsOf(r.text).map(([a, b]) => r.text.slice(a, b).trim()); change(cells, i); return '| ' + cells.join(' | ') + ' |' });
    return lines.join('\n');
  };
  /* row, column, dropRow, dropColumn, align */
  function table(text, at, what) {
    const found = tableAt(text, at);
    if (!found) return null;
    const { rows, row, column, columns } = found, from = rows[0].from, to = rows.at(-1).to;
    if (what === 'row') return addRow(text, found);
    if (what === 'dropRow') {
      if (row < 2) return null;
      const line = rows[row], next = rows[row + 1] ?? rows[row - 1] , caret = rows[row + 1] ? line.from + (selectCell(next, 0)[0] - next.from) : next.from;
      return edit(line.from - 1, line.to, '', Math.min(caret, text.length - (line.to - line.from + 1)));
    }
    if (what === 'dropColumn' && columns < 2) return null;
    const next = { ':--': ':-:', ':-:': '--:', '--:': '---', '---': ':-:' };
    const kind = s => (s.startsWith(':') ? ':' : '-') + '-' + (s.endsWith(':') ? ':' : '-');
    const result = swapRows(rows, (cells, i) => {
      if (what === 'column') cells.splice(column + 1, 0, i === 1 ? '---' : '');
      if (what === 'dropColumn') cells.splice(column, 1);
      if (what === 'align' && i === 1) cells[column] = next[kind(cells[column])];
    });
    const line = { from: 0, text: result.split('\n')[row] }, before = result.split('\n').slice(0, row).join('\n').length + (row ? 1 : 0);
    const i = Math.min(what === 'column' ? column + 1 : column, cellsOf(line.text).length - 1), [a, b] = selectCell(line, i);
    return edit(from, to, result, from + before + a, from + before + b);
  }

  /* ---------- Keys ---------- */

  const nextMarker = marker => /\d/.test(marker) ? parseInt(marker) + 1 + marker.at(-1) : marker;

  /* Enter continues lists, quotes and tables, and a second Enter on an empty item leaves them. */
  function enter(text, start, end = start) {
    if (start !== end || inCode(text, start)) return null;
    const found = tableAt(text, start);
    if (found) {
      const line = found.rows[found.row];
      if (found.row > 1 && isBlank(line.text)) return edit(line.from, line.to, '', line.from);
      return addRow(text, found);
    }
    const line = lineAt(text, start), item = ITEM.exec(line.text), quote = !item && /^[ \t]*(?:>[ \t]?)+/.exec(line.text), head = (item ?? quote)?.[0];
    if (!head || start < line.from + head.length) return null;
    if (!line.text.slice(head.length).trim()) {
      const inner = item && /[ \t]{2,}$|\t$/.test(item[1]);
      return inner ? tab(text, start, start, true) : edit(line.from, line.to, item ? item[1].replace(/[ \t]+$/, m => item[1].includes('>') ? m : '') : '', line.from + (item?.[1].includes('>') ? item[1].length : 0));
    }
    if (!item) return edit(start, start, '\n' + head, start + 1 + head.length);
    const [, indent, marker, gap, task] = item, number = parseInt(marker);
    let added = '\n' + indent + nextMarker(marker) + gap + (task ? '[ ] ' : ''), to = start;
    const caret = start + added.length;
    /* The items that follow count one more */
    if (number >= 0) {
      let expected = number + 1, from = line.to + 1;
      while (from <= text.length) {
        const l = lineAt(text, from), m = ITEM.exec(l.text), same = m && m[1] === indent;
        if (same && parseInt(m[2]) !== expected || !same && l.text.trim() && !l.text.startsWith(indent + ' ')) break;
        if (same) { added += text.slice(to, l.from) + indent + nextMarker(m[2]); to = l.from + indent.length + m[2].length; expected++ }
        from = l.to + 1;
      }
      if (to === start && lineAt(text, line.to + 1).from === line.to + 1) {
        const m = ITEM.exec(lineAt(text, line.to + 1).text);
        if (m && m[1] === indent && parseInt(m[2]) === number) added = '\n' + indent + marker + gap + (task ? '[ ] ' : ''); /* a list where every item is "1." stays so */
      }
    }
    return edit(start, to, added, to === start ? start + added.length : caret);
  }

  /* Tab moves between the cells of a table, and nests the items of a list. */
  function tab(text, start, end = start, back = false) {
    const found = start === end || text.slice(start, end).indexOf('\n') < 0 ? tableAt(text, start) : null;
    if (found) {
      let { rows, row, column } = found;
      do {
        column += back ? -1 : 1;
        const count = cellsOf(rows[row].text).length;
        if (column < 0) { row--; column = rows[row] ? cellsOf(rows[row].text).length - 1 : 0 } else if (column >= count) { row++; column = 0 }
      } while (row === 1);
      if (row < 0) return edit(start, start, '', ...selectCell(rows[0], 0));
      if (row >= rows.length) return addRow(text, { ...found, row: rows.length - 1 });
      return edit(start, start, '', ...selectCell(rows[row], column));
    }
    const first = lineAt(text, start), last = lineAt(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
    if (!ITEM.test(first.text) || inCode(text, start)) return null;
    const width = m => m[2].length + 1, own = width(ITEM.exec(first.text));
    let shift = 0, total = 0;
    const lines = text.slice(first.from, last.to).split('\n').map((line, i) => {
      let now = line;
      if (back) now = line.replace(/^((?:>[ \t]?)*)(\t| {1,4})/, (all, quote, space) => quote + (space === '\t' ? '' : space.slice(Math.min(space.length, own))));
      else if (line.trim()) now = line.replace(/^((?:>[ \t]?)*)/, '$1' + ' '.repeat(own));
      if (first === last || first.from === last.from) now = renumber(text, first.from, now);
      if (!i) shift = now.length - line.length;
      total += now.length - line.length;
      return now;
    });
    return edit(first.from, last.to, lines.join('\n'), Math.max(first.from, start + shift), end + total);
  }
  /* An item that changes level takes the number that follows there */
  function renumber(text, from, line) {
    const m = ITEM.exec(line);
    if (!m || !/\d/.test(m[2])) return line;
    let number = 1;
    for (let at = from; at > 0;) {
      const up = lineAt(text, at - 1), k = ITEM.exec(up.text);
      if (!up.text.trim() || k && k[1].length < m[1].length) break;
      if (k && k[1] === m[1]) { number = /\d/.test(k[2]) ? parseInt(k[2]) + 1 : 1; break }
      at = up.from;
    }
    return m[1] + number + m[2].at(-1) + line.slice(m[1].length + m[2].length);
  }

  /* ---------- Buttons ---------- */

  /* Bold, italic and the like: on, or off when it is already there. With nothing selected it takes the word. */
  function wrap(text, start, end, mark) {
    if (start === end) {
      const before = /[\p{L}\p{N}'’]*$/u.exec(text.slice(Math.max(0, start - 60), start))[0], after = /^[\p{L}\p{N}'’]*/u.exec(text.slice(end, end + 60))[0];
      if (before && after) { start -= before.length; end += after.length }
      else return edit(start, end, mark + mark, start + mark.length);
    }
    const picked = text.slice(start, end), n = mark.length;
    start += picked.length - picked.trimStart().length;
    end = Math.max(start, end - (picked.length - picked.trimEnd().length));
    const inside = text.slice(start, end), run = s => mark[0] === '*' ? (/\*+$/.exec(s)?.[0].length ?? 0) : s.endsWith(mark) ? n : 0;
    const has = stars => mark === '*' ? stars % 2 === 1 : stars >= n;
    const flip = s => [...s].reverse().join('');
    if (has(run(text.slice(0, start))) && has(run(flip(text.slice(end, end + 4))))) return edit(start - n, end + n, inside, start - n, end - n);
    if (inside.length > 2 * n && has(run(flip(inside.slice(0, 4)))) && has(run(inside))) return edit(start, end, inside.slice(n, -n), start, end - 2 * n);
    return edit(start, end, mark + inside + mark, start + n, end + n);
  }

  const HEAD = /^#{1,6}[ \t]+/;
  /* Turns whole lines into a heading, a list, a quote… and back into plain text when they already are one. */
  function style(text, start, end, kind) {
    const from = lineAt(text, start).from, to = lineAt(text, end > start && text[end - 1] === '\n' ? end - 1 : end).to, lines = text.slice(from, to).split('\n');
    const some = lines.length > 1 ? lines.filter(l => l.trim()) : lines;
    if (kind === 'heading') kind = some.every(l => /^## /.test(l)) ? 'h3' : some.every(l => /^### /.test(l)) ? 'body' : 'h2';
    const level = +/^h([1-6])$/.exec(kind)?.[1];
    const is = { list: l => { const m = ITEM.exec(l); return m && !m[4] && !/\d/.test(m[2]) }, numbered: l => { const m = ITEM.exec(l); return m && /\d/.test(m[2]) }, task: l => ITEM.exec(l)?.[4], quote: l => /^\s*>/.test(l), body: () => false }[kind] ?? (l => l.startsWith('#'.repeat(level) + ' '));
    const off = some.every(is);
    let n = 0;
    const done = lines.map(line => {
      if (lines.length > 1 && !line.trim()) return line;
      if (kind === 'quote') return off ? line.replace(/^(\s*)> ?/, '$1') : '> ' + line;
      const indent = /^[ \t]*/.exec(line)[0], plain = line.slice(indent.length).replace(HEAD, '').replace(ITEM, '');
      if (off || kind === 'body') return (level || kind === 'body' ? '' : indent) + plain;
      if (level) return '#'.repeat(level) + ' ' + plain;
      return indent + (kind === 'numbered' ? ++n + '. ' : kind === 'task' ? '- [ ] ' : '- ') + plain;
    });
    const result = done.join('\n');
    if (lines.length > 1) return edit(from, to, result, from, from + result.length);
    const caret = Math.max(from, start + result.length - lines[0].length);
    return edit(from, to, result, caret, Math.max(caret, end + result.length - lines[0].length));
  }

  function link(text, start, end) {
    const picked = text.slice(start, end), isUrl = /^(https?:\/\/|mailto:)\S+$/.test(picked);
    if (isUrl) return edit(start, end, `[](${picked})`, start + 1);
    const at = start + picked.length + 3;
    return picked ? edit(start, end, `[${picked}](https://)`, at, at + 8) : edit(start, end, '[](https://)', start + 1);
  }

  /* ---------- Find and replace ---------- */

  function find(text, query) {
    const found = [], all = text.toLowerCase(), q = query.toLowerCase();
    /* A few letters change length in lower case. Then the places would not match, so case counts. */
    const [where, what] = all.length === text.length ? [all, q] : [text, query];
    if (what) for (let i = where.indexOf(what); i >= 0; i = where.indexOf(what, i + what.length)) found.push(i);
    return found;
  }
  function replaceAll(text, query, by) {
    let result = '', from = 0;
    for (const i of find(text, query)) { result += text.slice(from, i) + by; from = i + query.length }
    return result + text.slice(from);
  }

  const words = s => (s.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? []).length;

  const api = { enter, tab, wrap, style, link, table, tableAt, find, replaceAll, words, inCode };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.Writing = api;
})();
