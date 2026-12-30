// Visor de 360 grados: una esfera con la foto por dentro. Se arrastra, se acerca con la rueda o dos dedos,
// se mueve con las flechas del teclado y se pasa de una vista a otra por las puertas marcadas en la foto.
// Sin WebGL, la foto completa se recorre de lado con el dedo.
import { el, t, lang } from './lang.js?v=14';
import { TOURS } from './tours.js?v=14';

const L = lang === 'es' ? 1 : 0;
const src = (place, i, small) => `assets/pano/${place}-${i + 1}${small ? '-s' : ''}.webp`;
const rad = (d) => (d * Math.PI) / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const load = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).then(() => ok(im), () => ok(im)); im.onerror = no; im.src = url; });

export function createTour({ sound, reduce, onLeave }) {
  const dlg = document.querySelector('#tour');
  const canvas = el('canvas', { class: 'tour__gl' }), flat = el('div', { class: 'tour__flat', hidden: true }), doors = el('div', { class: 'tour__doors' });
  const veil = el('div', { class: 'tour__veil' }), title = el('h2', { id: 'tour-title' }), sub = el('p', { class: 'tour__sub', 'aria-live': 'polite' }), strip = el('div', { class: 'tour__strip' });
  const hint = el('p', { class: 'tour__hint', text: t('Drag to look around', 'Arrastra para mirar alrededor') });
  const stage = el('div', { class: 'tour__stage', tabIndex: 0, 'aria-label': t('360-degree view. Use the arrow keys to look around.', 'Vista de 360 grados. Usa las flechas para mirar alrededor.') }, canvas, flat, doors, veil);
  dlg.replaceChildren(stage, el('button', { type: 'button', class: 'album__close', 'aria-label': t('Close', 'Cerrar'), text: '×', onclick: () => dlg.close() }), hint, el('div', { class: 'tour__info' }, title, sub, strip));

  let place = '', at = 0, turn = 0, tilt = 0, fov = 72, vTurn = 0, vTilt = 0, idle = true, raf = 0, last = 0, gl = null, job = 0, opener = null;

  async function boot() {
    if (gl) return gl;
    try {
      const THREE = await import('three');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 1, 0.1, 20);
      const geo = new THREE.SphereGeometry(10, 72, 40); geo.scale(-1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000 }), ball = new THREE.Mesh(geo, mat);
      scene.add(ball);
      const max = renderer.capabilities.maxTextureSize;
      gl = { THREE, renderer, scene, camera, mat, max, v: new THREE.Vector3() };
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
    const scene = TOURS[place].scenes[i], mine = ++job, back = from != null && scene.h.find((h) => h[0] === from);
    at = i;
    stage.classList.add('is-loading');
    sub.textContent = scene.t[L];
    [...strip.children].forEach((b, k) => { if (k === i) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
    const small = await load(src(place, i, true)).catch(() => null);
    if (mine !== job || !dlg.open) return;
    if (small) paint(small);
    turn = scene.y ?? (back ? wrap(back[1] + 180) : 0); tilt = -4; vTurn = vTilt = 0; fov = innerWidth < innerHeight ? 82 : 72;
    doors.replaceChildren(...(gl.flat ? [] : scene.h).map(([to]) => el('button', { type: 'button', class: 'door', onclick: () => { sound.knock(0.12); enter(to, i); } }, el('i'), el('span', { text: TOURS[place].scenes[to].t[L] }))));
    stage.classList.remove('is-loading');
    stage.classList.add('is-soft');
    try { const big = await load(src(place, i)); if (mine === job && dlg.open) paint(big); } catch { sub.textContent = t('This view could not be loaded. Check your connection.', 'No se pudo cargar esta vista. Revisa tu conexión.'); }
    if (mine === job) stage.classList.remove('is-soft');
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    if (idle && !reduce) turn += 2.2 * dt; // gira despacio hasta que alguien lo toca
    else { turn += vTurn * dt; tilt += vTilt * dt; const k = Math.exp(-4.5 * dt); vTurn *= k; vTilt *= k; }
    tilt = Math.max(-78, Math.min(78, tilt));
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
  const touched = () => { idle = false; hint.classList.add('is-off'); };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.door') || gl?.flat) return;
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
  const run = () => { if (!raf && gl && !gl.flat && dlg.open && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const rest = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? rest() : run()));

  dlg.addEventListener('close', () => {
    rest(); job++;
    document.body.classList.remove('is-locked');
    if (gl && !gl.flat) { gl.mat.map?.dispose(); gl.mat.map = null; gl.mat.color.set(0); gl.mat.needsUpdate = true; }
    flat.replaceChildren(); doors.replaceChildren();
    onLeave?.(); opener?.focus({ preventScroll: true });
  });

  return {
    async open(name, scene = null) {
      place = name; idle = true; opener = document.activeElement;
      const tour = TOURS[name];
      title.textContent = tour.t[L];
      hint.classList.remove('is-off');
      strip.hidden = tour.scenes.length < 2;
      strip.replaceChildren(...tour.scenes.map((s, i) => el('button', { type: 'button', 'aria-label': s.t[L], title: s.t[L], onclick: () => { sound.knock(0.08); enter(i); } }, el('img', { src: src(name, i, true), alt: '', loading: 'lazy' }))));
      dlg.showModal(); document.body.classList.add('is-locked'); stage.classList.add('is-loading'); stage.focus({ preventScroll: true });
      await boot();
      if (!dlg.open) return;
      size(); run();
      await enter(scene ?? tour.first);
    },
    /** Para las pruebas: qué se está viendo. */
    state: () => ({ place, at, turn, tilt, fov, flat: !!gl?.flat, doors: doors.children.length }),
  };
}
