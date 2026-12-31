// La luz de cada edificio, detrás de sus habitaciones: sombra de palmas (Aire), reflejos de la alberca (Agua),
// sol rasante sobre el muro (Tierra) y brasas (Fuego). Un solo lienzo pequeño, que solo trabaja mientras se ve.
const FRAG = `precision highp float;
uniform vec2 uR; uniform float uT, uMode, uPrev, uMix;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
// Aplanado de cal: pasadas largas de llana y un grano fino.
float relief(vec2 q){ return .8 * fbm(q * vec2(.9, 1.5)) + .1 * fbm(q * 9.) + .022 * noise(q * 60.); }
// Una hoja de palma: nervio curvo y foliolos inclinados, con el borde difuso de una sombra real.
float frond(vec2 p, vec2 o, float a, float len, float blur){
  p -= o; float c = cos(a), s = sin(a); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  p.y += .16 * p.x * p.x / len;
  float t = p.x / len; if (t < -.02 || t > 1.04) return 0.;
  float w = len * .34 * pow(max(sin(3.1416 * clamp(t * .92 + .06, 0., 1.)), 0.), .55), y = abs(p.y);
  float u = (p.x - y * .95) / len * 17. + (p.y > 0. ? .5 : 0.);
  float leaf = 1. - smoothstep(.22 - blur, .3 + blur, abs(fract(u) - .5) * (.75 + y / max(w, .001) * .55));
  float stem = 1. - smoothstep(.004, .012 + blur * .03, y);
  return max(leaf * (1. - smoothstep(w * (1. - blur * 2.), w * 1.05, y)), stem) * smoothstep(-.02, .06, t) * (1. - smoothstep(.93, 1.04, t));
}
float palms(vec2 p, float blur){
  float t = uT, s = 0.;
  s = max(s, frond(p, vec2(-.95, .62), -.42 + .035 * sin(t * .55), 1.05, blur));
  s = max(s, frond(p, vec2(-1.05, .30), -.02 + .03 * sin(t * .47 + 1.), .95, blur) * .85);
  s = max(s, frond(p, vec2(1.02, .66), 3.62 + .035 * sin(t * .5 + 2.), 1.1, blur));
  s = max(s, frond(p, vec2(1.1, -.12), 3.02 + .03 * sin(t * .6 + 4.), .8, blur) * .8);
  s = max(s, frond(p, vec2(-.9, -.72), .62 + .03 * sin(t * .52 + 5.), .8, blur) * .8);
  return s;
}
float caustic(vec2 p){
  p = mod(p * 6.2832, 6.2832) - 250.; vec2 i = p; float c = 1., n = .0052, t = uT * .42;
  for (int k = 0; k < 5; k++) { float q = t * (1. - 3.5 / float(k + 1)); i = p + vec2(cos(q - i.x) + sin(q + i.y), sin(q - i.y) + cos(q + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + q) / n), p.y / (cos(i.y + q) / n))); }
  c = 1.17 - pow(c / 5., 1.4); return pow(abs(c), 8.);
}
vec3 look(float m, vec2 uv, vec2 p){
  if (m < .5) { // Aire
    vec3 c = mix(vec3(.984, .906, .773), vec3(.996, .98, .953), smoothstep(-.7, .7, p.y + p.x * .3));
    float s = palms(p, .13), far = palms(p * .82 + vec2(.13, -.08), .3);
    return c - vec3(.13, .15, .2) * (s * .62 + far * .38) * (.75 + .25 * noise(p * 1.6 + uT * .05));
  }
  if (m < 1.5) { // Tierra: el grano del aplanado, iluminado de lado
    float e = .006; vec2 q = p * 2.1; float h = relief(q);
    vec2 g = vec2(relief(q + vec2(e, 0.)) - h, relief(q + vec2(0., e)) - h) / e;
    vec3 c = mix(vec3(.957, .812, .675), vec3(.984, .906, .773), smoothstep(-.9, .8, p.x * .5 + p.y));
    c *= 1. + clamp(dot(g, vec2(-.014, .02)), -.05, .045);
    float s = palms(p * vec2(1.05, 1.) + vec2(.02 * sin(uT * .3), 0.), .2);
    return c - vec3(.13, .15, .16) * s * .5;
  }
  if (m < 2.5) { // Agua
    vec3 c = mix(vec3(.525, .76, .773), vec3(.804, .906, .898), smoothstep(-.8, .7, p.y - p.x * .2));
    float k = caustic(p * .55 + .015 * vec2(sin(uT * .2), cos(uT * .17))), l = caustic(p * .34 + 4.3);
    return c - vec3(.05, .025, .02) * (1. - min(l, 1.)) + vec3(.4, .24, .22) * min(k, 1.) + vec3(.2, .13, .12) * min(l, 1.);
  }
  float g = fbm(p * 1.6 + vec2(0., -uT * .12)), f = .92 + .08 * noise(vec2(uT * 2.2, 3.)); // Fuego
  vec3 c = mix(vec3(.976, .827, .576), vec3(.984, .906, .773), smoothstep(-.7, .6, p.y));
  return mix(c, vec3(.953, .643, .153), smoothstep(.45, .95, g) * .3 * f * smoothstep(.5, -.8, p.y));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uR, p = (gl_FragCoord.xy - .5 * uR) / max(uR.x * .5, uR.y * .5);
  vec3 c = look(uMode, uv, p);
  if (uMix < 1.) c = mix(look(uPrev, uv, p), c, uMix);
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
const MODE = { air: 0, earth: 1, water: 2, fire: 3 };

/** Devuelve { show(elemento), hide() }. Sin WebGL quedan los colores lisos del CSS. */
export function createAura(box, { still = false } = {}) {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return { show() {}, hide() {} };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Luz del edificio', gl.getProgramInfoLog(pr)); return { show() {}, hide() {} }; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uR', 'uT', 'uMode', 'uPrev', 'uMix'].map((k) => [k, gl.getUniformLocation(pr, k)]));
  box.append(canvas);
  let mode = 0, prev = 0, mix = 1, on = false, near = false, raf = 0, last = 0, time = 40, lost = false;
  const size = () => { const w = Math.max(2, Math.round(box.clientWidth * 0.6)), h = Math.max(2, Math.round(box.clientHeight * 0.6)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); } };
  const draw = () => { gl.uniform2f(U.uR, canvas.width, canvas.height); gl.uniform1f(U.uT, time); gl.uniform1f(U.uMode, mode); gl.uniform1f(U.uPrev, prev); gl.uniform1f(U.uMix, mix); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function frame(ms) {
    raf = 0;
    if (!on || !near || lost) return;
    raf = requestAnimationFrame(frame);
    if (ms - last < 30) return; // basta con 30 cuadros: es luz que se mueve despacio
    const dt = Math.min(0.1, (ms - last) / 1000); last = ms; time += dt; mix = Math.min(1, mix + dt / 0.9);
    size(); draw();
  }
  const run = () => { if (still) { mix = 1; size(); draw(); return; } if (!raf && on && near && !lost) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (on) run(); }, { rootMargin: '100px' }).observe(box);
  if (still) new ResizeObserver(() => on && run()).observe(box);
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.remove(); });
  return {
    show(name) { prev = on ? mode : MODE[name]; mode = MODE[name]; mix = on ? 0 : 1; on = true; run(); },
    hide() { on = false; },
  };
}
