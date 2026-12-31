// Los 4,000 m² vistos desde arriba, en 3D: un modelo propio del santuario (herramientas/jardin.html) con su mapa de alturas.
// Aquí cobra vida: el relieve se asoma al mover el cursor o la página, el agua brilla, el viento mece las hojas, pasan nubes
// y vuelan mariposas, garzas y pétalos. Si se toca, salen más mariposas. Sin WebGL o con movimiento reducido queda la imagen.
const { min, max, sin, cos, abs, hypot, random, PI, atan2 } = Math, TAU = PI * 2;
const R = (a, b) => a + random() * (b - a);

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p * .5 + .5; v.y = 1. - v.y; gl_Position = vec4(p, 0., 1.); }`;
const GROUND = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D C, D; uniform vec2 lean; uniform float t, rise;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float caustic(vec2 p){ vec2 i = p; float c = 1.; for (int n = 0; n < 4; n++){ float k = t * .7 * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + k) / .006), p.y / (cos(i.y + k) / .006))); } c = 1.17 - pow(c / 4., 1.4); return pow(abs(c), 8.); }
void main(){
  vec2 u = (v - .5) / 1.07 + .5, p = u; float z = 1.;
  for (int i = 0; i < 18; i++){ z = 1. - float(i) / 18.; p = u - lean * z; if (texture(D, p).r * rise >= z) break; z = 0.; }
  if (z == 0.) p = u; else { float a = z, b = min(1., z + 1. / 18.); for (int i = 0; i < 4; i++){ float m = (a + b) * .5; if (texture(D, u - lean * m).r * rise >= m) a = m; else b = m; } p = u - lean * a; }
  vec3 d = texture(D, p).rgb;
  float gust = noise(p * 3. - t * .35);
  vec2 q = p + d.b * (.0012 + .0028 * gust) * vec2(sin(t * 1.7 + p.y * 34. + p.x * 9.), cos(t * 1.4 + p.x * 31.));
  float w = smoothstep(.35, .75, d.g); vec2 g = p * vec2(1.364, 1.);
  if (w > 0.) { vec2 r = vec2(noise(g * 46. + t * .9), noise(g * 46. + 40. - t * .8)) - .5, e = p + r * .009; if (texture(D, e).g > .6) q = e; }
  vec3 c = texture(C, q, -.7).rgb;
  if (w > 0.) { float k = caustic(mod(g * 52., 6.2832) - 250.), clear = smoothstep(.55, .85, c.b); c += w * k * mix(.12, .5, clear) * vec3(.75, 1., .95); float s = noise(g * 150. + vec2(t * 1.3, -t)) * noise(g * 95. - t * .7); c += w * smoothstep(.62, .82, s) * .8; }
  float cloud = smoothstep(.52, .86, noise(p * 1.7 + vec2(t * .035, t * .02)) * .7 + noise(p * 4. + vec2(t * .05, 0.)) * .3); c *= 1. - .3 * cloud * vec3(1., .92, .8);
  vec2 f = (p - vec2(.7708, .5295)) * vec2(1.364, 1.); float l = length(f), fl = .75 + .25 * noise(vec2(t * 7., 1.)) + .2 * sin(t * 13.) * noise(vec2(t * 3., 9.));
  float an = atan(f.y, f.x), tongue = .012 + .011 * noise(vec2(an * 2.2, t * 4.5)) + .005 * noise(vec2(an * 5., -t * 8.));
  c += vec3(1., .5, .14) * exp(-l * l * 340.) * .55 * fl; c = mix(c, mix(vec3(1., .42, .06), vec3(1., .93, .6), smoothstep(tongue, 0., l)), smoothstep(tongue, tongue * .55, l));
  o = vec4(c, 1.); }`;
const FLY_V = `#version 300 es
in vec4 a; in vec2 b; out vec2 v; out vec2 s; void main(){ v = a.zw; s = b; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * 2., 0., 1.); }`;
const FLY_F = `#version 300 es
precision mediump float; in vec2 v; in vec2 s; out vec4 o; uniform sampler2D A;
void main(){ vec4 c = texture(A, v, s.x > .5 ? 2.2 : -.4); o = s.x > .5 ? vec4(0., .03, .02, 1.) * c.a * s.y : c * s.y; }`;

