// Visor de 360 grados: una esfera con la foto por dentro. Se arrastra, se acerca con la rueda o dos dedos,
// se mueve con las flechas del teclado y se pasa de una vista a otra por las puertas marcadas en la foto.
// Sin WebGL, la foto completa se recorre de lado con el dedo.
// También hace solo el recorrido completo: la cámara mira despacio y pasa de un lugar al siguiente con una disolvencia.
import { el, t, lang } from './lang.js?v=16';
import { TOURS } from './tours.js?v=16';

const L = lang === 'es' ? 1 : 0;
/** Paradas de cada recorrido: [lugar, vista]. «all» va por la mejor vista de cada área y una habitación por edificio. */
const ROUTES = {
  all: [['terrace', 1], ['xochipilli', 3], ['pool', 1], ['lounge', 3], ['kitchen', 3], ['tlaloc', 2], ['studio', 4], ['omecatl', 3], ['temazcal', 1], ['fire', 0]],
  fuego: [['terrace', 1], ['xochipilli', 3], ['xochipilli', 1], ['xochipilli', 4], ['itztli', 2], ['itztli', 4], ['studio', 1]],
  agua: [['tlaloc', 2], ['tlaloc', 4], ['tlaloc', 1], ['cipactli', 1], ['cipactli', 0], ['petecatl', 3], ['petecatl', 4], ['chimalma', 1], ['chimalma', 4]],
  tierra: [['omecatl', 0], ['omecatl', 3], ['omecatl', 1], ['mayahuel', 3], ['mayahuel', 0], ['mayahuel', 1]],
};
const STOP = 9; // segundos en cada parada
/** Cómo suena cada lugar mientras se mira. */
const AMB = { pool: { water: 0.5, birds: 0.35 }, fire: { fire: 0.4, crickets: 0.3, water: 0.2 }, kitchen: { sizzle: 0.25, birds: 0.15 }, lounge: { crickets: 0.25, wind: 0.15 }, temazcal: { wind: 0.3, crickets: 0.25, fire: 0.15 }, studio: { wind: 0.35, birds: 0.35 }, terrace: { birds: 0.4, wind: 0.25 }, tlaloc: { water: 0.35, birds: 0.2 }, cipactli: { water: 0.3, birds: 0.2 }, petecatl: { wind: 0.3, birds: 0.25 }, chimalma: { water: 0.25, birds: 0.25 } };
const src = (place, i, small) => `assets/pano/${place}-${i + 1}${small ? '-s' : ''}.webp`;
const rad = (d) => (d * Math.PI) / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const load = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).then(() => ok(im), () => ok(im)); im.onerror = no; im.src = url; });

