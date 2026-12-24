// Fuego, Tierra y Agua: la fotografía real de cada casa, viva. Es de noche y el cuarto está en penumbra;
// al acercarse se encienden sus lámparas y entra la luz de su elemento (js/room-light.js).
// Al tocarla, la foto crece hasta llenar la pantalla, la cámara avanza dentro del cuarto y se desvanece en la siguiente; ahí se recorren todas y se reserva.
// Un solo contexto WebGL dibuja las tres tarjetas (se copia a un lienzo 2D por tarjeta) y, al entrar, la pantalla completa.
import { createLight, RINGS } from './room-light.js?v=11';

const TXT = {
  en: { water: 'Step into Agua', fire: 'Step into Fuego', earth: 'Step into Tierra', leave: 'Leave', photo: 'See photo {n}', album: 'See full photos', before: 'Previous photo', after: 'Next photo' },
  es: { water: 'Entrar a Agua', fire: 'Entrar a Fuego', earth: 'Entrar a Tierra', leave: 'Salir', photo: 'Ver la foto {n}', album: 'Ver fotos completas', before: 'Foto anterior', after: 'Foto siguiente' },
};
// La foto a la que se llega después de entrar: en pantalla ancha y en vertical. Si ya no está en el álbum, la primera que llene la pantalla.
const ARRIVE = { fire: ['fuego-terrace', 'fuego-suns'], earth: ['tierra-window', 'tierra-bed2'], water: ['agua-window', 'agua-window'] };
const REST = 0.13; // la cámara siempre va un poco adelantada: así hay margen para asomarse
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };

