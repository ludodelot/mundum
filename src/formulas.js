/* Formulas between Word (OMML) and the web: TeX when a document opens, and MathML when it is exported. */
(() => {
  const kids = n => [...n?.children ?? []], child = (n, name) => kids(n).find(c => c.localName === name), val = (n, ...path) => { for (const p of path) n = child(n, p); return n ? n.getAttributeNS(n.namespaceURI, 'val') ?? n.getAttribute('m:val') : null };

  /* ---------- Word to TeX ---------- */

  const BIG = { '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∬': '\\iint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap' }, ACCENT = { '̂': 'hat', '̃': 'tilde', '̅': 'bar', '⃗': 'vec', '̇': 'dot', '̈': 'ddot' };
  const NAMES = /^(sin|cos|tan|log|ln|lim|max|min|exp|det|arcsin|arccos|arctan|sinh|cosh|tanh)$/;
  const texText = s => s.replace(/[\\{}$&#%_^~]/g, c => c === '\\' ? '\\backslash ' : c === '^' ? '\\hat{}' : c === '~' ? '\\sim ' : '\\' + c).replace(/\u2061|\u200b/g, '').replace(/\u00a0/g, ' ');
  const group = s => s.length === 1 ? s : `{${s}}`;
  function tex(node) {
    const part = name => tex(child(node, name)), all = () => kids(node).map(tex).join('');
    switch (node?.localName) {
      case undefined: return '';
      case 'r': { const s = kids(node).filter(c => c.localName === 't').map(c => c.textContent).join(''), plain = val(node, 'rPr', 'sty') === 'p'; return NAMES.test(s.trim()) ? '\\' + s.trim() + ' ' : plain && /\p{L}{2,}/u.test(s) ? `\\text{${texText(s)}}` : texText(s) }
      case 'f': return val(node, 'fPr', 'type') === 'noBar' ? `\\binom{${part('num')}}{${part('den')}}` : `\\frac{${part('num')}}{${part('den')}}`;
      case 'sSup': return `${group(part('e'))}^{${part('sup')}}`;
      case 'sSub': return `${group(part('e'))}_{${part('sub')}}`;
      case 'sSubSup': return `${group(part('e'))}_{${part('sub')}}^{${part('sup')}}`;
      case 'sPre': return `{}_{${part('sub')}}^{${part('sup')}}${group(part('e'))}`;
      case 'rad': { const d = part('deg'); return `\\sqrt${d ? `[${d}]` : ''}{${part('e')}}` }
      case 'nary': { const c = val(node, 'naryPr', 'chr') ?? '∫', a = part('sub'), b = part('sup'); return (BIG[c] ?? c) + (a && `_{${a}}`) + (b && `^{${b}}`) + ' ' + part('e') }
      case 'd': { const side = (n, d) => { const s = val(node, 'dPr', n) ?? d; return s === '' ? '.' : { '{': '\\{', '}': '\\}', '‖': '\\|' }[s] ?? s }; return `\\left${side('begChr', '(')} ${kids(node).filter(c => c.localName === 'e').map(tex).join(val(node, 'dPr', 'sepChr') ?? '|')} \\right${side('endChr', ')')}` }
      case 'm': return `\\begin{matrix}${kids(node).filter(c => c.localName === 'mr').map(r => kids(r).map(tex).join(' & ')).join(' \\\\ ')}\\end{matrix}`;
      case 'eqArr': return `\\begin{aligned}${kids(node).filter(c => c.localName === 'e').map(tex).join(' \\\\ ')}\\end{aligned}`;
      case 'func': return part('fName') + part('e');
      case 'acc': return `\\${ACCENT[val(node, 'accPr', 'chr') ?? '̂'] ?? 'hat'}{${part('e')}}`;
      case 'bar': return `\\${val(node, 'barPr', 'pos') === 'bot' ? 'underline' : 'overline'}{${part('e')}}`;
      case 'limLow': { const e = part('e'); return /^\\(lim|max|min|det) $/.test(e) ? `${e}_{${part('lim')}}` : `\\underset{${part('lim')}}{${e}}` }
      case 'limUpp': return `\\overset{${part('lim')}}{${part('e')}}`;
      default: return /Pr$/.test(node.localName) ? '' : all();
    }
  }

  /* ---------- MathML to Word ---------- */

  const xml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const run = (s, upright) => s ? `<m:r>${upright ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${xml(s)}</m:t></m:r>` : '';
  const isBig = n => n?.localName === 'mo' && /^[∑∏∫∬∭∮⋃⋂⨁⨂]$/.test(n.textContent.trim());
  /* In Word, a sum or an integral holds what it applies to, and brackets around a matrix hold the matrix. */
  const FENCE = /^[([{|‖⟨⌊⌈]$/, STOP = /^[=<>≤≥≠≈≡→⇒,;]$/, sign = n => n?.localName === 'mo' ? n.textContent.trim() : '';
  function row(list) {
    const last = list.length - 1;
    if (last === 2 && list[1].localName === 'mtable' && FENCE.test(sign(list[0]))) return `<m:d><m:dPr><m:begChr m:val="${xml(sign(list[0]))}"/><m:endChr m:val="${xml(sign(list[2]))}"/></m:dPr><m:e>${omml(list[1])}</m:e></m:d>`;
    let out = '';
    for (let i = 0; i <= last; i++) {
      const n = list[i];
      if (!isBig(n) && !(/^m(sub|sup|subsup|under|over|underover)$/.test(n.localName) && isBig(n.children[0]))) { out += omml(n); continue }
      let end = i + 1;
      while (end <= last && !STOP.test(sign(list[end]))) end++;
      out += (isBig(n) ? big(n) : omml(n)).replace(/<m:e\/><\/m:nary>$/, `<m:e>${row(list.slice(i + 1, end))}</m:e></m:nary>`);
      i = end - 1;
    }
    return out;
  }
  function omml(node) {
    if (!node) return '';
    const c = kids(node), e = (name, i) => `<m:${name}>${omml(c[i])}</m:${name}>`;
    switch (node.localName) {
      case 'annotation': return '';
      case 'mi': return run(node.textContent, node.textContent.length > 1 || node.getAttribute('mathvariant') === 'normal');
      case 'mn': case 'mo': case 'ms': return run(node.textContent);
      case 'mtext': return run(node.textContent, true);
      case 'mspace': return node.getAttribute('linebreak') ? '' : run(' ');
      case 'mfrac': return `<m:f>${/^0(px|em|pt)?$/.test(node.getAttribute('linethickness') ?? '') ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}${e('num', 0)}${e('den', 1)}</m:f>`;
      case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${row(c)}</m:e></m:rad>`;
      case 'mroot': return `<m:rad>${e('deg', 1)}${e('e', 0)}</m:rad>`;
      case 'msup': return isBig(c[0]) ? big(c[0], '', c[1]) : `<m:sSup>${e('e', 0)}${e('sup', 1)}</m:sSup>`;
      case 'msub': return isBig(c[0]) ? big(c[0], c[1]) : `<m:sSub>${e('e', 0)}${e('sub', 1)}</m:sSub>`;
      case 'msubsup': return isBig(c[0]) ? big(c[0], c[1], c[2]) : `<m:sSubSup>${e('e', 0)}${e('sub', 1)}${e('sup', 2)}</m:sSubSup>`;
      case 'munder': return isBig(c[0]) ? big(c[0], c[1], null, true) : `<m:limLow>${e('e', 0)}${e('lim', 1)}</m:limLow>`;
      case 'munderover': return isBig(c[0]) ? big(c[0], c[1], c[2], true) : `<m:limUpp><m:e><m:limLow>${e('e', 0)}${e('lim', 1)}</m:limLow></m:e>${e('lim', 2)}</m:limUpp>`;
      case 'mover': {
        const chr = { '^': '̂', 'ˆ': '̂', '~': '̃', '˜': '̃', '¯': '̅', 'ˉ': '̅', '‾': '̅', '→': '⃗', '⃗': '⃗', '˙': '̇', '¨': '̈' }[c[1]?.textContent.trim()];
        if (chr && (node.getAttribute('accent') === 'true' || c[1].localName === 'mo')) return `<m:acc><m:accPr><m:chr m:val="${chr}"/></m:accPr>${e('e', 0)}</m:acc>`;
        return isBig(c[0]) ? big(c[0], null, c[1], true) : `<m:limUpp>${e('e', 0)}${e('lim', 1)}</m:limUpp>`;
      }
      case 'mtable': return `<m:m>${c.map(r => `<m:mr>${kids(r).map(d => `<m:e>${omml(d)}</m:e>`).join('')}</m:mr>`).join('')}</m:m>`;
      case 'semantics': return omml(c[0]);
      case 'mphantom': return '';
      default: return c.length ? row(c) : run(node.textContent);
    }
  }
  const big = (sign, sub, sup, limits) => `<m:nary><m:naryPr><m:chr m:val="${sign.textContent.trim()}"/><m:limLoc m:val="${limits ? 'undOvr' : 'subSup'}"/>${sub ? '' : '<m:subHide m:val="1"/>'}${sup ? '' : '<m:supHide m:val="1"/>'}</m:naryPr><m:sub>${omml(sub)}</m:sub><m:sup>${omml(sup)}</m:sup><m:e/></m:nary>`;

  globalThis.Formulas = { tex: n => tex(n).replace(/\s+/g, ' ').trim(), omml: math => `<m:oMath>${omml(math)}</m:oMath>` };
})();
