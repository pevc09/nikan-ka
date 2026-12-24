// Esferas de Fuego, Tierra y Agua: cada casa en un globo de vidrio, con su jardín y su elemento en la decoración.
// Al tocarla, la cámara entra hacia la casa y se desvanece en su primera foto; desde ahí se recorren las demás y se reserva.
// Un solo contexto WebGL dibuja las tres tarjetas (se copia a un lienzo 2D por tarjeta) y, al entrar, la pantalla completa.
import * as THREE from 'three';
import { matter, QUAD_VS } from './orb-shaders.js?v=10';
import { buildWorld, loadKit, POOL, TURN } from './orb-world.js?v=10';
import { makeTouch, SLOTS } from './orb-touch.js?v=10';

const TXT = {
  en: { water: 'Step into Agua', fire: 'Step into Fuego', earth: 'Step into Tierra', leave: 'Leave', photo: 'See photo {n}', album: 'See full photos', before: 'Previous photo', after: 'Next photo' },
  es: { water: 'Entrar a Agua', fire: 'Entrar a Fuego', earth: 'Entrar a Tierra', leave: 'Salir', photo: 'Ver la foto {n}', album: 'Ver fotos completas', before: 'Foto anterior', after: 'Foto siguiente' },
};
const ARRIVE = { fire: 'fuego-terrace' }; // si la portada no llena la pantalla, se llega a esta foto
const FOV = 30, TAN = Math.tan((FOV / 2) * Math.PI / 180), FILL = 0.79;
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export async function initOrbs({ cards, albums, sound, lang, reduce, onLeave }) {
  const { gsap } = window, T = TXT[lang] || TXT.en;
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const canvas = el('canvas', 'world__gl');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const kit = await loadKit();
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: phone ? 2 : 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40), flat = new THREE.Camera(), quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; quadScene.add(quad);

  const orbs = cards.map((card) => {
    const kind = card.dataset.element, touch = makeTouch();
    const mat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: matter(kind, TURN, POOL), blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      uniforms: { uScene: { value: rt.texture }, uGarden: { value: kit.garden }, uNoise: { value: kit.noise }, uPI: { value: cam.projectionMatrixInverse }, uCW: { value: cam.matrixWorld }, uCam: { value: cam.position }, uRad: { value: new THREE.Vector2() }, uTime: { value: 0 }, uNear: { value: 0 }, uSoft: { value: 0 }, uAspect: { value: 1 }, ...touch },
    });
    const shot = card.querySelector('.shot'), cv = el('canvas', 'orb');
    cv.setAttribute('aria-hidden', 'true');
    shot.append(cv);
    return { card, kind, shot, cv, ctx: cv.getContext('2d'), mat, touch, slot: 0, seen: false, dirty: true, look: { x: 0, y: 0, tx: 0, ty: 0 }, hover: touch.uHover, phase: { water: 0, fire: 40, earth: 80 }[kind] };
  });

  // ───────── dibujo ─────────
  let W = 0, H = 0, now = 20, quality = 1;
  function size(w, h) { if (w === W && h === H) return; W = w; H = h; renderer.setSize(w, h, false); rt.setSize(w, h); }
  /** Sienta la cámara alrededor de la esfera. */
  function seat(c, dist, yaw, pitch, target = 0) {
    c.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist);
    c.position.y += target; c.lookAt(0, target, 0);
  }
  function paint(o, { dist, yaw, pitch, ox = 0, oy = 0, near = 0, soft = 0, target = 0 }) {
    const u = o.mat.uniforms, w = o.world;
    cam.fov = FOV; cam.aspect = W / H;
    seat(cam, dist, yaw, pitch, target);
    cam.setViewOffset(W, H, ox, oy, W, H);
    cam.updateMatrixWorld();
    w.update(now + o.phase);
    w.U.uFog.value.x = Math.max(0, dist - 1);
    w.U.uPx.value = H / (2 * TAN);
    if (o.dirty) { renderer.shadowMap.needsUpdate = true; o.dirty = false; }
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(w.scene, cam);
    const rad = Math.min(3, Math.tan(Math.asin(Math.min(0.999, 1 / Math.max(dist, 1.001)))) / TAN / 2);
    u.uRad.value.set(rad / (W / H), rad); u.uAspect.value = W / H;
    u.uTime.value = now + o.phase; u.uNear.value = near; u.uSoft.value = soft;
    quad.material = o.mat;
    renderer.setRenderTarget(null); renderer.render(quadScene, flat);
    if (near < 1) { // rocío, luciérnagas, polen y flores, encima del vidrio ya resuelto
      const v = w.outer.u; v.uTime.value = now + o.phase; v.uCam.value.copy(cam.position); v.uFade.value = 1 - near; v.uPx.value = 1 / (rad * H);
      renderer.autoClear = false; renderer.render(w.outer.scene, cam); renderer.autoClear = true;
    }
  }
  const D_CARD = 1 / Math.sin(Math.atan(FILL * TAN));
  function paintCard(o) {
    const px = Math.round(clamp(o.shot.clientWidth * Math.min(devicePixelRatio || 1, 1.75) * quality, 160, 720));
    if (!px) return;
    size(px, px);
    if (o.cv.width !== px) { o.cv.width = px; o.cv.height = px; }
    o.look.x += (o.look.tx - o.look.x) * 0.07; o.look.y += (o.look.ty - o.look.y) * 0.07;
    paint(o, { dist: D_CARD, ...pose(o) });
    o.ctx.clearRect(0, 0, px, px); o.ctx.drawImage(canvas, 0, 0);
  }
  const sway = (o) => (reduce ? 0 : Math.sin((now + o.phase) * 0.22) * 0.12);
  const baseYaw = sway;
  const pose = (o) => ({ yaw: baseYaw(o) + o.look.x * 0.32, pitch: 0.13 + o.look.y * 0.14 });

  // ───────── el dedo sobre la esfera ─────────
  const probe = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);
  const along = (c, x, y) => new THREE.Vector3(x, y, 0.5).unproject(c).sub(c.position).normalize();
  /** Punto de la esfera bajo el cursor; un poco afuera cuenta como el borde, más lejos no es nada. */
  function hitCard(o, e) {
    const r = o.cv.getBoundingClientRect(), p = pose(o); seat(probe, D_CARD, p.yaw, p.pitch); probe.updateMatrixWorld();
    const d = along(probe, ((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), c = probe.position.clone().addScaledVector(d, -probe.position.dot(d)), l = c.length();
    return l > 1.25 ? null : l >= 1 ? c.normalize() : c.addScaledVector(d, -Math.sqrt(1 - l * l));
  }
  /** Un toque: queda anotado y cada elemento responde a su manera. `firm` es un toque; si no, es el rastro del dedo. */
  function poke(o, p, firm = true) {
    const t = now + o.phase, T = o.touch; o.slot = (o.slot + 1) % SLOTS;
    T.uTch.value[o.slot].set(p.x, p.y, p.z, t);
    if (firm) T.uLast.value.set(p.x, p.y, p.z, t);
    o.world.bloom?.(p, t, firm ? 5 : 1);
    o.trail = { p: p.clone(), t: performance.now() };
  }

  // ───────── carga: solo cuando la sección se acerca ─────────
  // Primero se preparan las tres en segundo plano (mientras, se ven las fotos) y luego aparecen: dibujar una con otra a medias congela la página.
  async function prepare(o) {
    o.world = await buildWorld(o.kind, o.card.dataset.house, kit, { lite: phone, touch: o.touch });
    size(256, 256);
    // Todo se compila en segundo plano y para el mismo destino en que se dibuja: si no, la página se congela en el primer cuadro.
    renderer.setRenderTarget(rt);
    const parts = [renderer.compileAsync(o.world.scene, cam)];
    renderer.setRenderTarget(null); quad.material = o.mat;
    parts.push(renderer.compileAsync(quadScene, flat));
    parts.push(renderer.compileAsync(o.world.outer.scene, cam));
    await Promise.all(parts);
    await warm(o);
  }
  /** Estrena cada material por separado, uno por cuadro: juntos detendrían la página un segundo. */
  async function warm(o) {
    const { scene, outer } = o.world, seen = new Set(), all = [], next = () => new Promise((r) => setTimeout(r, 12));
    scene.traverse((m) => { if (m.isMesh || m.isPoints) all.push([m, m.visible]); });
    all.forEach(([m]) => { m.visible = false; });
    size(256, 256); cam.position.set(0, 0.5, 4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    for (const [m] of all) {
      if (seen.has(m.material)) continue; seen.add(m.material);
      m.visible = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); m.visible = false;
      await next();
    }
    all.forEach(([m, v]) => { m.visible = v; });
    quad.material = o.mat; renderer.render(quadScene, flat); await next();
    renderer.render(outer.scene, cam); await next();
    o.dirty = true;
  }
  function reveal(o) {
    o.ready = true;
    paintCard(o); o.dirty = true;
    o.shot.classList.add('has-orb');
    const tag = o.shot.querySelector('.shot__n') || o.shot.appendChild(el('span', 'shot__n'));
    tag.textContent = T[o.kind];
    o.shot.setAttribute('aria-label', `${o.card.querySelector('h3').textContent}. ${T[o.kind]}`);
    o.card.__open = () => enter(o);
    wake();
    first(o);
  }

  // ───────── bucle: solo dibuja lo que se ve, y baja la resolución si el equipo no alcanza ─────────
  let raf = 0, last = 0, slow = 0, turn = 0, drawn = 0;
  const live = () => orbs.filter((o) => o.ready && o.seen);
  const busy = () => !document.hidden && (inside ? !s.still : live().length > 0);
  function wake() { if (reduce) { if (!inside) live().forEach(paintCard); return; } if (!raf && busy()) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0;
    if (!busy()) return;
    const dt = last ? t - last : 16; last = t;
    now += Math.min(dt, 60) / 1000; drawn++;
    slow = slow * 0.96 + Math.min(dt, 45) * 0.04; // un tirón suelto no cuenta: sólo si va lento de forma sostenida
    if (slow > (inside ? 20 : 24) && drawn > 50 && quality > 0.5) { quality = Math.max(0.5, quality - 0.14); drawn = 0; slow = 17; }
    if (inside) drawInside();
    else { const l = live(); if (quality <= 0.6 && l.length > 1) paintCard(l[turn++ % l.length]); else l.forEach(paintCard); }
    raf = requestAnimationFrame(frame);
  }
  const eye = new IntersectionObserver((es) => { es.forEach((e) => { const o = orbs.find((x) => x.shot === e.target); o.seen = e.isIntersecting; }); wake(); }, { rootMargin: '40px' });
  orbs.forEach((o) => {
    eye.observe(o.shot);
    if (reduce) return;
    // El elemento responde al cursor: ondas, llamarada o un leve giro.
    const feel = (v, duration) => gsap.to(o.hover, { value: v, duration, overwrite: true }), press = { at: 0, x: 0, y: 0, play: false, far: 0 };
    let hold = 0;
    o.shot.addEventListener('pointermove', (e) => {
      if (!o.ready || inside) return;
      if (e.pointerType !== 'touch') { const r = o.shot.getBoundingClientRect(); o.look.tx = 1 - ((e.clientX - r.left) / r.width) * 2; o.look.ty = ((e.clientY - r.top) / r.height) * 2 - 1; }
      press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y));
      const p = hitCard(o, e);
      if (!p) return feel(0, 0.8);
      if (!o.over) { o.over = true; o.touch.uPt.value.copy(p); feel(1, 0.4); }
      o.touch.uPt.value.copy(p);
      if (!o.trail || (o.trail.p.distanceTo(p) > (o.kind === 'earth' ? 0.2 : 0.26) && performance.now() - o.trail.t > 90)) { poke(o, p, false); if (press.play) sound.touch?.(o.kind, 0.5); }
    });
    const away = () => { clearTimeout(hold); o.over = false; o.look.tx = o.look.ty = 0; feel(0, 1.2); };
    o.shot.addEventListener('pointerdown', (e) => {
      if (!o.ready || inside) return;
      Object.assign(press, { at: performance.now(), x: e.clientX, y: e.clientY, play: false, far: 0 }); clearTimeout(hold);
      const p = hitCard(o, e); if (!p) return;
      o.touch.uPt.value.copy(p); o.over = true; feel(1, 0.25); poke(o, p);
      // Un toque corto entra a la casa; con el dedo puesto un momento se juega sin entrar.
      if (e.pointerType === 'touch') hold = setTimeout(() => { press.play = true; sound.touch?.(o.kind, 0.8); }, 260);
    });
    ['pointerleave', 'pointercancel'].forEach((ev) => o.shot.addEventListener(ev, away));
    o.shot.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') away(); });
    o.shot.addEventListener('touchmove', (e) => { if (press.play && e.cancelable) e.preventDefault(); }, { passive: false });
    o.shot.addEventListener('contextmenu', (e) => { if (press.play) e.preventDefault(); });
    o.shot.addEventListener('click', (e) => { if (press.play && (press.far > 12 || performance.now() - press.at > 700)) { e.stopImmediatePropagation(); e.preventDefault(); } press.play = false; }, true);
  });
  document.addEventListener('visibilitychange', wake);

  // ───────── de la esfera a las fotos ─────────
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
  const s = { zoom: 0, ox: 0, oy: 0, near: 0, soft: 0, yaw: 0, pitch: 0, target: 0, still: false };
  const vw = () => dlg.clientWidth || innerWidth; // sin el hueco de la barra de desplazamiento
  function frameSize() { const k = Math.min(devicePixelRatio || 1, phone ? 1.4 : 1.5) * quality, max = 1920; let w = vw() * k, h = innerHeight * k; const f = Math.min(1, max / Math.max(w, h)); size(Math.round(w * f), Math.round(h * f)); return W / vw(); }
  function drawInside() { const k = frameSize(); paint(inside, { dist: Math.exp(s.zoom), yaw: s.yaw, pitch: s.pitch, ox: s.ox * k, oy: s.oy * k, near: s.near, soft: s.soft, target: s.target }); }

  // ───────── las fotos ─────────
  const stillOf = (p) => p.poster || p.src.replace('/video/', '/img/').replace('.mp4', '-poster.webp');
  const load = (src) => { const im = new Image(); im.src = src; return im.decode().then(() => im, () => im); };
  /** La foto a la que se llega: la portada o, si no llena la pantalla, la primera que sí. Se deja lista desde antes. */
  function first(o) {
    const wide = innerWidth > innerHeight;
    if (o.first?.wide === wide) return o.first.ready;
    const list = albums.photosOf(o.card), f = o.first = { wide, at: 0, ok: false };
    f.ready = (async () => {
      const pick = list.findIndex((p) => ARRIVE[o.kind] && p.src.includes(ARRIVE[o.kind])), order = list.map((_, i) => i).sort((a, b) => (b === 0) - (a === 0) || (b === pick) - (a === pick) || a - b);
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
  /** La esfera a pantalla completa, en el mismo lugar y tamaño que en su tarjeta. */
  function fromCard(o) {
    const r = o.shot.getBoundingClientRect(), rp = (r.width / 2) * FILL;
    return { dist: 1 / Math.sin(Math.atan((rp / (innerHeight / 2)) * TAN)), ox: vw() / 2 - (r.left + r.width / 2), oy: innerHeight / 2 - (r.top + r.height / 2) };
  }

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
    const home = fromCard(o);
    Object.assign(s, { zoom: Math.log(home.dist), ox: home.ox, oy: home.oy, near: 0, soft: 0, target: 0, still: false, ...pose(o) });
    o.look.tx = o.look.ty = 0; o.over = false; gsap.to(o.hover, { value: 0, duration: 0.6, overwrite: true });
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
    o.cv.style.visibility = 'hidden';
    // La cámara se acerca sin detenerse; a medio camino el mundo se desenfoca y de esa luz sale la foto.
    const T0 = 1.35;
    let layer = null;
    const go = tl = gsap.timeline()
      .to(s, { ox: 0, oy: 0, duration: 1.3, ease: 'sine.inOut' }, 0)
      .to(s, { zoom: Math.log(1.12), duration: 2.7, ease: 'sine.inOut' }, 0)
      .to(s, { yaw: { fire: -0.10, earth: 0.16, water: 0.12 }[o.kind], pitch: 0.02, target: -0.14, duration: 2.4, ease: 'sine.inOut' }, 0)
      .to(dlg, { '--shade': 1, duration: 1.1, ease: 'sine.inOut' }, 0.25)
      .to(s, { near: 1, duration: 0.9, ease: 'sine.inOut' }, 0.75)
      .to(s, { soft: 1, duration: 1.3, ease: 'sine.inOut' }, T0);
    wake();
    await Promise.all([Promise.race([o.first.ready, new Promise((r) => setTimeout(r, 6000))]), new Promise((r) => go.call(r, null, T0 + 0.25))]);
    if (inside !== o || dlg.dataset.leaving) return;
    layer = await show(o.first.at, { wait: true });
    if (!layer || inside !== o || dlg.dataset.leaving) return;
    document.documentElement.classList.add('in-world');
    drift(layer);
    fade = gsap.timeline()
      .to(layer, { opacity: 1, duration: 1.35, ease: 'sine.inOut' }, 0)
      .add(() => dlg.classList.add('is-in'), 0.75)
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
      o.cv.style.visibility = '';
      inside = null; view.replaceChildren();
      if (dlg.open) dlg.close();
      document.body.classList.remove('is-locked');
      o.dirty = true;
      if (!reduce) paintCard(o);
      o.shot.focus({ preventScroll: true });
      onLeave?.(); wake();
    };
    if (reduce) return done();
    const home = fromCard(o), back = pose(o), seen = view.children.length > 0;
    s.still = false; o.dirty = true;
    document.documentElement.classList.remove('in-world');
    tl = gsap.timeline({ onComplete: done });
    if (seen) tl.to(view.children, { opacity: 0, duration: 0.8, ease: 'sine.inOut' }, 0);
    const t0 = seen ? 0.25 : 0;
    tl.to(s, { zoom: Math.log(home.dist), duration: 1.6, ease: 'sine.inOut' }, t0)
      .to(s, { ox: home.ox, oy: home.oy, yaw: back.yaw, pitch: back.pitch, target: 0, duration: 1.6, ease: 'sine.inOut' }, t0)
      .to(s, { soft: 0, near: 0, duration: 1.0, ease: 'sine.inOut' }, t0)
      .to(dlg, { '--shade': 0, duration: 0.8, ease: 'sine.inOut' }, t0 + 0.75);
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
    orbs.forEach((o) => { o.world = null; o.ready = false; delete o.card.__open; o.shot.classList.remove('has-orb'); });
    if (inside) { inside = null; dlg.close(); document.body.classList.remove('is-locked'); }
  });

  const failed = [], pause = () => new Promise((r) => setTimeout(r, 30));
  const drop = (o, err) => { failed.push(o); o.cv.remove(); console.warn('Esfera no disponible; queda la foto.', err); };
  for (const o of orbs) { await prepare(o).catch((err) => drop(o, err)); await pause(); }
  for (const o of orbs) if (!failed.includes(o)) { try { reveal(o); } catch (err) { drop(o, err); } await pause(); }
  const GLOW = { fire: [1, 0.50, 0.22], earth: [0.80, 0.62, 0.28], water: [0.16, 0.70, 0.74] };
  /** Las esferas a la vista como luces suaves sobre la pared: posición en pantalla, color y fuerza, que respira. */
  const lights = () => orbs.filter((o) => o.ready && o.seen).map((o) => {
    const r = o.shot.getBoundingClientRect(), t = reduce ? 0 : now;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, color: GLOW[o.kind], power: { fire: 0.92, earth: 0.72, water: 0.62 }[o.kind] * (1 + 0.05 * Math.sin(t * 1.1 + o.phase) + 0.3 * o.hover.value) };
  });
  return { lights, enter, leave, orbs, state: s, stats: () => ({ quality, slow, W, H, failed: failed.length }) };
}
