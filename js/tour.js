// Visor de 360 grados: una esfera con la foto por dentro. Se arrastra, se acerca con la rueda o dos dedos,
// se mueve con las flechas del teclado y se pasa de una vista a otra por las puertas marcadas en la foto.
// Sin WebGL, la foto completa se recorre de lado con el dedo.
// El visitante camina: en cada foto, un punto naranja marca por dónde seguir. Si queda fuera de la vista, una flecha
// en el borde dice hacia dónde girar. Las otras puertas siguen abiertas, y el punto se acomoda a donde uno esté.
import { el, t, lang } from './lang.js?v=19';
import { TOURS } from './tours.js?v=19';

const L = lang === 'es' ? 1 : 0;
/** El santuario en el orden en que se camina. Cada edificio usa los lugares suyos, en este mismo orden. */
const ALL = ['pool', 'kitchen', 'lounge', 'tlaloc', 'cipactli', 'chimalma', 'petecatl', 'fire', 'temazcal', 'terrace', 'studio', 'xochipilli', 'itztli', 'mayahuel', 'omecatl'];
const ROUTES = { all: ALL, fuego: ['terrace', 'studio', 'xochipilli', 'itztli'], agua: ['tlaloc', 'cipactli', 'chimalma', 'petecatl'], tierra: ['mayahuel', 'omecatl'] };
/** Vistas de cada lugar que marca el punto naranja (en orden) y por dónde se sale de la última: giro y altura de la puerta, la escalera o el sendero. */
const WALK = {
  pool: [[1, 0], -4, 0], kitchen: [[4, 3], -176, 6], lounge: [[3, 2], -139, -7], tlaloc: [[0, 2, 4], 138, -8], cipactli: [[0, 1], -20, -12],
  chimalma: [[0, 1], -82, -9], petecatl: [[1, 3], -93, -7], fire: [[0, 1], -128, -14], temazcal: [[0, 1], 80, -5], terrace: [[2, 1], -161, -6],
  studio: [[0, 2, 4], 9, -8], xochipilli: [[1, 2, 3, 4], 144, -7], itztli: [[2, 4], 37, -6], mayahuel: [[3, 2, 0], -126, -10], omecatl: [[0, 1, 3], 138, -9],
};
/** Primer paso para ir de una vista a otra dentro del mismo lugar, por las puertas que hay. */
function step(place, from, to) {
  const { scenes } = TOURS[place], seen = new Set([from]), line = scenes[from].h.map(([n]) => [n, n]);
  while (line.length) { const [n, first] = line.shift(); if (n === to) return first; if (seen.has(n)) continue; seen.add(n); scenes[n].h.forEach(([m]) => line.push([m, first])); }
  return null;
}
/** Cómo suena cada lugar mientras se mira. */
const AMB = { pool: { water: 0.5, birds: 0.35 }, fire: { fire: 0.4, crickets: 0.3, water: 0.2 }, kitchen: { sizzle: 0.25, birds: 0.15 }, lounge: { crickets: 0.25, wind: 0.15 }, temazcal: { wind: 0.3, crickets: 0.25, fire: 0.15 }, studio: { wind: 0.35, birds: 0.35 }, terrace: { birds: 0.4, wind: 0.25 }, tlaloc: { water: 0.35, birds: 0.2 }, cipactli: { water: 0.3, birds: 0.2 }, petecatl: { wind: 0.3, birds: 0.25 }, chimalma: { water: 0.25, birds: 0.25 } };
const src = (place, i, small) => `assets/pano/${place}-${i + 1}${small ? '-s' : ''}.webp`;
const rad = (d) => (d * Math.PI) / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const load = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).then(() => ok(im), () => ok(im)); im.onerror = no; im.src = url; });