export async function initRooms({ cards, albums, sound, lang, reduce, onLeave }) {
  const { gsap } = window, T = TXT[lang] || TXT.en;
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const canvas = el('canvas', 'world__gl'), light = createLight(canvas);
  await light.ready;

  const rooms = cards.map((card) => {
    const kind = card.dataset.element, shot = card.querySelector('.shot'), cv = el('canvas', 'lit');
    cv.setAttribute('aria-hidden', 'true');
    return { card, kind, shot, cv, ctx: cv.getContext('2d'), seen: false, look: { x: 0, y: 0, tx: 0, ty: 0 }, lit: reduce ? 1 : 0, want: 0, glow: { v: 0 }, hand: [0, 0, 1], gust: 0, turn: 0, slot: 0, rings: new Float32Array(RINGS * 3).fill(-99), phase: { water: 0, fire: 40, earth: 80 }[kind] };
  });

  // ───────── dibujo ─────────
  let now = 20, quality = 1, W = 0, H = 0;
  const cover = (ratio, x, y, w, h) => { const k = Math.max(w / ratio, h), bw = k * ratio; return [x + (w - bw) / 2, y + (h - k) / 2, bw, k]; };
  const state = (o, extra) => ({ x: o.look.x * 0.09 + (reduce ? 0 : Math.sin((now + o.phase) * 0.21) * 0.018), y: o.look.y * 0.055, lit: o.lit, push: REST + 0.12 * o.lit, time: now + o.phase, turn: o.turn, gust: o.gust, hand: o.hand, glow: o.glow.v, rings: o.rings, ...extra });
  function paintCard(o) {
    const px = Math.round(clamp(o.shot.clientWidth * Math.min(devicePixelRatio || 1, 2) * quality, 160, 900));
    if (o.cv.width !== px) { o.cv.width = px; o.cv.height = px; }
    W = H = px;
    light.draw(o.room, o.kind, px, px, cover(o.room.ratio, 0, 0, px, px), state(o));
    o.ctx.drawImage(canvas, 0, 0);
  }
  /** Lo que se mueve solo en cada cuadro: la luz que sube al acercarse, la mirada y el farol que gira. */
  function breathe(o, dt) {
    const k = 1 - Math.exp(-dt / 420), r = phone && !inside ? o.shot.getBoundingClientRect() : null;
    if (r) o.want = 1 - ease((Math.abs(r.left + r.width / 2 - innerWidth / 2) / innerWidth - 0.2) / 0.5); // en el celular se enciende la casa que está al centro
    o.lit += ((inside === o ? 1 : Math.max(o.want, 0.34)) - o.lit) * k;
    o.look.x += (o.look.tx - o.look.x) * 0.06; o.look.y += (o.look.ty - o.look.y) * 0.06;
    o.gust *= Math.exp(-dt / 900); o.turn += dt / 1000 * (0.035 + o.gust * 0.5);
  }

  // ───────── la luz en la mano ─────────
  /** Punto de la foto bajo el dedo o el cursor, en su tarjeta. */
  function under(o, e) { const r = o.shot.getBoundingClientRect(), b = cover(o.room.ratio, 0, 0, r.width, r.height); return [clamp((e.clientX - r.left - b[0]) / b[2], 0, 1), 1 - clamp((e.clientY - r.top - b[1]) / b[3], 0, 1)]; }
  function carry(o, e, firm = false) {
    const [u, v] = under(o, e), p = o.room.at(u, v, 0.55), t = performance.now(), far = o.last ? Math.hypot(u - o.last.u, v - o.last.v) : 0;
    o.hand = o.glow.v < 0.05 ? p : o.hand.map((c, i) => c + (p[i] - c) * 0.35);
    o.gust = Math.min(1.4, o.gust + far * 2.2 + (firm ? 0.5 : 0));
    if (firm || !o.last || (t - o.last.t > 220 && far > 0.05)) { o.slot = (o.slot + 1) % RINGS; o.rings.set([u, v, now + o.phase], o.slot * 3); o.last = { u, v, t }; return true; }
    return false;
  }

  // ───────── carga: solo cuando la sección se acerca ─────────
  const pause = () => new Promise((r) => setTimeout(r, 30));
  async function prepare(o) {
    const img = o.shot.querySelector('img'), src = new Image(); // aparte, porque la tarjeta carga la suya cuando se ve
    src.src = img.currentSrc || img.src; await src.decode();
    o.room = await light.room(src, (img.getAttribute('src') || '').split('/').pop().replace(/\.\w+(\?.*)?$/, ''));
  }
  function reveal(o) {
    o.ready = true; o.shot.querySelector('img').after(o.cv); paintCard(o);
    requestAnimationFrame(() => o.shot.classList.add('is-lit'));
    const tag = o.shot.querySelector('.shot__n') || o.shot.appendChild(el('span', 'shot__n'));
    tag.textContent = T[o.kind];
    o.shot.setAttribute('aria-label', `${o.card.querySelector('h3').textContent}. ${T[o.kind]}`);
    o.card.__open = () => enter(o);
    wake();
  }

  // ───────── bucle: solo dibuja lo que se ve, y baja la resolución si el equipo no alcanza ─────────
  let raf = 0, last = 0, slow = 0, turn = 0, drawn = 0;
  const live = () => rooms.filter((o) => o.ready && o.seen);
  const busy = () => !document.hidden && (inside ? !s.still : live().length > 0);
  function wake() { if (reduce) { if (!inside) live().forEach(paintCard); return; } if (!raf && busy()) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0;
    if (!busy()) return;
    const dt = Math.min(last ? t - last : 16, 60), real = last ? t - last : 16; last = t;
    now += dt / 1000; drawn++;
    slow = slow * 0.96 + Math.min(real, 45) * 0.04; // un tirón suelto no cuenta: sólo si va lento de forma sostenida
    if (slow > (inside ? 20 : 24) && drawn > 50 && quality > 0.5) { quality = Math.max(0.5, quality - 0.14); drawn = 0; slow = 17; }
    if (inside) { breathe(inside, dt); drawInside(); }
    else { const l = live(); l.forEach((o) => breathe(o, dt)); if (quality <= 0.6 && l.length > 1) paintCard(l[turn++ % l.length]); else l.forEach(paintCard); }
    raf = requestAnimationFrame(frame);
  }
  const eye = new IntersectionObserver((es) => { es.forEach((e) => { const o = rooms.find((x) => x.shot === e.target); o.seen = e.isIntersecting; }); wake(); }, { rootMargin: '40px' });
  rooms.forEach((o) => {
    eye.observe(o.shot);
    if (reduce) return;
    const hold = (v, duration) => gsap.to(o.glow, { v, duration, overwrite: true }), press = { at: 0, x: 0, y: 0, play: false, far: 0 };
    let timer = 0;
    o.card.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') o.want = 1; });
    o.card.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') o.want = 0; });
    o.shot.addEventListener('focus', () => { if (!phone && o.shot.matches(':focus-visible')) o.want = 1; });
    o.shot.addEventListener('blur', () => { if (!phone) o.want = 0; });
    o.shot.addEventListener('pointermove', (e) => {
      if (!o.ready || inside) return;
      const r = o.shot.getBoundingClientRect();
      if (e.pointerType !== 'touch' || press.play) { o.look.tx = 1 - ((e.clientX - r.left) / r.width) * 2; o.look.ty = ((e.clientY - r.top) / r.height) * 2 - 1; }
      press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y));
      if (carry(o, e) && press.play) sound.touch?.(o.kind, 0.5);
      if (!o.over) { o.over = true; hold(1, 0.6); }
    });
    const away = () => { clearTimeout(timer); o.over = false; o.last = null; o.look.tx = o.look.ty = 0; hold(0, 1.3); };
    o.shot.addEventListener('pointerdown', (e) => {
      if (!o.ready || inside) return;
      Object.assign(press, { at: performance.now(), x: e.clientX, y: e.clientY, play: false, far: 0 }); clearTimeout(timer);
      carry(o, e, true); o.over = true; hold(1.25, 0.35);
      // Un toque corto entra a la casa; con el dedo puesto un momento se pasea la luz sin entrar.
      if (e.pointerType === 'touch') timer = setTimeout(() => { press.play = true; sound.touch?.(o.kind, 0.8); }, 260);
    });
    ['pointerleave', 'pointercancel'].forEach((ev) => o.shot.addEventListener(ev, away));
    o.shot.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') away(); });
    o.shot.addEventListener('touchmove', (e) => { if (press.play && e.cancelable) e.preventDefault(); }, { passive: false });
    o.shot.addEventListener('contextmenu', (e) => { if (press.play) e.preventDefault(); });
    o.shot.addEventListener('click', (e) => { if (press.play && (press.far > 12 || performance.now() - press.at > 700)) { e.stopImmediatePropagation(); e.preventDefault(); } press.play = false; }, true);
  });
  document.addEventListener('visibilitychange', wake);

  // ───────── del cuarto a las fotos ─────────
  const dlg = el('dialog', 'world');
  dlg.setAttribute('aria-labelledby', 'world-title');
  const button = (cls, txt, label) => { const b = el('button', cls, txt); b.type = 'button'; b.setAttribute('aria-label', label); return b; };
  const view = el('div', 'world__photos'), shut = button('album__close world__close', '×', T.leave), prev = button('album__nav album__nav--prev world__nav', '‹', T.before), next = button('album__nav album__nav--next world__nav', '›', T.after);
  const info = el('div', 'world__info'), kindEl = el('p', 'world__el'), title = el('h2'), text = el('p', 'world__text'), strip = el('div', 'world__strip'), acts = el('div', 'world__acts');
  title.id = 'world-title';
  info.append(kindEl, title, text, strip, acts);
  dlg.append(canvas, view, shut, prev, next, info);
  document.body.append(dlg);

  let inside = null, tl = null, fade = null, photos = [], at = 0;
  const s = { open: 0, push: REST, soft: 0, day: 0, still: false };
  const vw = () => dlg.clientWidth || innerWidth; // sin el hueco de la barra de desplazamiento
  /** La foto pasa del recuadro de su tarjeta a la pantalla completa sin cambiar de lugar ni de tamaño de golpe. */
  function drawInside() {
    const o = inside, w = vw(), h = innerHeight, k = Math.min(Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.5) * quality, 1920 / Math.max(w, h));
    const c = o.shot.getBoundingClientRect(), m = (a, b) => a + (b - a) * s.open, x = m(c.left, 0), y = m(c.top, 0), ww = m(c.width, w), hh = m(c.height, h), b = cover(o.room.ratio, x, y, ww, hh);
    canvas.style.clipPath = s.open >= 1 ? '' : `inset(${y}px ${w - x - ww}px ${h - y - hh}px ${x}px round ${m(11, 0)}px)`;
    W = Math.round(w * k); H = Math.round(h * k);
    light.draw(o.room, o.kind, W, H, [b[0] * k, (h - b[1] - b[3]) * k, b[2] * k, b[3] * k], state(o, { push: s.push + 0.12 * o.lit, soft: s.soft, day: s.day, big: s.open }));
  }

  // ───────── las fotos ─────────
  const stillOf = (p) => p.poster || p.src.replace('/video/', '/img/').replace('.mp4', '-poster.webp');
  const load = (src) => { const im = new Image(); im.src = src; return im.decode().then(() => im, () => im); };
  /** La foto a la que se llega: otro ángulo de la misma casa que llene la pantalla. Se deja lista desde antes. */
  function first(o) {
    const wide = innerWidth > innerHeight;
    if (o.first?.wide === wide) return o.first.ready;
    const list = albums.photosOf(o.card), f = o.first = { wide, at: 0, ok: false };
    f.ready = (async () => {
      const name = ARRIVE[o.kind]?.[wide ? 0 : 1], pick = list.findIndex((p) => name && p.src.includes(name)), order = list.map((_, i) => i).sort((a, b) => (b === pick) - (a === pick) || a - b);
      for (const i of order) { const im = await load(stillOf(list[i])); if (im.naturalWidth >= 800 && (!wide || im.naturalWidth > im.naturalHeight)) { f.at = i; break; } }
      f.ok = true;
    })();
    return f.ready;
  }
  /** Pone una foto encima de la anterior y la desvanece hasta que toma su lugar. */
  async function show(i, { wait = false } = {}) {
    at = (i + photos.length) % photos.length;
    const p = photos[at], n = at, im = await load(stillOf(p));
    if (!inside || n !== at) return null;
    const layer = el('div', 'world__photo'), before = [...view.children];
    im.alt = p.alt || albums.caption(p.src) || title.textContent; im.draggable = false;
    if (im.naturalHeight > im.naturalWidth && vw() > innerHeight) { const bg = im.cloneNode(); bg.alt = ''; bg.className = 'is-back'; layer.append(bg); layer.classList.add('is-tall'); }
    layer.append(im); view.append(layer);
    [...strip.children].forEach((b, k) => { if (k === at) { b.setAttribute('aria-current', 'true'); strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' }); } else b.removeAttribute('aria-current'); });
    if (reduce) { before.forEach((b) => b.remove()); return layer; }
    gsap.set(layer, { opacity: 0 });
    if (!wait) { gsap.to(layer, { opacity: 1, duration: 0.9, ease: 'sine.inOut', onComplete: () => before.forEach((b) => b.remove()) }); drift(layer); }
    return layer;
  }
  const drift = (layer) => gsap.fromTo(layer.lastChild, { scale: 1 }, { scale: layer.classList.contains('is-tall') ? 1.02 : 1.06, duration: 12, ease: 'sine.out' });
  const step = (d) => { if (!inside || dlg.dataset.leaving || photos.length < 2) return; show(at + d); sound.knock?.(0.05); };
  function fill(o) {
    const name = o.card.querySelector('h3').textContent, about = o.card.querySelector('.card__text')?.textContent || '';
    photos = albums.photosOf(o.card);
    dlg.dataset.element = o.kind;
    kindEl.textContent = o.card.querySelector('.house__el')?.textContent || '';
    title.textContent = name; text.textContent = about;
    strip.replaceChildren(...photos.map((p, i) => {
      const b = button('', null, `${T.photo.replace('{n}', i + 1)}: ${p.alt || albums.caption(p.src) || name}`), im = el('img');
      im.src = stillOf(p); im.alt = '';
      b.append(im); b.addEventListener('click', () => { if (i !== at) step(i - at); });
      return b;
    }));
    strip.hidden = prev.hidden = next.hidden = photos.length < 2;
    const all = el('button', 'btn', T.album);
    all.type = 'button'; all.addEventListener('click', full);
    acts.replaceChildren(...(photos.length ? [all] : []), ...(o.card.__act ? [o.card.__act(() => leave())] : []));
    view.replaceChildren();
  }
  /** El álbum de siempre, con la foto sin recortar. */
  const full = () => albums.open(photos, { title: title.textContent, text: text.textContent, start: at });

  async function enter(o) {
    if (inside) return;
    inside = o; tl?.kill(); fade?.kill(); drawn = 0; slow = 16;
    fill(o); first(o);
    Object.assign(s, { open: 0, push: REST, soft: 0, day: 0, still: false });
    o.look.tx = o.look.ty = 0; o.over = false; gsap.to(o.glow, { v: 0, duration: 0.8, overwrite: true });
    dlg.classList.remove('is-in');
    dlg.style.setProperty('--shade', reduce ? 1 : 0);
    canvas.style.visibility = reduce ? 'hidden' : '';
    dlg.showModal();
    document.body.classList.add('is-locked');
    shut.focus({ preventScroll: true });
    history.pushState({ ...history.state, nkWorld: o.kind }, '');
    sound.enter(o.kind);
    sound.scene({ water: { water: 0.32 }, fire: { fire: 0.28, crickets: 0.10 }, earth: { wind: 0.2, birds: 0.16 } }[o.kind]);
    if (reduce) { s.still = true; await o.first.ready; if (inside !== o) return; await show(o.first.at); dlg.classList.add('is-in'); return; }
    drawInside();
    o.cv.style.visibility = 'hidden'; o.shot.classList.add('is-away');
    // La cámara avanza sin detenerse; el cuarto se enciende, se desenfoca un poco y de esa luz sale la foto.
    const T0 = 1.45, go = tl = gsap.timeline()
      .to(s, { open: 1, duration: 1.45, ease: 'power2.inOut' }, 0)
      .to(s, { push: 1.05, duration: 3.1, ease: 'sine.inOut' }, 0)
      .to(dlg, { '--shade': 1, duration: 1.0, ease: 'sine.inOut' }, 0.15)
      .to(s, { day: 0.72, duration: 1.6, ease: 'sine.inOut' }, 0.7)
      .to(s, { soft: 1, duration: 1.3, ease: 'sine.in' }, T0);
    wake();
    await Promise.all([Promise.race([o.first.ready, new Promise((r) => setTimeout(r, 6000))]), new Promise((r) => go.call(r, null, T0 + 0.1))]);
    if (inside !== o || dlg.dataset.leaving) return;
    const layer = await show(o.first.at, { wait: true });
    if (!layer || inside !== o || dlg.dataset.leaving) return;
    document.documentElement.classList.add('in-world');
    drift(layer);
    fade = gsap.timeline()
      .to(layer, { opacity: 1, duration: 1.4, ease: 'sine.inOut' }, 0)
      .add(() => dlg.classList.add('is-in'), 0.8)
      .add(() => { s.still = true; }); // ya cubierta por la foto, la escena descansa
    wake();
  }

  /** Salida: la misma puerta, al revés. `popped` indica que ya se retrocedió en el historial. */
  function leave(popped = false) {
    if (!inside || dlg.dataset.leaving) return;
    dlg.dataset.leaving = '1';
    if (!popped && history.state?.nkWorld) history.back();
    const o = inside; tl?.kill(); fade?.kill();
    dlg.classList.remove('is-in');
    sound.leave();
    const done = () => {
      delete dlg.dataset.leaving;
      document.documentElement.classList.remove('in-world');
      inside = null; view.replaceChildren();
      paintCard(o); o.cv.style.visibility = ''; o.shot.classList.remove('is-away');
      if (dlg.open) dlg.close();
      document.body.classList.remove('is-locked');
      o.shot.focus({ preventScroll: true });
      onLeave?.(); wake();
    };
    if (reduce) return done();
    const seen = view.children.length > 0;
    s.still = false;
    document.documentElement.classList.remove('in-world');
    tl = gsap.timeline({ onComplete: done });
    if (seen) tl.to(view.children, { opacity: 0, duration: 0.7, ease: 'sine.inOut' }, 0);
    const t0 = seen ? 0.2 : 0;
    tl.to(s, { push: REST, soft: 0, day: 0, duration: 1.3, ease: 'sine.inOut' }, t0)
      .to(s, { open: 0, duration: 1.15, ease: 'power2.inOut' }, t0 + 0.25)
      .to(dlg, { '--shade': 0, duration: 0.8, ease: 'sine.inOut' }, t0 + 0.6);
    wake();
  }
  shut.addEventListener('click', () => leave());
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  // Si el navegador cierra el diálogo por su cuenta, la página queda como estaba.
  dlg.addEventListener('close', () => { if (inside && !dlg.dataset.leaving) { dlg.showModal(); leave(); } });
  addEventListener('popstate', () => {
    if (!inside || dlg.dataset.leaving) return;
    const album = document.querySelector('#album[open]');
    if (album) { album.close(); history.pushState({ ...history.state, nkWorld: inside.kind }, ''); } else leave(true);
  });
  document.querySelector('#album').addEventListener('close', () => { if (inside) document.body.classList.add('is-locked'); });
  addEventListener('resize', () => wake());

  // Deslizar pasa de foto; tocarla la abre completa.
  let from = null;
  view.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  view.addEventListener('pointerup', (e) => {
    if (!from || !dlg.classList.contains('is-in')) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y; from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 9) full();
  });
  view.addEventListener('pointercancel', () => { from = null; });
  prev.addEventListener('click', () => step(-1)); next.addEventListener('click', () => step(1));
  dlg.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); step(d); } });

  // Sin WebGL (o si se pierde a medio camino) vuelven las fotos y su álbum de siempre.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); cancelAnimationFrame(raf); raf = 0; tl?.kill(); fade?.kill();
    rooms.forEach((o) => { o.ready = false; delete o.card.__open; o.shot.classList.remove('is-lit', 'is-away'); });
    if (inside) { inside = null; delete dlg.dataset.leaving; dlg.close(); document.body.classList.remove('is-locked'); document.documentElement.classList.remove('in-world'); }
  });

  let failed = 0;
  for (const o of rooms) { try { await prepare(o); reveal(o); } catch (err) { failed++; o.cv.remove(); console.warn('Cuarto sin luz propia; queda la foto.', err); } await pause(); }
  rooms.forEach((o) => { if (o.ready) (window.requestIdleCallback || setTimeout)(() => first(o)); });
  const GLOW = { fire: [1, 0.50, 0.22], earth: [0.86, 0.60, 0.28], water: [0.20, 0.66, 0.70] };
  /** Los cuartos a la vista también alumbran la pared de la página: posición, color y fuerza. */
  const lights = () => rooms.filter((o) => o.ready && o.seen).map((o) => { const r = o.shot.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, color: GLOW[o.kind], power: 0.30 + 0.62 * o.lit }; });
  return { lights, enter, leave, rooms, state: s, stats: () => ({ quality, slow, W, H, failed }) };
}
