// Esferas de Fuego, Tierra y Agua: cada casa vive dentro de su elemento.
// Un solo contexto WebGL dibuja las tres tarjetas (se copia a un lienzo 2D por tarjeta) y, al entrar, la pantalla completa.
import * as THREE from 'three';
import { MATTER, QUAD_VS } from './orb-shaders.js?v=9';
import { buildWorld, loadKit, FLOOR } from './orb-world.js?v=9';
import { makeTouch, SLOTS } from './orb-touch.js?v=9';

const TXT = {
  en: { water: 'Enter the water', fire: 'Enter the fire', earth: 'Enter the earth', leave: 'Leave', photo: 'See photo {n}', album: 'See the {n} photos', play: { water: 'Touch the water', fire: 'Touch the fire', earth: 'Touch the earth' } },
  es: { water: 'Entrar al agua', fire: 'Entrar al fuego', earth: 'Entrar a la tierra', leave: 'Salir', photo: 'Ver la foto {n}', album: 'Ver las {n} fotos', play: { water: 'Toca el agua', fire: 'Toca el fuego', earth: 'Toca la tierra' } },
};
const FOV = 30, TAN = Math.tan((FOV / 2) * Math.PI / 180), FOV_IN = 40, TAN_IN = Math.tan((FOV_IN / 2) * Math.PI / 180), FILL = 0.79;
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
    const kind = card.dataset.element, soil = kit.tex('terron'), touch = makeTouch();
    const mat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: MATTER[kind], blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      uniforms: { uScene: { value: rt.texture }, uSoil: { value: soil }, uMoss: { value: kind === 'earth' ? kit.tex('musgo') : null }, uRel: { value: kind === 'earth' ? kit.raw('relieve') : null }, uGarden: { value: kit.garden }, uNoise: { value: kit.noise }, uPI: { value: cam.projectionMatrixInverse }, uCW: { value: cam.matrixWorld }, uCam: { value: cam.position }, uRad: { value: new THREE.Vector2() }, uTime: { value: 0 }, uIn: { value: 0 }, uVeil: { value: 0 }, uAspect: { value: 1 }, ...touch },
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
  function paint(o, { dist, yaw, pitch, fov = FOV, ox = 0, oy = 0, wide = false, veil = 0, target = 0 }) {
    const u = o.mat.uniforms, w = o.world;
    cam.fov = fov; cam.aspect = W / H;
    seat(cam, dist, yaw, pitch, target);
    cam.setViewOffset(W, H, ox, oy, W, H);
    cam.updateMatrixWorld();
    w.update(now + o.phase, wide);
    w.U.uFog.value.x = wide ? Math.max(0.8, dist - 0.9) : dist - 1;
    w.U.uPx.value = H / (2 * Math.tan((fov / 2) * Math.PI / 180));
    if (o.dirty) { renderer.shadowMap.needsUpdate = true; o.dirty = false; }
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(w.scene, cam);
    const t = Math.tan((fov / 2) * Math.PI / 180), a = Math.asin(Math.min(0.999, 1 / Math.max(dist, 1.001))), rad = wide ? 0.5 : Math.min(3, Math.tan(a) / t / 2);
    u.uRad.value.set(rad / (W / H), rad); u.uAspect.value = W / H;
    u.uTime.value = now + o.phase; u.uIn.value = wide ? 1 : 0; u.uVeil.value = veil;
    quad.material = o.mat;
    renderer.setRenderTarget(null); renderer.render(quadScene, flat);
    if (w.outer && !wide && veil < 0.5) { // pasto y raíces, encima de la esfera ya resuelta
      w.outer.u.uTime.value = now + o.phase; w.outer.u.uCam.value.copy(cam.position); w.outer.u.uFade.value = 1 - veil * 2; w.outer.u.uPx.value = 1 / (rad * H);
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
  const sway = (o) => (reduce ? 0 : Math.sin((now + o.phase) * 0.28) * 0.13);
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
  /** Desde dentro: el suelo, la casa o el aire, lo primero que encuentre. */
  function hitInside(e) {
    const r = canvas.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = 1 - (e.clientY - r.top) / r.height, d = along(cam, u * 2 - 1, v * 2 - 1), at = cam.position;
    let t = at.length() * 0.8;
    if (d.y < -0.02) { const g = (FLOOR - at.y) / d.y, q = at.clone().addScaledVector(d, g); if (Math.hypot(q.x, q.z) < 2.4) t = g; }
    const m = at.clone().add(new THREE.Vector3(0, 0.12, 0)), b = m.dot(d), k = b * b - m.lengthSq() + 0.3; if (k > 0 && -b - Math.sqrt(k) > 0.1) t = Math.min(t, -b - Math.sqrt(k));
    return { p: at.clone().addScaledVector(d, t), u, v };
  }
  /** Un toque: queda anotado y cada elemento responde a su manera. `firm` es un toque; si no, es el rastro del dedo. */
  function poke(o, p, firm = true, wide = false) {
    const t = now + o.phase, T = o.touch; o.slot = (o.slot + 1) % SLOTS;
    T.uTch.value[o.slot].set(p.x, p.y, p.z, t);
    if (firm) T.uLast.value.set(p.x, p.y, p.z, t);
    o.world.bloom?.(p, t, wide, firm ? 5 : 1);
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
    if (o.world.outer) parts.push(renderer.compileAsync(o.world.outer.scene, cam));
    await Promise.all(parts);
    await warm(o);
  }
  /** Estrena cada material por separado, uno por cuadro: juntos detendrían la página un segundo. */
  async function warm(o) {
    const { scene, outer, U } = o.world, seen = new Set(), all = [], next = () => new Promise((r) => setTimeout(r, 12));
    scene.traverse((m) => { if (m.isMesh || m.isPoints) all.push([m, m.visible]); });
    all.forEach(([m]) => { m.visible = false; });
    size(256, 256); cam.position.set(0, 0.5, 4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); U.uWide.value = 1;
    for (const [m] of all) {
      if (seen.has(m.material)) continue; seen.add(m.material);
      m.visible = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); m.visible = false;
      await next();
    }
    all.forEach(([m, v]) => { m.visible = v; });
    quad.material = o.mat; renderer.render(quadScene, flat); await next();
    if (outer) { renderer.render(outer.scene, cam); await next(); }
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
  }

  // ───────── bucle: solo dibuja lo que se ve, y baja la resolución si el equipo no alcanza ─────────
  let raf = 0, last = 0, slow = 0, turn = 0, drawn = 0;
  const live = () => orbs.filter((o) => o.ready && o.seen);
  const busy = () => !document.hidden && (inside ? !document.querySelector('#album[open]') : live().length > 0);
  function wake() { if (reduce) { if (inside) drawInside(); else live().forEach(paintCard); return; } if (!raf && busy()) { last = 0; raf = requestAnimationFrame(frame); } }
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

  // ───────── dentro de la esfera ─────────
  const dlg = el('dialog', 'world');
  dlg.setAttribute('aria-labelledby', 'world-title');
  const shut = el('button', 'album__close world__close', '×'), hint = el('p', 'world__hint'), info = el('div', 'world__info'), kindEl = el('p', 'world__el'), title = el('h2'), text = el('p', 'world__text'), strip = el('div', 'world__strip'), acts = el('div', 'world__acts');
  shut.type = 'button'; shut.setAttribute('aria-label', T.leave);
  title.id = 'world-title';
  info.append(kindEl, title, text, strip, acts);
  dlg.append(canvas, hint, shut, info);
  document.body.append(dlg);

  let inside = null, tl = null;
  const s = { dist: 0, ox: 0, oy: 0, veil: 0, wide: 0, near: 0, yaw: 0, pitch: 0, dragX: 0, dragY: 0, vx: 0 };
  const vw = () => dlg.clientWidth || innerWidth; // sin el hueco de la barra de desplazamiento
  function frameSize() { const k = Math.min(devicePixelRatio || 1, phone ? 1.4 : 1.5) * quality, max = 1920; let w = vw() * k, h = innerHeight * k; const f = Math.min(1, max / Math.max(w, h)); size(Math.round(w * f), Math.round(h * f)); return W / vw(); }
  /** Dónde queda la casa dentro: en el hueco que deja la información, tan cerca como quepa entera. */
  function stage() {
    const panel = info.offsetHeight, top = 56, room = Math.max(120, innerHeight - panel - top), a = vw() / innerHeight;
    return { dist: clamp(Math.max((inside.kind === 'water' ? 0.66 : 0.58) / (TAN_IN * a), 0.44 / (TAN_IN * (room / innerHeight))) + 0.3, 1.55, 5), oy: (innerHeight / 2) - (top + room / 2) };
  }
  function drawInside() {
    const o = inside, k = frameSize();
    if (Math.abs(s.vx) > 0.0002 && !s.held) { s.dragX += s.vx; s.vx *= 0.94; }
    if (s.wide) {
      const g = stage();
      paint(o, { dist: g.dist * (1 + s.near), yaw: sway(o) + s.dragX + s.near * 0.5, pitch: clamp(0.12 + s.dragY + s.near * 0.1, -0.12, 0.7), fov: FOV_IN, oy: g.oy * k, wide: true, veil: s.veil, target: -0.06 });
    } else paint(o, { dist: s.dist, yaw: s.yaw, pitch: s.pitch, ox: s.ox * k, oy: s.oy * k, veil: s.veil });
  }
  /** La esfera a pantalla completa, en el mismo lugar y tamaño que en su tarjeta. */
  function fromCard(o) {
    const r = o.shot.getBoundingClientRect(), rp = (r.width / 2) * FILL;
    return { dist: 1 / Math.sin(Math.atan((rp / (innerHeight / 2)) * TAN)), ox: vw() / 2 - (r.left + r.width / 2), oy: innerHeight / 2 - (r.top + r.height / 2) };
  }

  function fill(o) {
    const photos = albums.photosOf(o.card), name = o.card.querySelector('h3').textContent, about = o.card.querySelector('.card__text')?.textContent || '';
    dlg.dataset.element = o.kind;
    hint.textContent = T.play[o.kind]; hint.hidden = reduce || !!o.played; hint.classList.remove('is-off');
    kindEl.textContent = o.card.querySelector('.house__el')?.textContent || '';
    title.textContent = name; text.textContent = about;
    const show = (i) => albums.open(photos, { title: name, text: about, start: i });
    strip.replaceChildren(...photos.map((p, i) => {
      const b = el('button'), im = el('img');
      b.type = 'button'; b.setAttribute('aria-label', `${T.photo.replace('{n}', i + 1)}: ${p.alt || albums.caption(p.src) || name}`);
      im.src = p.poster || p.src.replace('/video/', '/img/').replace('.mp4', '-poster.webp'); im.alt = '';
      b.append(im); b.addEventListener('click', () => show(i));
      return b;
    }));
    const all = el('button', 'btn btn--cream', T.album.replace('{n}', photos.length));
    all.type = 'button'; all.addEventListener('click', () => show(0));
    acts.replaceChildren(...(photos.length ? [all] : []), ...(o.card.__act ? [o.card.__act(() => leave())] : []));
  }

  function enter(o) {
    if (inside) return;
    inside = o; tl?.kill(); drawn = 0; slow = 16;
    fill(o);
    Object.assign(s, { veil: 0, wide: 0, near: 0, dragX: 0, dragY: 0, vx: 0, held: false, yaw: baseYaw(o) + o.look.x * 0.32, pitch: 0.13 + o.look.y * 0.14 }, fromCard(o));
    o.look.tx = o.look.ty = 0; o.over = false; gsap.to(o.hover, { value: 0, duration: 0.6, overwrite: true });
    dlg.classList.remove('is-in');
    dlg.style.setProperty('--shade', 0);
    dlg.showModal();
    document.body.classList.add('is-locked');
    shut.focus({ preventScroll: true });
    history.pushState({ ...history.state, nkWorld: o.kind }, '');
    drawInside();
    o.cv.style.visibility = 'hidden';
    sound.enter(o.kind);
    sound.scene({ water: { water: 0.5 }, fire: { fire: 0.75 }, earth: { wind: 0.35, crickets: 0.12, birds: 0.12 } }[o.kind]);
    if (reduce) { Object.assign(s, { wide: 1, veil: 0 }); dlg.style.setProperty('--shade', 1); dlg.classList.add('is-in'); drawInside(); return; }
    tl = gsap.timeline()
      .to(s, { ox: 0, oy: 0, duration: 0.85, ease: 'power2.inOut' }, 0)
      .to(s, { dist: 1.03, duration: 1.15, ease: 'power3.in' }, 0)
      .to(s, { yaw: baseYaw(o), pitch: 0.05, duration: 1.1, ease: 'sine.inOut' }, 0)
      .to(dlg, { '--shade': 1, duration: 0.8, ease: 'sine.in' }, 0.2)
      .to(s, { veil: 1, duration: 0.55, ease: 'sine.in' }, 0.68)
      .add(() => { s.wide = 1; s.near = 0.75; o.dirty = true; document.documentElement.classList.add('in-world'); })
      .to(s, { veil: 2, duration: 0.95, ease: 'sine.inOut' })
      .to(s, { near: 0, duration: 1.7, ease: 'power3.out' }, '<')
      .add(() => dlg.classList.add('is-in'), '<0.55');
    wake();
  }

  /** Salida: la misma puerta, al revés. `popped` indica que ya se retrocedió en el historial. */
  function leave(popped = false) {
    if (!inside || dlg.dataset.leaving) return;
    dlg.dataset.leaving = '1';
    if (!popped && history.state?.nkWorld) history.back();
    const o = inside; tl?.kill();
    dlg.classList.remove('is-in');
    sound.leave();
    const done = () => {
      delete dlg.dataset.leaving;
      document.documentElement.classList.remove('in-world');
      o.cv.style.visibility = '';
      inside = null;
      if (dlg.open) dlg.close();
      document.body.classList.remove('is-locked');
      o.dirty = true;
      if (!reduce) paintCard(o);
      o.shot.focus({ preventScroll: true });
      onLeave?.(); wake();
    };
    if (reduce) return done();
    const home = fromCard(o);
    tl = gsap.timeline({ onComplete: done });
    if (s.wide) {
      const from = s.veil > 1 ? s.veil : 2; s.veil = from;
      tl.to(s, { near: 0.5, duration: 0.6, ease: 'power2.in' }, 0).to(s, { veil: 1, duration: 0.6, ease: 'sine.inOut' }, 0)
        .add(() => { document.documentElement.classList.remove('in-world'); Object.assign(s, { wide: 0, dist: 1.05, ox: 0, oy: 0, yaw: baseYaw(o), pitch: 0.13 }); o.dirty = true; });
    }
    tl.to(s, { veil: 0, duration: 0.5, ease: 'sine.out' })
      .to(s, { dist: home.dist, duration: 1, ease: 'power3.out' }, '<').to(s, { ox: home.ox, oy: home.oy, duration: 1, ease: 'power2.inOut' }, '<')
      .to(dlg, { '--shade': 0, duration: 0.7, ease: 'sine.out' }, '<0.1');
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
  document.querySelector('#album').addEventListener('close', () => { if (inside) { document.body.classList.add('is-locked'); wake(); } });
  addEventListener('resize', () => { if (inside && reduce) drawInside(); else wake(); });

  // Arrastrar gira la casa; un toque despierta el elemento.
  let px = 0, py = 0, tap = null;
  canvas.addEventListener('pointerdown', (e) => { if (!s.wide) return; s.held = true; tap = { x: e.clientX, y: e.clientY, t: performance.now() }; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!s.held) return; if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap = null; s.vx = (e.clientX - px) * -0.0052; s.dragX += s.vx; s.dragY = clamp(s.dragY + (e.clientY - py) * 0.003, -0.24, 0.58); px = e.clientX; py = e.clientY; if (reduce) drawInside(); });
  canvas.addEventListener('pointerup', (e) => {
    if (!tap || !inside || reduce || dlg.dataset.leaving) return;
    const o = inside, h = hitInside(e); tap = null;
    poke(o, h.p, true, true); o.touch.uTap.value.set(h.u, h.v, now + o.phase);
    sound.touch?.(o.kind, 1); o.played = true; hint.classList.add('is-off');
  });
  ['pointerup', 'pointercancel'].forEach((ev) => canvas.addEventListener(ev, () => { s.held = false; }));
  dlg.addEventListener('keydown', (e) => { if (e.target.closest('.world__strip')) return; const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); if (reduce) { s.dragX += d * 0.2; drawInside(); } else s.vx = d * 0.03; } });

  // Sin WebGL (o si se pierde a medio camino) vuelven las fotos y su álbum de siempre.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); cancelAnimationFrame(raf); raf = 0; tl?.kill();
    orbs.forEach((o) => { o.world = null; o.ready = false; delete o.card.__open; o.shot.classList.remove('has-orb'); });
    if (inside) { inside = null; dlg.close(); document.body.classList.remove('is-locked'); }
  });

  const failed = [], pause = () => new Promise((r) => setTimeout(r, 30));
  const drop = (o, err) => { failed.push(o); o.cv.remove(); console.warn('Esfera no disponible; queda la foto.', err); };
  for (const o of orbs) { await prepare(o).catch((err) => drop(o, err)); await pause(); }
  for (const o of orbs) if (!failed.includes(o)) { try { reveal(o); } catch (err) { drop(o, err); } await pause(); }
  const GLOW = { fire: [1, 0.36, 0.08], earth: [0.70, 0.56, 0.20], water: [0.06, 0.72, 0.8] };
  /** Las esferas a la vista como focos: posición en pantalla, color y fuerza (el fuego titila, el agua respira). */
  const lights = () => orbs.filter((o) => o.ready && o.seen).map((o) => {
    const r = o.shot.getBoundingClientRect(), t = reduce ? 0 : now;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, color: GLOW[o.kind], power: { fire: 1.5 + 0.16 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.1 * Math.sin(t * 23.7), earth: 0.75, water: 0.62 + 0.06 * Math.sin(t * 1.3) }[o.kind] * (1 + 0.35 * o.hover.value) };
  });
  return { lights, enter, leave, orbs, state: s, stats: () => ({ quality, slow, W, H, failed: failed.length }) };
}