// ───────── lo que vuela, pintado una vez: cada casilla de 256 es un ala derecha, un cuerpo o un ave ─────────
const CELL = 256, COLS = 4;
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = CELL * COLS; const x = c.getContext('2d');
  const at = (i, fn) => { x.save(); x.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL); x.beginPath(); x.rect(0, 0, CELL, CELL); x.clip(); fn(); x.restore(); };
  const fore = new Path2D('M8 128C30 70 96 18 196 14C236 13 248 32 236 56C220 92 176 126 120 136C76 142 34 140 8 128Z'), hind = new Path2D('M8 132C48 134 112 132 160 150C196 166 200 204 172 226C140 250 96 238 66 206C40 180 18 152 8 132Z');
  const veins = (col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (const [a, b] of [[200, 20], [232, 42], [212, 84], [168, 116], [118, 134]]) { x.moveTo(10, 128); x.quadraticCurveTo(a * 0.5, b * 0.5 + 46, a, b); } for (const [a, b] of [[158, 152], [190, 188], [160, 230], [104, 230], [58, 196]]) { x.moveTo(10, 132); x.quadraticCurveTo(a * 0.5, b * 0.42 + 78, a, b); } x.stroke(); };
  const wing = (i, inner, outer, rim, dots, vein, vw) => at(i, () => {
    for (const p of [hind, fore]) { const g = x.createRadialGradient(8, 130, 10, 8, 130, 240); g.addColorStop(0, inner); g.addColorStop(0.75, outer); g.addColorStop(1, outer); x.fillStyle = g; x.fill(p); x.save(); x.clip(p); x.strokeStyle = rim; x.lineWidth = p === fore ? 34 : 28; x.stroke(p); x.fillStyle = g; x.beginPath(); x.moveTo(0, 90); x.lineTo(70, 100); x.lineTo(70, 170); x.lineTo(0, 170); x.fill(); x.restore(); }
    x.save(); x.beginPath(); const u = new Path2D(); u.addPath(fore); u.addPath(hind); x.clip(u); veins(vein, vw); x.restore();
    x.fillStyle = dots; for (const [a, b, r] of [[222, 34, 5], [228, 52, 5], [216, 70, 4.5], [200, 86, 4], [182, 100, 4], [186, 176, 4.5], [188, 194, 5], [178, 210, 5], [162, 224, 4.5], [142, 230, 4]]) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }
  });
  wing(0, '#FFB84A', '#F07A12', '#1E120D', '#FFF6E2', '#2A160C', 5); // monarca
  wing(1, '#7DF0EA', '#0C98B4', '#062E3A', '#D8FBF7', 'rgba(5,97,109,.55)', 3); // morfo
  wing(2, '#FFF08A', '#FFC61A', '#3A2408', '#FFE9A0', 'rgba(120,70,0,.5)', 3); // amarilla
  wing(3, '#FFFDF4', '#FFEBC4', '#F3862B', '#FFFFFF', 'rgba(185,102,9,.35)', 2.5); // crema
  at(4, () => { x.fillStyle = '#24140C'; x.beginPath(); x.ellipse(128, 112, 13, 34, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(128, 176, 9, 44, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(128, 74, 12, 0, TAU); x.fill(); x.strokeStyle = '#24140C'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(124, 66); x.quadraticCurveTo(112, 34, 92, 18); x.moveTo(132, 66); x.quadraticCurveTo(144, 34, 164, 18); x.stroke(); });
  at(5, () => { const g = x.createLinearGradient(0, 90, 0, 190); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#D5DEE2'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 100); x.bezierCurveTo(50, 78, 96, 70, 132, 84); x.bezierCurveTo(180, 98, 226, 128, 252, 166); x.bezierCurveTo(210, 158, 170, 158, 128, 162); x.bezierCurveTo(80, 170, 40, 172, 0, 160); x.fill(); x.strokeStyle = 'rgba(80,105,115,.3)'; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(60 + i * 24, 112 + i * 4); x.quadraticCurveTo(84 + i * 24, 134 + i * 3, 92 + i * 26, 154); x.stroke(); } }); // ala de garza
  at(6, () => { x.fillStyle = '#F1F4F3'; x.beginPath(); x.ellipse(128, 132, 20, 58, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(114, 178); x.lineTo(142, 178); x.lineTo(150, 214); x.lineTo(106, 214); x.fill(); x.beginPath(); x.ellipse(128, 62, 10, 24, 0, 0, TAU); x.fill(); x.fillStyle = '#F3A427'; x.beginPath(); x.moveTo(123, 42); x.lineTo(133, 42); x.lineTo(128, 6); x.fill(); x.fillStyle = '#3B3B3B'; x.fillRect(122, 212, 4, 40); x.fillRect(130, 212, 4, 40); });
  at(7, () => { const g = x.createLinearGradient(60, 0, 200, 0); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#D9DCD6'); x.fillStyle = g; x.beginPath(); x.moveTo(128, 236); x.bezierCurveTo(50, 200, 56, 96, 128, 84); x.bezierCurveTo(200, 96, 206, 200, 128, 236); x.fill(); x.strokeStyle = 'rgba(110,110,100,.4)'; x.lineWidth = 4; for (const k of [-1, 1]) { x.beginPath(); x.moveTo(128 + k * 18, 112); x.quadraticCurveTo(128 + k * 58, 160, 128 + k * 10, 222); x.stroke(); } x.fillStyle = '#FFFFFF'; x.beginPath(); x.ellipse(128, 66, 23, 32, 0, 0, TAU); x.fill(); x.fillStyle = '#F3A427'; x.beginPath(); x.ellipse(128, 26, 11, 20, 0, 0, TAU); x.fill(); }); // pato
  at(8, () => { const g = x.createLinearGradient(60, 30, 190, 220); g.addColorStop(0, '#FF8CC4'); g.addColorStop(1, '#D81B78'); x.fillStyle = g; x.beginPath(); x.moveTo(128, 232); x.bezierCurveTo(30, 170, 60, 40, 128, 26); x.bezierCurveTo(196, 40, 226, 170, 128, 232); x.fill(); x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 214); x.lineTo(128, 60); x.stroke(); }); // pétalo de buganvilia
  at(9, () => { for (const r of [100, 70]) { x.strokeStyle = `rgba(255,255,255,${r > 80 ? 0.3 : 0.5})`; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, r, 0.5, PI - 0.5); x.stroke(); } }); // onda del pato
  return c;
}

export function initGarden(box) {
  const pic = box && box.querySelector('img');
  if (!pic || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'jardín'); return p; };
  const tex = (unit, src, mip) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (mip) gl.generateMipmap(gl.TEXTURE_2D); };
  const picture = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };

  const s = { ready: false, on: false, raf: 0, last: 0, t: R(0, 40), rise: { v: 0.15 }, lean: [0, 0], want: [0, 0], mouse: null, frames: 0 };
  let ground, fly, uni, quadVao, flyVao, flyBuf, ratio = 600 / 440;
  const data = new Float32Array(64 * 3 * 2 * 6 * 6); let n = 0;

  // ───── vuelo: todo en unidades del alto de la tarjeta ─────
  const small = matchMedia('(max-width: 760px)').matches, flock = [], petals = [], herons = { at: 3, list: [] };
  const born = (x, y, kind, burst) => { const a = R(0, TAU); flock.push({ x, y, a, turn: 0, k: kind, sp: R(0.06, 0.1), size: R(0.015, 0.019), ph: R(0, 9), beat: R(13, 17), rest: 0, hurry: burst ? 1.6 : 0, temp: !!burst, age: 0, op: burst ? 1 : 0 }); };
  for (let i = 0; i < (small ? 9 : 12); i++) born(R(0.1, 1.26), R(0.1, 0.9), i % 4);
  for (let i = 0; i < 7; i++) petals.push({ x: R(0, 1.36), y: R(0, 1), z: R(0.2, 1), r: R(0, TAU), v: R(0.4, 1.2) });
  const ducks = [0, 1].map((i) => ({ q: i * 2.6 }));

  /** Un cuadro con giro: `u0,u1` recortan su casilla; `sx` lo pliega como un ala. */
  function quad(cell, x, y, w, h, a, mirror, shade, op, half) {
    const cx = cell % COLS, cy = Math.floor(cell / COLS), ca = cos(a), sa = sin(a), e = 1.5 / CELL, l = half ? 0 : -0.5, r = half ? 1 : 0.5, P = [];
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const px = (l + (r - l) * i) * w * (mirror ? -1 : 1), py = (j - 0.5) * h; P.push((x + px * ca - py * sa) / ratio, y + px * sa + py * ca, (cx + min(1 - e, max(e, i))) / COLS, (cy + min(1 - e, max(e, j))) / COLS, shade, op); }
    if ((n + 1) * 36 <= data.length) data.set(P, n++ * 36);
  }
  const creature = (wing, body, x, y, size, a, fold, shade, op, bw = 0.42) => { const k = max(0.1, abs(fold)) * size; quad(wing, x, y, k, size * 1.05, a, false, shade, op, true); quad(wing, x, y, k, size * 1.05, a, true, shade, op, true); quad(body, x, y, size * bw, size * 0.62, a, false, shade, op); };

  function step(dt) {
    const T = s.t; n = 0; const over = [];
    for (const d of ducks) { d.q += dt * 0.16; const x = (714 + cos(d.q) * 17) / 880, y = (466 + sin(d.q) * 21) / 880, a = atan2(cos(d.q) * 21, -sin(d.q) * 17) + PI / 2, k = 1.07, X = (x - ratio / 2) * k + ratio / 2, Y = (y - 0.5) * k + 0.5; quad(9, X - sin(a) * -0.012, Y + cos(a) * 0.012, 0.05 + 0.006 * sin(T * 3), 0.05, a, false, 0, 0.8); quad(7, X + 0.004, Y + 0.004, 0.036, 0.046, a, false, 1, 0.35); quad(7, X, Y, 0.036, 0.046, a + sin(T * 2.2 + d.q) * 0.06, false, 0, 1); }
    for (const p of petals) { p.x += dt * (0.022 + 0.02 * sin(T * 0.7 + p.r)); p.y += dt * (0.014 + 0.01 * cos(T * 0.9 + p.r)); p.r += dt * p.v; p.z -= dt * 0.05; if (p.z < 0 || p.x > 1.42 || p.y > 1.04) Object.assign(p, { x: R(-0.05, 1.2), y: R(-0.04, 0.8), z: 1 }); const f = abs(cos(p.r * 1.6)) * 0.8 + 0.2, op = min(1, p.z * 4, (1 - p.z) * 6); quad(8, p.x + 0.03 * p.z, p.y + 0.024 * p.z, 0.017 * f, 0.02, p.r, false, 1, 0.3 * op); over.push(() => quad(8, p.x, p.y, 0.017 * f, 0.02, p.r, false, 0, op)); }
    for (let i = flock.length - 1; i >= 0; i--) {
      const b = flock[i]; b.age += dt; b.hurry = max(0, b.hurry - dt); b.turn += (R(-1, 1) * 9 - b.turn * 1.6) * dt; b.a += b.turn * dt;
      const m = 0.09, home = atan2(0.5 + 0.25 * sin(b.ph) - b.y, ratio / 2 + 0.4 * cos(b.ph * 3) - b.x), lost = b.x < m || b.y < m || b.x > ratio - m || b.y > 1 - m;
      if (lost && !(b.temp && b.age > 7)) b.a += sin(home - b.a) * dt * 3.2;
      if (s.mouse) { const dx = b.x - s.mouse[0], dy = b.y - s.mouse[1], d = hypot(dx, dy); if (d < 0.17) { b.hurry = 0.9; b.a += sin(atan2(dy, dx) - b.a) * dt * 9; } }
      const v = b.sp * (1 + b.hurry * 1.8) * (0.8 + 0.4 * sin(T * 1.9 + b.ph)); b.x += cos(b.a) * v * dt; b.y += sin(b.a) * v * dt;
      if (b.temp && b.age > 7) { b.op -= dt * 0.8; if (b.op <= 0) { flock.splice(i, 1); continue; } } else b.op = min(1, b.op + dt * 1.5);
      const glide = sin(T * 0.8 + b.ph * 2) > 0.72 && !b.hurry, w = glide ? 0.93 : 0.22 + 0.78 * (0.5 + 0.5 * sin(T * b.beat * (1 + b.hurry * 0.4) + b.ph)), hgt = 0.014 + 0.007 * sin(T * 0.9 + b.ph), bob = glide ? 0 : sin(T * b.beat + b.ph) * 0.0012, a = b.a + PI / 2, sz = b.size * (0.9 + hgt * 7);
      creature(b.k, 4, b.x + hgt * 1.1, b.y + hgt * 0.85, sz * 0.92, a, w, 1, 0.42 * b.op); over.push(() => creature(b.k, 4, b.x, b.y + bob, sz, a, w, 0, b.op));
    }
    if (T > herons.at) { const y = R(0.25, 0.85), a = R(-0.4, -0.1), back = random() < 0.4; herons.list = [[0, 0], [-0.1, 0.09], [-0.12, -0.08]].map(([i, j]) => ({ x: back ? ratio + 0.25 - i : -0.25 + i, y: y + j, a: back ? PI - a : a, ph: R(0, 6) })); herons.at = T + R(15, 22); }
    herons.list = herons.list.filter((h) => h.x > -0.6 && h.x < ratio + 0.6);
    for (const h of herons.list) { h.x += cos(h.a) * dt * 0.21; h.y += sin(h.a) * dt * 0.21; const w = 0.72 + 0.28 * sin(T * 5.2 + h.ph), a = h.a + PI / 2; creature(5, 6, h.x + 0.09, h.y + 0.075, 0.07, a, w, 1, 0.34, 0.8); over.push(() => creature(5, 6, h.x, h.y, 0.08, a, w, 0, 1, 0.8)); }
    over.forEach((fn) => fn());
  }

  function frame(ms) {
    s.raf = 0; if (!s.on || !s.ready) return;
    const dt = min(0.05, (ms - s.last) / 1000 || 0.016); s.last = ms; s.t += dt; s.frames++;
    const r = box.getBoundingClientRect(), dpr = min(devicePixelRatio || 1, 2), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); // la tarjeta puede venir escalada al entrar
    if (W && H && (abs(canvas.width - W) > 2 || abs(canvas.height - H) > 2)) { canvas.width = W; canvas.height = H; } ratio = canvas.width / canvas.height;
    const mid = (r.top + r.height / 2) / innerHeight - 0.5, aim = s.mouse ? [s.want[0], s.want[1]] : [sin(s.t * 0.42) * 0.62, max(-1, min(1, mid * 1.8)) * 0.8 + sin(s.t * 0.31) * 0.35];
    s.lean = s.lean.map((v, i) => v + (aim[i] - v) * (1 - Math.exp(-dt * 3.2)));
    step(dt);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(ground); gl.bindVertexArray(quadVao);
    gl.uniform2f(uni.lean, -s.lean[0] * 0.026, -s.lean[1] * 0.034); gl.uniform1f(uni.t, s.t % 600); gl.uniform1f(uni.rise, s.rise.v); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(fly); gl.bindVertexArray(flyVao); gl.bindBuffer(gl.ARRAY_BUFFER, flyBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 36); gl.drawArrays(gl.TRIANGLES, 0, n * 6);
    s.raf = requestAnimationFrame(frame);
  }
  const run = () => { if (s.on && s.ready && !s.raf && !document.hidden) { s.last = performance.now(); s.raf = requestAnimationFrame(frame); } };

  async function load() {
    try {
      const [c, d] = await Promise.all([picture(pic.currentSrc || pic.src), picture(box.dataset.map)]);
      ground = prog(VERT, GROUND); fly = prog(FLY_V, FLY_F);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex(0, c, true); tex(1, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tex(2, atlas(), true);
      gl.useProgram(ground); uni = Object.fromEntries(['lean', 't', 'rise', 'C', 'D'].map((k) => [k, gl.getUniformLocation(ground, k)])); gl.uniform1i(uni.C, 0); gl.uniform1i(uni.D, 1); gl.useProgram(fly); gl.uniform1i(gl.getUniformLocation(fly, 'A'), 2);
      const attr = (p, name, size, stride, off) => { const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off); };
      quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); attr(ground, 'p', 2, 0, 0);
      flyVao = gl.createVertexArray(); gl.bindVertexArray(flyVao); flyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, flyBuf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); attr(fly, 'a', 4, 24, 0); attr(fly, 'b', 2, 24, 16);
      s.ready = true; canvas.className = 'garden__live'; box.append(canvas); run();
    } catch (e) { console.warn('El jardín se queda en foto:', e.message); }
  }
  canvas.addEventListener('webglcontextlost', () => { s.ready = false; canvas.remove(); });
  const where = (e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.height, (e.clientY - r.top) / r.height, r.width / r.height]; };
  box.addEventListener('pointermove', (e) => { const [x, y, w] = where(e); if (e.pointerType === 'mouse') s.want = [(x / w) * 2 - 1, y * 2 - 1]; if (e.pointerType === 'mouse') s.mouse = [x, y]; });
  box.addEventListener('pointerleave', () => { s.mouse = null; });
  box.addEventListener('click', (e) => { const [x, y] = where(e); for (let i = 0; i < 6 && flock.length < 30; i++) born(x, y, (Math.random() * 4) | 0, true); });
  document.addEventListener('visibilitychange', run);
  let asked = false;
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) { asked = true; load(); } }, { rootMargin: '500px' }).observe(box);
  new IntersectionObserver(([e]) => { s.on = e.isIntersecting; run(); }).observe(box);
  return { rise: s.rise, state: () => ({ ready: s.ready, on: s.on, frames: s.frames, flock: flock.length, rise: s.rise.v, running: !!s.raf, w: canvas.width, h: canvas.height, error: s.ready ? gl.getError() : 0 }) };
}