export function createTour({ sound, reduce, onLeave }) {
  const dlg = document.querySelector('#tour');
  const canvas = el('canvas', { class: 'tour__gl' }), flat = el('div', { class: 'tour__flat', hidden: true }), doors = el('div', { class: 'tour__doors' });
  const veil = el('div', { class: 'tour__veil' }), title = el('h2', { id: 'tour-title' }), sub = el('p', { class: 'tour__sub', 'aria-live': 'polite' });
  // Una raya por lugar, regresar y saltar al lugar que sigue.
  const marks = el('div', { class: 'tour__marks', 'aria-hidden': 'true' });
  const backB = el('button', { type: 'button', class: 'tour__key', onclick: () => goBack(), text: t('‹ Back', '‹ Regresar') });
  const skipB = el('button', { type: 'button', class: 'tour__key', onclick: () => skip() });
  const ride = el('div', { class: 'tour__ride' }, marks, el('div', { class: 'tour__keys' }, backB, skipB));
  // El punto que sigue y la flecha que lo señala cuando no se ve.
  const nextTag = el('span'), dot = el('button', { type: 'button', class: 'door door--next', onclick: () => forward() }, el('i'), nextTag);
  const turnTag = el('span'), turnB = el('button', { type: 'button', class: 'tour__turn', hidden: true, onclick: () => { touched(); face(next.y, level(next.p)); } }, el('i', { 'aria-hidden': 'true' }), turnTag);
  const leaveTo = () => dlg.close(); // el enlace lleva a #reserve; main.js se encarga del deslizamiento
  const book = el('a', { class: 'btn btn--solid tour__book', href: '#reserve', onclick: leaveTo, text: t('Reserve', 'Reservar') });
  const end = el('div', { class: 'tour__end', hidden: true }, el('h2', { text: t('When are you coming?', '¿Cuándo vienes?') }), el('a', { class: 'btn btn--solid', href: '#reserve', onclick: leaveTo, text: t('Book your stay', 'Reserva tu estancia') }), el('button', { type: 'button', class: 'link', onclick: () => { end.hidden = true; walk(route); }, text: t('Walk it again', 'Caminarlo otra vez') }));
  const hint = el('p', { class: 'tour__hint', text: t('Drag to look around. The orange dot takes you on.', 'Arrastra para mirar. El punto naranja te lleva.') });
  const stage = el('div', { class: 'tour__stage', tabIndex: 0, 'aria-label': t('360-degree view. Use the arrow keys to look around.', 'Vista de 360 grados. Usa las flechas para mirar alrededor.') }, canvas, flat, doors, turnB, veil);
  dlg.replaceChildren(stage, el('button', { type: 'button', class: 'album__close', 'aria-label': t('Close', 'Cerrar'), text: '×', onclick: () => dlg.close() }), book, hint, el('div', { class: 'tour__info' }, title, sub, ride), end);

  let place = '', at = 0, turn = 0, tilt = 0, fov = 72, vTurn = 0, vTilt = 0, raf = 0, last = 0, gl = null, job = 0, opener = null, fade = 1;
  let route = [], stop = 0, reached = -1, next = null, past = [], aimAt = null, busy = false, fovTo = 0; // el camino, el lugar en que se va y lo que marca el punto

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
    } catch (err) { console.warn('Sin WebGL: la vista de 360 se muestra plana.', err); gl = { flat: true }; canvas.hidden = true; flat.hidden = false; stage.classList.add('is-flat'); }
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

  // ───── el camino ─────
  const wide = (f) => (Math.atan(Math.tan(rad(f) / 2) * (stage.clientWidth / stage.clientHeight)) * 180) / Math.PI; // mitad de lo que se ve de lado, en grados
  /** Qué sigue desde aquí: otra vista de este lugar, el lugar siguiente o el final. */
  function look() {
    const [views, y, p] = WALK[place], ahead = views.slice(reached + 1), last = views[views.length - 1];
    const hop = ahead.length ? step(place, at, ahead[0]) : at === last ? null : step(place, at, last);
    if (hop != null) { const h = TOURS[place].scenes[at].h.find(([n]) => n === hop); return { place, to: hop, y: h[1], p: h[2], name: TOURS[place].scenes[hop].t[L] }; }
    const then = route[stop + 1];
    return { place: then || '', to: then ? WALK[then][0][0] : 0, y, p, name: then ? TOURS[then].t[L] : t('Finish the walk', 'Terminar el recorrido') };
  }
  function putDoors() {
    next = look();
    nextTag.textContent = next.name; dot.setAttribute('aria-label', next.place ? t(`Next: ${next.name}`, `Sigue: ${next.name}`) : next.name);
    turnTag.textContent = next.name; turnB.setAttribute('aria-label', t(`Turn towards ${next.name}`, `Girar hacia ${next.name}`));
    const others = gl.flat ? [] : TOURS[place].scenes[at].h.filter(([to, y]) => !(next.place === place && next.to === to) && Math.abs(wrap(y - next.y)) > 16);
    doors.replaceChildren(...others.map(([to, y, p]) => Object.assign(el('button', { type: 'button', class: 'door', onclick: () => go(place, to) }, el('i'), el('span', { text: TOURS[place].scenes[to].t[L] })), { __at: [y, p] })), Object.assign(dot, { __at: [next.y, next.p] }));
    const then = route[stop + 1];
    skipB.hidden = !then || next.place === then; if (then) skipB.textContent = t(`Skip to ${TOURS[then].t[0]}`, `Saltar a ${TOURS[then].t[1]}`);
    backB.disabled = !past.length;
    const views = WALK[place][0];
    [...marks.children].forEach((m, n) => m.style.setProperty('--k', n < stop ? 1 : n > stop ? 0 : (Math.max(0, reached) + 1) / views.length));
    if (next.place) { load(src(next.place, next.to, true)).catch(() => {}); load(src(next.place, next.to)).catch(() => {}); }
  }
  /** Pasa a otra vista: la cámara avanza hacia la puerta y la foto nueva aparece encima. */
  async function go(name, i, { back = false } = {}) {
    if (busy && gl) return;
    const mine = ++job, from = place, was = at, fresh = !gl || !(gl.flat || gl.mat.map);
    if (!fresh && !back) past.push([place, at, stop, reached]);
    busy = true;
    sound.knock(0.1);
    const pics = [load(src(name, i, true)).catch(() => null), load(src(name, i)).catch(() => null)];
    if (fresh) stage.classList.add('is-loading');
    else if (!reduce && !gl.flat && !back) { // un paso hacia donde se va
      const h = name === from ? TOURS[from].scenes[was].h.find(([n]) => n === i)?.slice(1) : next && next.place === name && [next.y, next.p];
      if (h) await face(h[0], Math.max(-12, Math.min(10, h[1])), fov * 0.62, 620);
    }
    // si la foto grande tarda, entra primero la pequeña
    const big = await Promise.race([pics[1], new Promise((ok) => { setTimeout(ok, 700); })]), small = big || await pics[0], pic = small || await pics[1];
    if (mine !== job || !dlg.open) return;
    busy = false;
    if (!pic) { stage.classList.remove('is-loading'); if (!back && !fresh) [, , stop] = past.pop(); sub.textContent = t('This view could not be loaded. Check your connection.', 'No se pudo cargar esta vista. Revisa tu conexión.'); fovTo = open0(); if (!fresh) putDoors(); return; }
    if (name !== from || fresh) { if (!back) reached = -1; sound.scene(AMB[name] || { birds: 0.25, wind: 0.2 }); if (!fresh) sound.bowl(146.83 * [1, 1.25, 1.5, 2][stop % 4], 0.16); }
    place = name; at = i; reached = Math.max(reached, WALK[name][0].indexOf(i));
    const scene = TOURS[name].scenes[i], door = name === from && !fresh && scene.h.find(([n]) => n === was);
    next = look();
    // se entra mirando lo mejor de la foto, un poco hacia donde sigue el camino
    let to = scene.y ?? (door ? wrap(door[1] + 180) : 0); const off = wrap(next.y - to), half = wide(open0());
    if (Math.abs(off) > half * 0.8) to = wrap(to + Math.sign(off) * Math.min(Math.abs(off) - half * 0.6, half * 0.6));
    hold(to); paint(pic);
    turn = to; tilt = level(next.p); vTurn = vTilt = 0; aimAt = null; if (fresh || reduce) fov = open0(); else fovTo = open0();
    title.textContent = TOURS[name].t[L]; sub.textContent = scene.t[L];
    stage.classList.remove('is-loading'); stage.classList.toggle('is-soft', !big);
    putDoors();
    if (!big) { const im = await pics[1]; if (mine !== job || !dlg.open) return; if (im) paint(im); stage.classList.remove('is-soft'); }
  }
  const level = (p) => (p > 15 ? p * 0.55 : -4); // si el punto está arriba de una escalera, se mira un poco hacia allá
  const open0 = () => (innerWidth < innerHeight ? 84 : 74);
  function forward() {
    if (busy) return;
    hint.classList.add('is-off');
    if (!next.place) return finish();
    if (next.place !== place) stop++;
    go(next.place, next.to);
  }
  function skip() { if (busy) return; next = { place: '' }; stop++; go(route[stop], WALK[route[stop]][0][0]); }
  function goBack() { if (busy || !past.length) return; const [p, i, s, r] = past.pop(); stop = s; go(p, i, { back: true }).then(() => { if (place === p && at === i) { reached = r; putDoors(); } }); }
  function finish() { [...marks.children].forEach((m) => m.style.setProperty('--k', 1)); end.hidden = false; end.querySelector('a').focus({ preventScroll: true }); sound.bowl(146.83, 0.4); sound.bowl(220, 0.25, 0.3); }
  /** Gira la cámara hasta un punto; con `zoom`, además avanza. */
  function face(y, p, zoom = 0, ms = 750) {
    if (reduce || gl.flat) { turn = y; tilt = p; return Promise.resolve(); }
    vTurn = vTilt = 0;
    return new Promise((ok) => { aimAt = { y0: turn, dy: wrap(y - turn), p0: tilt, dp: p - tilt, f0: fov, df: zoom ? zoom - fov : 0, k: 0, ms: Math.max(ms, Math.abs(wrap(y - turn)) * 7), ok }; });
  }
  function walk(list) {
    route = list; stop = 0; reached = -1; past = []; busy = false; next = null;
    marks.replaceChildren(...route.map(() => el('i')));
    return go(route[0], WALK[route[0]][0][0]);
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    if (aimAt) {
      const a = aimAt; a.k = Math.min(1, a.k + (dt * 1000) / a.ms);
      const e = a.k * a.k * (3 - 2 * a.k), z = a.k ** 3;
      turn = a.y0 + a.dy * e; tilt = a.p0 + a.dp * e; fov = a.f0 + a.df * z;
      if (a.k >= 1) { aimAt = null; a.ok(); }
    } else { turn += vTurn * dt; tilt += vTilt * dt; const k = Math.exp(-4.5 * dt); vTurn *= k; vTilt *= k; }
    if (fovTo && !aimAt) { fov += (fovTo - fov) * (1 - Math.exp(-4 * dt)); if (Math.abs(fovTo - fov) < 0.1) fovTo = 0; }
    tilt = Math.max(-78, Math.min(78, tilt));
    if (gl.flat) return;
    if (fade < 1) { fade = Math.min(1, fade + dt / 0.8); gl.mat.opacity = fade * fade * (3 - 2 * fade); }
    else if (gl.old.visible) { gl.mat.opacity = 1; gl.old.visible = false; gl.oldMat.map?.dispose(); gl.oldMat.map = null; }
    const { camera } = gl;
    camera.fov = fov; camera.updateProjectionMatrix();
    camera.lookAt(aim(turn, tilt)); camera.updateMatrixWorld();
    gl.renderer.render(gl.scene, camera);
    const w = stage.clientWidth, h = stage.clientHeight;
    [...doors.children].forEach((b) => {
      const [y, p] = b.__at, front = Math.cos(rad(wrap(y - turn))) > 0.15, v = aim(y, p).project(camera), on = front && Math.abs(v.x) < (b === dot ? 0.93 : 1.15) && Math.abs(v.y) < (b === dot ? 0.86 : 1.15);
      b.style.visibility = on ? 'visible' : 'hidden';
      if (on) b.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -1.6rem)`;
      if (b === dot) { const off = !on && !busy && !aimAt; if (turnB.hidden === off) turnB.hidden = !off; turnB.classList.toggle('is-left', wrap(y - turn) < 0); }
    });
  }

  // ───── mirar alrededor ─────
  const fingers = new Map();
  let pinch = 0;
  const touched = () => { hint.classList.add('is-off'); if (aimAt && !busy) aimAt = null; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.door, .tour__turn')) return;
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
      fovTo = 0; if (pinch) fov = Math.max(35, Math.min(95, fov * (pinch / d)));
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
  stage.addEventListener('wheel', (e) => { if (gl?.flat) return; e.preventDefault(); touched(); fovTo = 0; fov = Math.max(35, Math.min(95, fov + e.deltaY * 0.04)); }, { passive: false });
  dlg.addEventListener('keydown', (e) => {
    const go = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, 45], ArrowDown: [0, -45] }[e.key];
    if (!go || gl?.flat) return;
    e.preventDefault(); touched(); vTurn = go[0]; vTilt = go[1];
  });
  addEventListener('resize', size);
  const run = () => { if (!raf && gl && !gl.flat && dlg.open && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const rest = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? rest() : run()));

  dlg.addEventListener('close', () => {
    rest(); job++;
    document.body.classList.remove('is-locked');
    aimAt = null; busy = false; end.hidden = true; turnB.hidden = true;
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
  async function begin(list, scene = null) {
    opener = document.activeElement; end.hidden = true; hint.classList.remove('is-off');
    title.textContent = TOURS[list[0]].t[L]; sub.textContent = ''; skipB.hidden = true; doors.replaceChildren();
    place = list[0]; at = -1;
    if (!(await show())) return;
    if (scene == null) return walk(list);
    route = list; stop = 0; reached = -1; past = []; busy = false; marks.replaceChildren(...route.map(() => el('i')));
    await go(list[0], scene);
  }
  return {
    /** Desde un lugar del plano: se entra ahí y el camino sigue por los demás, hasta dar la vuelta completa. */
    open(name, scene = null) { const i = ALL.indexOf(name); return begin([...ALL.slice(i), ...ALL.slice(0, i)], scene); },
    /** Recorrido desde el principio: 'all' o el id de un edificio. */
    play(name = 'all') { return begin(ROUTES[name] || ALL); },
    /** Para las pruebas: qué se está viendo. */
    state: () => ({ place, at, turn, tilt, fov, flat: !!gl?.flat, doors: doors.children.length, next, stop, reached, n: route.length, busy, past: past.length, end: !end.hidden, fade, arrow: !turnB.hidden }),
  };
}
