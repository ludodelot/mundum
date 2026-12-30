/* Motion. The app changes at once and these functions only show the way from the old state to the new one,
   so nothing waits for an animation and nothing breaks without them. */
globalThis.Motion = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const OUT = 'cubic-bezier(.16,1,.3,1)', SPRING = CSS.supports('animation-timing-function', 'linear(0,1)') ? getComputedStyle(document.documentElement).getPropertyValue('--spring').trim() : OUT;
  let ready = false; /* nothing moves while the app starts */
  const start = () => setTimeout(() => { ready = true; document.documentElement.classList.add('ready') }, 60);
  const active = () => ready && !calm.matches;

  /* ---------- The mark of the current item glides to the next one ---------- */

  const MARKS = '[aria-pressed=true],[aria-current=true],.on', flights = new WeakMap;
  function place(box, el) {
    if (!el?.offsetWidth) return;
    let x = 0, y = 0;
    for (let n = el; n && n !== box; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }
  const blend = (a, b, p) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] + (b[k] - a[k]) * p]));
  /* Where the mark is seen now, even halfway through a glide. Call it just before the mark changes place:
     it also ends the glide, because WebKit keeps drawing a ::before that goes away while it moves. */
  function markOf(box) {
    const flight = flights.get(box), progress = flight?.from && flight.animations[0].effect.getComputedTiming().progress;
    flight?.animations.forEach(a => a.cancel());
    flights.delete(box);
    return progress != null ? blend(flight.from, flight.to, progress) : place(box, box.querySelector(MARKS));
  }
  /* shift: how far the row itself is also moving */
  function glide(box, from, shift = 0) {
    const el = box.querySelector(MARKS), to = place(box, el);
    if (!active() || !to) return;
    const dx = from && from.x - to.x, dy = from && from.y - to.y;
    if (from && Math.abs(dx) + Math.abs(dy) + Math.abs(from.w - to.w) < 1) return;
    const animations = [from
      ? el.animate([
        { transform: `translate(${dx}px,${dy - shift}px)`, width: from.w + 'px', height: from.h + 'px' },
        { transform: 'translate(0,0)', width: to.w + 'px', height: to.h + 'px' },
      ], { pseudoElement: '::before', duration: 620, easing: SPRING })
      : el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { pseudoElement: '::before', duration: 420, easing: OUT })];
    /* A drop of liquid gets longer and thinner while it travels */
    if (from) {
      const far = Math.min(1, Math.hypot(dx, dy) / 90), along = 1 + .12 * far, across = 1 - .1 * far, wide = Math.abs(dx) > Math.abs(dy);
      animations.push(el.animate([{ scale: '1' }, { scale: wide ? `${along} ${across}` : `${across} ${along}`, offset: .22 }, { scale: '1', offset: .7 }, { scale: '1' }], { pseudoElement: '::before', duration: 620, easing: 'ease-out' }));
    }
    flights.set(box, { animations, from, to });
  }

  /* ---------- Things that change place ---------- */

  const moving = new WeakMap;
  const spot = (el, middle) => { const r = el.getBoundingClientRect(); return { x: middle ? r.left + r.width / 2 : r.left, y: r.top, seen: r.width > 0 } };
  /* Runs change and slides each element from where it was. Those in `middle` are compared by their centre. */
  function shift(change, elements, middle = [], options = {}) {
    if (!active()) return change();
    const all = [...elements.map(e => [e, false]), ...middle.map(e => [e, true])], before = all.map(([e, m]) => spot(e, m));
    change();
    all.forEach(([el]) => moving.get(el)?.cancel());
    all.forEach(([el, m], i) => {
      const now = spot(el, m), dx = before[i].x - now.x;
      if (before[i].seen && now.seen && Math.abs(dx) > 1) moving.set(el, el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 560, easing: OUT, ...options }));
    });
  }

  /* The rows of a list, by key: those that stay slide, new ones appear. Returns how far each one moves. */
  function rows(list, keys, tops) {
    const nodes = [...list.children], old = nodes.map((n, i) => tops.get(keys[i])), now = nodes.map(n => n.offsetTop);
    tops.clear();
    now.forEach((y, i) => tops.set(keys[i], y));
    if (!active()) return now.map(() => 0);
    return nodes.map((n, i) => {
      if (old[i] === undefined) { n.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: OUT }); return 0 }
      const dy = old[i] - now[i];
      if (dy) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 620, easing: SPRING });
      return dy;
    });
  }

  /* ---------- The document ---------- */

  /* The highlighter goes over each ==mark== the first time it is seen after opening the document. */
  let seen;
  function sweep(page) {
    seen?.disconnect();
    const marks = page.querySelectorAll('mark');
    page.classList.toggle('fresh', !calm.matches && marks.length > 0);
    if (!page.classList.contains('fresh')) return;
    seen = new IntersectionObserver(entries => {
      let n = 0;
      for (const { target, isIntersecting } of entries) if (isIntersecting) {
        target.style.transitionDelay = 220 + 130 * n++ + 'ms';
        target.classList.add('drawn');
        seen.unobserve(target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    marks.forEach(m => seen.observe(m));
  }

  /* direction: 1 comes from below, -1 from above, 0 only appears */
  function enter(page, direction = 0) {
    if (!ready || page.classList.contains('long')) return;
    const from = calm.matches || !direction ? 'none' : `translateY(${direction * 22}px)`;
    page.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 480, easing: OUT });
  }

  /* Folding: what is below slides, and what appears fades in. */
  function fold(node, change) {
    const page = node.parentElement, view = page.parentElement;
    if (!active() || page.classList.contains('long')) return change();
    const after = [], before = new Map, bottom = view.getBoundingClientRect().bottom;
    for (let n = node.nextElementSibling; n; n = n.nextElementSibling) { after.push(n); if (n.offsetHeight) before.set(n, n.getBoundingClientRect().top) }
    change();
    let revealed = 0;
    for (const n of after) {
      if (!n.offsetHeight) continue;
      const top = n.getBoundingClientRect().top;
      if (top > bottom && !(before.get(n) < bottom)) break;
      if (!before.has(n)) { n.animate([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(6, revealed++) * 28, easing: OUT, fill: 'backwards' }); continue }
      const dy = Math.max(-view.clientHeight, Math.min(view.clientHeight, before.get(n) - top));
      if (Math.abs(dy) > 1) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 460, easing: OUT });
    }
  }

  /* A new theme goes over the window like a wide highlighter stroke. */
  let wipe;
  function theme(change) {
    if (!active() || !document.startViewTransition) return change();
    const root = document.documentElement;
    root.classList.add('wiping'); /* the picture of the window cannot hold the system's glass, so style.css draws it meanwhile */
    const transition = wipe = document.startViewTransition(change);
    transition.ready.catch(() => {});
    transition.finished.catch(() => {}).then(() => { if (wipe === transition) root.classList.remove('wiping') });
  }

  /* Light on the glass follows the pointer. */
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => {
    const glass = e.target.closest?.('.glass');
    if (!glass || calm.matches) return;
    const r = glass.getBoundingClientRect();
    glass.style.setProperty('--x', e.clientX - r.left + 'px');
    glass.style.setProperty('--y', e.clientY - r.top + 'px');
  }, { passive: true });

  return { start, active, markOf, glide, shift, rows, sweep, enter, fold, theme };
})();
