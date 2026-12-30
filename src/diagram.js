/* Runs inside the hidden frame of src/diagram.html: turns Mermaid text into an SVG and sends it back to the page. */
(() => {
  const FONT = 'system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'; /* a picture can only use the fonts of the system */
  let theme, queue = Promise.resolve(), n = 0;

  function setTheme(wanted) {
    if (wanted === theme) return;
    theme = wanted;
    mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme, fontFamily: FONT,
      htmlLabels: false, flowchart: { htmlLabels: false }, themeVariables: { fontFamily: FONT },
    });
  }

  /* The picture gets its real size, so it scales like any other image. */
  function sized(svg) {
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
    if (box.length === 4 && box[2] > 0 && box[3] > 0) {
      root.setAttribute('width', Math.ceil(box[2]));
      root.setAttribute('height', Math.ceil(box[3]));
      root.style.removeProperty('max-width');
    }
    return new XMLSerializer().serializeToString(root);
  }

  async function draw({ id, source, theme }) {
    setTheme(theme);
    const name = 'diagram-' + ++n;
    try {
      const { svg } = await mermaid.render(name, source);
      parent.postMessage({ id, svg: sized(svg) }, '*');
    } catch (e) {
      /* Mermaid explains in several lines: the first says where, the last says what it expected */
      const lines = String(e?.message ?? e).split('\n').map(l => l.trim()).filter(l => l && !/^-*\^$/.test(l));
      const error = [...new Set([lines[0], lines.at(-1)])].join(' ').replace(/:\s*$/, '');
      parent.postMessage({ id, error: error.length > 180 ? error.slice(0, 179) + '…' : error }, '*');
    } finally {
      document.getElementById(name)?.remove();
      document.getElementById('d' + name)?.remove();
    }
  }

  addEventListener('message', e => {
    if (e.source !== parent || typeof e.data?.source !== 'string') return;
    queue = queue.then(() => draw(e.data)); /* one at a time: Mermaid is not made for overlapping drawings */
  });
  parent.postMessage({ ready: true }, '*');
})();
