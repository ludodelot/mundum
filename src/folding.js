/* Folds the sections of the page you read. The file never changes: what is folded is only remembered while the document is open. */
(() => {
  const { t } = Strings, level = n => /^H[1-6]$/.test(n.tagName) ? +n.tagName[1] : 0;
  let page, folded, sections = []; /* [{ node, key, button }] */

  function apply() {
    let hiding = 0;
    const byNode = new Map(sections.map(s => [s.node, s]));
    for (const node of page.children) {
      const l = level(node), section = byNode.get(node);
      if (l && l <= hiding || node.matches('.notes')) hiding = 0;
      node.classList.toggle('folded', !!hiding);
      if (!section) continue;
      const closed = folded.has(section.key);
      node.classList.toggle('closed', closed);
      section.button.setAttribute('aria-expanded', !closed);
      if (closed && !hiding) hiding = l;
    }
  }

  function setUp(root, doc) {
    page = root;
    folded = doc.folded ??= new Set;
    const seen = {}, several = page.querySelectorAll(':scope > h1').length > 1;
    sections = [...page.children].filter(n => level(n) > (several ? 0 : 1)).map(node => {
      const name = node.tagName + node.textContent, key = name + (seen[name] = (seen[name] ?? 0) + 1), button = document.createElement('button');
      button.className = 'fold';
      button.setAttribute('aria-label', t('Fold or unfold {0}', node.textContent));
      button.title = t('Click to fold. Option-click to fold every section of this level');
      button.onclick = e => {
        const close = !folded.has(key), group = e.altKey ? sections.filter(s => s.node.tagName === node.tagName) : [{ key }];
        Motion.fold(e.altKey ? page.firstElementChild : node, () => {
          for (const s of group) close ? folded.add(s.key) : folded.delete(s.key);
          apply();
        });
      };
      node.prepend(button);
      return { node, key, button };
    });
    apply();
  }

  /* Opens whatever hides this node. */
  function reveal(node) {
    let top = node.nodeType === 1 ? node : node.parentElement;
    while (top && top.parentElement !== page) top = top.parentElement;
    if (!top?.classList.contains('folded')) return;
    let limit = level(top) || 7;
    for (let n = top.previousElementSibling; n && limit > 1; n = n.previousElementSibling) {
      const l = level(n);
      if (l && l < limit) { limit = l; const s = sections.find(s => s.node === n); if (s) folded.delete(s.key) }
    }
    apply();
  }
  const revealAll = () => { folded.clear(); apply() };
  globalThis.Folding = { setUp, reveal, revealAll };
})();
