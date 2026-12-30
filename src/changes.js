/* Shows what another program changed in the open document: marks the new parts and walks through them. */
(() => {
  const { t } = Strings, $ = id => document.getElementById(id);
  const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,tr,.code,div.math,.diagram,.props>div';

  /* The text of one block, without nested lists, buttons or image placeholders, which come and go on their own. */
  const textOf = node => [...node.childNodes].map(n => n.nodeType === 3 ? n.data : n.nodeType !== 1 || n.matches('ul,ol,button,.noimg') ? '' : n.dataset.tex != null ? n.dataset.tex : n.type === 'checkbox' ? (n.checked ? '[x]' : '[ ]') : textOf(n)).join('');
  /* A diagram counts once, by its text, whether its picture is ready or not. */
  const blocks = page => [...page.querySelectorAll(BLOCKS)].filter(n => !(n.tagName === 'P' && n.closest('li')) && !n.parentElement.closest('.diagram'));
  const snapshot = page => blocks(page).map(n => n.tagName + ' ' + (n.dataset.diagram ?? textOf(n)).replace(/\s+/g, ' ').trim());

  let marks = [], at = -1;
  function show(page, before) {
    const nodes = blocks(page), { added, removedAt } = Core.diff(before, snapshot(page));
    for (const i of added) nodes[i].classList.add('new');
    for (const i of removedAt) i < nodes.length ? nodes[i].classList.add('cut') : nodes.at(-1)?.classList.add('cut-after');
    /* Blocks next to each other count as one change. */
    const starts = added.filter((i, k) => added[k - 1] !== i - 1);
    marks = [...starts, ...removedAt.map(i => Math.min(i, nodes.length - 1))].sort((a, b) => a - b).map(i => nodes[i]).filter(Boolean);
    at = -1;
    $('changes').hidden = !marks.length;
    $('changes-text').textContent = marks.length === 1 ? t('1 change') : t('{0} changes', marks.length);
  }
  function hide(page) {
    marks = [];
    $('changes').hidden = true;
    for (const n of page.querySelectorAll('.new,.cut,.cut-after')) n.classList.remove('new', 'cut', 'cut-after');
  }
  function next() {
    at = (at + 1) % marks.length;
    Folding.reveal(marks[at]);
    marks[at].scrollIntoView({ block: 'center' });
    $('changes-text').textContent = t('{0} of {1}', at + 1, marks.length);
  }

  globalThis.Changes = { snapshot, show, hide, next };
})();
