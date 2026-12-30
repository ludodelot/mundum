/* Liquid glass for Chromium: bends what is behind each .glass element near its edges, like a thick lens.
   Other browsers keep the frosted glass from style.css, and the Mac app uses the system's own glass. */
globalThis.Glass = (() => {
  const chromium = !!navigator.userAgentData?.brands.some(b => b.brand === 'Chromium');
  const calm = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes, ...children) => { const n = document.createElementNS(NS, tag); for (const k in attributes) n.setAttribute(k, attributes[k]); n.append(...children); return n };

  /* A picture whose red and green say how far to shift each pixel. 128 means "stay". */
  function lens(w, h, radius, depth) {
    const canvas = document.createElement('canvas'), draw = canvas.getContext('2d');
    canvas.width = w; canvas.height = h;
    const image = draw.createImageData(w, h), out = image.data;
    for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++, at += 4) {
      /* Distance to the rounded edge, and the direction that leads to it */
      const px = x + .5 - w / 2, py = y + .5 - h / 2, qx = Math.abs(px) - w / 2 + radius, qy = Math.abs(py) - h / 2 + radius;
      let nx = 0, ny = 0, inside;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); inside = radius - l; nx = qx / l; ny = qy / l }
      else if (qx > qy) { inside = radius - qx; nx = 1 }
      else { inside = radius - qy; ny = 1 }
      const t = Math.min(1, Math.max(0, inside / depth)), bend = 1 - Math.sqrt(1 - (1 - t) ** 2); /* the slope of a round bevel */
      out[at] = 128 - Math.sign(px) * nx * bend * 127;
      out[at + 1] = 128 - Math.sign(py) * ny * bend * 127;
      out[at + 2] = 128;
      out[at + 3] = 255;
    }
    draw.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  let store, count = 0;
  function shape(el) {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h || el.dataset.lens === w + 'x' + h) return;
    el.dataset.lens = w + 'x' + h;
    const short = Math.min(w, h), radius = Math.min(short / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0), depth = Math.min(26, short * .42), pull = Math.min(76, short * 1.1);
    const id = el.dataset.glass ??= 'glass-' + ++count, base = { result: 'map', x: 0, y: 0, width: w, height: h };
    /* Red bends a little more than blue, which leaves a thin edge of colour as real glass does. */
    const channel = (name, scale, row) => [
      make('feDisplacementMap', { in: 'soft', in2: 'map', scale, xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' }),
      make('feColorMatrix', { in: 'bent', type: 'matrix', values: row, result: name }),
    ];
    const filter = make('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' },
      make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: short > 60 ? 9 : 5, result: 'soft' }),
      make('feImage', { ...base, href: lens(w, h, radius, depth), preserveAspectRatio: 'none' }),
      ...channel('r', pull * 1.08, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'),
      ...channel('g', pull, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'),
      ...channel('b', pull * .92, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'),
      make('feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }), make('feBlend', { in: 'rg', in2: 'b', mode: 'screen' }),
      make('feColorMatrix', { type: 'saturate', values: 1.7 }));
    document.getElementById(id)?.remove();
    store.append(filter);
    el.style.backdropFilter = `url(#${id})`;
  }

  function setUp() {
    if (!chromium || calm.matches) return;
    store = make('svg', { width: 0, height: 0, 'aria-hidden': true });
    store.style.position = 'absolute';
    document.body.append(store);
    document.documentElement.classList.add('refracts');
    /* While a window is being resized only the last size counts. */
    let waiting = new Set, timer;
    const watch = new ResizeObserver(entries => {
      for (const { target } of entries) target.dataset.lens ? waiting.add(target) : shape(target);
      clearTimeout(timer);
      timer = setTimeout(() => { waiting.forEach(shape); waiting.clear() }, 120);
    });
    document.querySelectorAll('.glass').forEach(el => watch.observe(el));
  }
  return { setUp };
})();