export function createTour({ sound, reduce, onLeave }) {
  const dlg = document.querySelector('#tour');
  const canvas = el('canvas', { class: 'tour__gl' }), flat = el('div', { class: 'tour__flat', hidden: true }), doors = el('div', { class: 'tour__doors' });
  const veil = el('div', { class: 'tour__veil' }), title = el('h2', { id: 'tour-title' }), sub = el('p', { class: 'tour__sub', 'aria-live': 'polite' }), strip = el('div', { class: 'tour__strip' });
  // Recorrido automático: anterior, pausa, siguiente y una raya por parada.
  const marks = el('div', { class: 'tour__marks', 'aria-hidden': 'true' });
  const prevB = el('button', { type: 'button', class: 'tour__step', 'aria-label': t('Previous place', 'Lugar anterior'), text: '‹', onclick: () => stop(auto.i - 1) });
  const nextB = el('button', { type: 'button', class: 'tour__step', 'aria-label': t('Next place', 'Lugar siguiente'), text: '›', onclick: () => stop(auto.i + 1) });
  const playB = el('button', { type: 'button', class: 'btn btn--cream tour__play', onclick: () => (auto.on ? pause() : resume()) });
  const ride = el('div', { class: 'tour__ride', hidden: true }, marks, el('div', { class: 'tour__keys' }, prevB, playB, nextB));
  const leaveTo = () => dlg.close(); // el enlace lleva a #reserve; main.js se encarga del deslizamiento
  const book = el('a', { class: 'btn btn--solid tour__book', href: '#reserve', onclick: leaveTo, text: t('Reserve', 'Reservar') });
  const end = el('div', { class: 'tour__end', hidden: true }, el('h2', { text: t('When are you coming?', '¿Cuándo vienes?') }), el('a', { class: 'btn btn--solid', href: '#reserve', onclick: leaveTo, text: t('Book your stay', 'Reserva tu estancia') }), el('button', { type: 'button', class: 'link', onclick: () => { end.hidden = true; stop(0); }, text: t('See the tour again', 'Ver el recorrido otra vez') }));
  const hint = el('p', { class: 'tour__hint', text: t('Drag to look around', 'Arrastra para mirar alrededor') });
  const stage = el('div', { class: 'tour__stage', tabIndex: 0, 'aria-label': t('360-degree view. Use the arrow keys to look around.', 'Vista de 360 grados. Usa las flechas para mirar alrededor.') }, canvas, flat, doors, veil);
  dlg.replaceChildren(stage, el('button', { type: 'button', class: 'album__close', 'aria-label': t('Close', 'Cerrar'), text: '×', onclick: () => dlg.close() }), book, hint, el('div', { class: 'tour__info' }, title, sub, strip, ride), end);

  let place = '', at = 0, turn = 0, tilt = 0, fov = 72, vTurn = 0, vTilt = 0, idle = true, raf = 0, last = 0, gl = null, job = 0, opener = null, fade = 1;
  let auto = null; // { route, i, t, on, from }

  async function boot() {
    if (gl) return gl;
    try {
      const THREE = await import('three');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 1, 0.1, 20);
      const geo = new THREE.SphereGeometry(10, 72, 40); geo.scale(-1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true }), ball = new THREE.Mesh(geo, mat);
      // La vista anterior queda detrás, un poco más grande, mientras la nueva aparece encima.
      const oldMat = new THREE.MeshBasicMaterial({ color: 0x000000 }), old = new THREE.Mesh(geo, oldMat);
      old.scale.setScalar(1.05); old.visible = false; ball.renderOrder = 1;
      scene.add(old, ball);
      const max = renderer.capabilities.maxTextureSize;
      gl = { THREE, renderer, scene, camera, mat, old, oldMat, max, v: new THREE.Vector3() };
    } catch (err) { console.warn('Sin WebGL: la vista de 360 se muestra plana.', err); gl = { flat: true }; canvas.hidden = true; flat.hidden = false; }
    return gl;
  }
  /** Punto de la esfera para un giro y una altura (en grados). */
  const aim = (y, p) => { const a = rad(y + 180), b = rad(p); return gl.v.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)); };
  const size = () => {
    if (!gl || gl.flat || !dlg.open) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    gl.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    gl.renderer.setSize(w, h, false); gl.camera.aspect = w / h;
  };
  /** Deja la vista actual detrás, girada para que se siga viendo lo mismo cuando la cámara mire hacia `to`. */
  function hold(to) {
    if (gl.flat || !gl.mat.map) return;
    gl.oldMat.map?.dispose(); gl.oldMat.map = gl.mat.map; gl.oldMat.color.set(0xffffff); gl.oldMat.needsUpdate = true;
    gl.mat.map = null; gl.old.rotation.y = rad(turn - to); gl.old.visible = true; fade = reduce ? 1 : 0;
  }
  function paint(im) {
    if (gl.flat) { const x = flat.scrollLeft; flat.replaceChildren(el('img', { src: im.src, alt: '' })); flat.scrollLeft = x; return; }
    let pic = im;
    if (im.naturalWidth > gl.max) { pic = document.createElement('canvas'); pic.width = gl.max; pic.height = gl.max / 2; pic.getContext('2d').drawImage(im, 0, 0, pic.width, pic.height); }
    const tex = new gl.THREE.Texture(pic);
    tex.colorSpace = gl.THREE.SRGBColorSpace; tex.minFilter = gl.THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    gl.mat.map?.dispose(); gl.mat.map = tex; gl.mat.color.set(0xffffff); gl.mat.needsUpdate = true;
  }

  /** Entra en una vista. `from` es la vista de la que se viene: se sigue mirando hacia delante. */
  async function enter(i, from = null) {
    if (auto?.on) pause();
    const scene = TOURS[place].scenes[i], mine = ++job, back = from != null && scene.h.find((h) => h[0] === from);
    at = i;
    const seen = gl && (gl.flat || gl.mat.map);
    if (!seen) stage.classList.add('is-loading');
    sub.textContent = scene.t[L];
    [...strip.children].forEach((b, k) => { if (k === i) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
    const small = await load(src(place, i, true)).catch(() => null);
    if (mine !== job || !dlg.open) return;
    const to = scene.y ?? (back ? wrap(back[1] + 180) : 0);
    hold(to);
    if (small) paint(small);
    turn = scene.y ?? (back ? wrap(back[1] + 180) : 0); tilt = -4; vTurn = vTilt = 0; fov = innerWidth < innerHeight ? 82 : 72;
    putDoors(i); doors.hidden = false;
    stage.classList.remove('is-loading');
    stage.classList.add('is-soft');
    try { const big = await load(src(place, i)); if (mine === job && dlg.open) paint(big); } catch { sub.textContent = t('This view could not be loaded. Check your connection.', 'No se pudo cargar esta vista. Revisa tu conexión.'); }
    if (mine === job) stage.classList.remove('is-soft');
  }

  // ───── recorrido automático ─────
  const names = () => { const [p, i] = auto.route[auto.i]; place = p; at = i; title.textContent = TOURS[p].t[L]; sub.textContent = TOURS[p].scenes[i].t[L]; };
  const paintKeys = () => {
    playB.textContent = auto.on ? t('Pause', 'Pausa') : t('Continue the tour', 'Continuar el recorrido');
    playB.hidden = reduce;
    ride.classList.toggle('is-on', auto.on);
    strip.hidden = auto.on || !auto.free || TOURS[place].scenes.length < 2;
    doors.hidden = auto.on;
  };
  function fillStrip(name) { strip.replaceChildren(...TOURS[name].scenes.map((s, i) => el('button', { type: 'button', 'aria-label': s.t[L], title: s.t[L], onclick: () => { sound.knock(0.08); enter(i); } }, el('img', { src: src(name, i, true), alt: '', loading: 'lazy' })))); }
  /** Se detiene donde está: a partir de ahí se mira con la mano. */
  function pause() {
    if (!auto?.on) return;
    auto.on = false; auto.free = true; idle = false; vTurn = vTilt = 0;
    fillStrip(place); [...strip.children][at]?.setAttribute('aria-current', 'true');
    putDoors(at); paintKeys();
  }
  function resume() {
    const [p, i] = auto.route[auto.i];
    if (place !== p || at !== i) return stop(auto.i); // se fue por una puerta: vuelve a la parada
    auto.on = !reduce; auto.free = false; auto.y0 = turn; auto.t = Math.min(auto.t, STOP - 4); auto.a = auto.t; tilt0 = tilt; paintKeys();
  }
  let tilt0 = -4;
  /** Va a una parada. La siguiente ya se está descargando. */
  async function stop(i) {
    if (i >= auto.route.length) return finish();
    auto.i = Math.max(0, i); auto.on = false; auto.free = false; end.hidden = true;
    const mine = ++job, [p, k] = auto.route[auto.i], scene = TOURS[p].scenes[k];
    prevB.disabled = auto.i === 0;
    const pics = Promise.all([load(src(p, k, true)).catch(() => null), load(src(p, k)).catch(() => null)]);
    if (!gl || !(gl.flat || gl.mat.map)) stage.classList.add('is-loading');
    const [small, big] = await pics;
    if (mine !== job || !dlg.open) return;
    if (!small && !big) { sub.textContent = t('This view could not be loaded. Check your connection.', 'No se pudo cargar esta vista. Revisa tu conexión.'); return; }
    const to = (scene.y ?? 0) - (reduce ? 0 : 26);
    hold(to); paint(big || small);
    turn = to; tilt = tilt0 = -4; vTurn = vTilt = 0; fov = innerWidth < innerHeight ? 84 : 74;
    stage.classList.remove('is-loading', 'is-soft'); names(); putDoors(k);
    Object.assign(auto, { t: 0, a: 0, y0: to, on: !reduce }); idle = false;
    if (reduce) { auto.free = false; doors.hidden = false; }
    paintKeys(); sound.scene(AMB[p] || { birds: 0.25, wind: 0.2 }); if (auto.i) sound.bowl(146.83 * [1, 1.25, 1.5, 2][auto.i % 4], 0.16);
    [...marks.children].forEach((m, n) => m.style.setProperty('--k', n < auto.i ? 1 : 0));
    const n = auto.route[auto.i + 1]; if (n) { load(src(n[0], n[1], true)).catch(() => {}); load(src(...n)).catch(() => {}); }
  }
  function finish() { auto.on = false; [...marks.children].forEach((m) => m.style.setProperty('--k', 1)); end.hidden = false; paintKeys(); $first(end)?.focus({ preventScroll: true }); sound.bowl(146.83, 0.4); sound.bowl(220, 0.25, 0.3); }
  const $first = (n) => n.querySelector('a');
  function putDoors(i) {
    doors.replaceChildren(...(gl.flat ? [] : TOURS[place].scenes[i].h).map(([to]) => el('button', { type: 'button', class: 'door', onclick: () => { sound.knock(0.12); if (auto && !auto.free) { auto.free = true; fillStrip(place); } enter(to, i); if (auto) paintKeys(); } }, el('i'), el('span', { text: TOURS[place].scenes[to].t[L] }))));
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    if (auto?.on) {
      auto.t += dt;
      const k = Math.min(1, (auto.t - auto.a) / (STOP - auto.a)), e = k < 0.12 ? (k * k) / 0.24 : k - 0.06; // arranca suave y sigue parejo
      turn = auto.y0 + 55 * ((STOP - auto.a) / STOP) * e; tilt = tilt0 + (-4 - tilt0) * Math.min(1, k * 3);
      marks.children[auto.i]?.style.setProperty('--k', Math.min(1, auto.t / STOP).toFixed(3));
      if (gl.flat) { const im = flat.firstChild; if (im) flat.scrollLeft = (im.offsetWidth - flat.clientWidth) * (0.25 + 0.5 * k); }
      if (auto.t >= STOP) stop(auto.i + 1);
    } else if (idle && !reduce) turn += 2.2 * dt; // gira despacio hasta que alguien lo toca
    else { turn += vTurn * dt; tilt += vTilt * dt; const k = Math.exp(-4.5 * dt); vTurn *= k; vTilt *= k; }
    tilt = Math.max(-78, Math.min(78, tilt));
    if (gl.flat) return;
    if (fade < 1) { fade = Math.min(1, fade + dt / (auto ? 1.5 : 0.7)); gl.mat.opacity = fade * fade * (3 - 2 * fade); }
    else if (gl.old.visible) { gl.mat.opacity = 1; gl.old.visible = false; gl.oldMat.map?.dispose(); gl.oldMat.map = null; }
    const { camera } = gl;
    camera.fov = fov; camera.updateProjectionMatrix();
    camera.lookAt(aim(turn, tilt)); camera.updateMatrixWorld();
    gl.renderer.render(gl.scene, camera);
    const w = stage.clientWidth, h = stage.clientHeight;
    [...doors.children].forEach((b, k) => {
      const [, y, p] = TOURS[place].scenes[at].h[k] || [0, 0, 0];
      const front = Math.cos(rad(wrap(y - turn))) > 0.15, v = aim(y, p).project(camera), on = front && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      b.style.visibility = on ? 'visible' : 'hidden';
      if (on) b.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
    });
  }

  // ───── mirar alrededor ─────
  const fingers = new Map();
  let pinch = 0;
  const touched = () => { idle = false; hint.classList.add('is-off'); if (auto?.on) pause(); };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.door')) return;
    if (gl?.flat) return touched();
    fingers.set(e.pointerId, [e.clientX, e.clientY]); try { stage.setPointerCapture(e.pointerId); } catch { /* el puntero ya se fue */ }
    touched(); vTurn = vTilt = 0; pinch = 0; stage.classList.add('is-held');
  });
  stage.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) fov = Math.max(35, Math.min(95, fov * (pinch / d)));
      pinch = d;
      return;
    }
    const k = fov / stage.clientHeight;
    turn -= dx * k; tilt += dy * k;
    vTurn = vTurn * 0.7 - dx * k * 18; vTilt = vTilt * 0.7 + dy * k * 18;
  });
  const lift = (e) => { fingers.delete(e.pointerId); pinch = 0; if (!fingers.size) stage.classList.remove('is-held'); };
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  stage.addEventListener('wheel', (e) => { if (gl?.flat) return; e.preventDefault(); touched(); fov = Math.max(35, Math.min(95, fov + e.deltaY * 0.04)); }, { passive: false });
  dlg.addEventListener('keydown', (e) => {
    const go = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, 45], ArrowDown: [0, -45] }[e.key];
    if (!go || gl?.flat) return;
    e.preventDefault(); touched(); vTurn = go[0]; vTilt = go[1];
  });
  addEventListener('resize', size);
  const run = () => { if (!raf && gl && (!gl.flat || auto) && dlg.open && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const rest = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? rest() : run()));

  dlg.addEventListener('close', () => {
    rest(); job++;
    document.body.classList.remove('is-locked');
    auto = null; ride.hidden = true; end.hidden = true;
    if (gl && !gl.flat) { gl.oldMat.map?.dispose(); gl.oldMat.map = null; gl.old.visible = false; gl.mat.opacity = 1; fade = 1; gl.mat.map?.dispose(); gl.mat.map = null; gl.mat.color.set(0); gl.mat.needsUpdate = true; }
    flat.replaceChildren(); doors.replaceChildren();
    onLeave?.(); opener?.focus({ preventScroll: true });
  });

  async function show() {
    dlg.showModal(); document.body.classList.add('is-locked'); stage.classList.add('is-loading'); stage.focus({ preventScroll: true });
    await boot();
    if (!dlg.open) return false;
    size(); run();
    return true;
  }
  return {
    async open(name, scene = null) {
      auto = null; ride.hidden = true; end.hidden = true; doors.hidden = false;
      place = name; idle = true; opener = document.activeElement;
      title.textContent = TOURS[name].t[L];
      hint.classList.remove('is-off');
      strip.hidden = TOURS[name].scenes.length < 2;
      fillStrip(name);
      sound.scene(AMB[name] || { birds: 0.25, wind: 0.2 });
      if (await show()) await enter(scene ?? TOURS[name].first);
    },
    /** Recorrido automático: 'all' o el id de un edificio. */
    async play(name = 'all') {
      opener = document.activeElement;
      auto = { route: ROUTES[name] || ROUTES.all, i: 0, t: 0, a: 0, y0: 0, on: false, free: false };
      ride.hidden = false; strip.hidden = true; end.hidden = true; hint.classList.remove('is-off'); idle = false;
      marks.replaceChildren(...auto.route.map(() => el('i')));
      [place, at] = auto.route[0]; title.textContent = TOURS[place].t[L]; sub.textContent = ''; paintKeys();
      if (await show()) await stop(0);
    },
    /** Para las pruebas: qué se está viendo. */
    state: () => ({ place, at, turn, tilt, fov, flat: !!gl?.flat, doors: doors.children.length, auto: auto && { i: auto.i, on: auto.on, t: auto.t, n: auto.route.length, free: auto.free }, end: !end.hidden, fade }),
    skip: (s) => { if (auto) auto.t += s; }, // solo para las pruebas
  };
}
