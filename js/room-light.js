// La luz de los tres cuartos: un solo programa WebGL2 que vuelve a iluminar la fotografía de cada casa.
//  · El volumen del cuarto (muros, cama, muebles) sale de assets/tex/cuarto-*.webp, medido con herramientas/cuartos.mjs.
//  · Las lámparas de la foto alumbran de verdad: la luz cae con la distancia y según hacia dónde mira cada superficie.
//  · Cada elemento es una luz que entra al cuarto: farol calado (Fuego), sombra de bambú (Tierra), reflejo de alberca (Agua).

/** Medidas de cada foto (las imprime cuartos.mjs): distancia focal, arriba, ejes de los muros y lámparas [u, v, radio] [x, y, z]. */
export const ROOMS = {
  'fuego-bed': { f: 0.5131, up: [-0.0117, 0.9974, -0.0705], e1: [-0.6751, 0.0441, 0.7364], focus: [0.60, 0.50], lamps: [[[0.9421, 0.5043, 0.0243], [1.476, 0.014, 2.668]], [[0.4287, 0.5129, 0.0129], [-0.491, 0.155, 6.355]]] },
  'tierra-bed': { f: 0.8631, up: [-0.0025, 0.997, -0.0777], e1: [-0.8513, 0.0386, 0.5232], focus: [0.62, 0.52], lamps: [[[0.5212, 0.5913, 0.0257], [0.098, 0.559, 5.248]], [[0.9304, 0.5913, 0.0415], [2.57, 0.399, 3.735]]] },
  'agua-bed2': { f: 0.8916, up: [0.001, 0.9701, -0.2425], e1: [0.8529, 0.1258, 0.5067], focus: [0.42, 0.62], lamps: [[[0.1943, 0.7524, 0.0236], [-2.543, 1.412, 4.973]], [[0.4714, 0.7471, 0.0193], [-0.228, 1.764, 6.353]], [[0.0957, 0.7792, 0.1029], [-2.815, 1.257, 3.982]]] },
};
/** Una foto que no conocemos (cambiada desde el panel) se ilumina de frente, sin lámparas. */
const PLAIN = { f: 0.9, up: [0, 1, 0], e1: [1, 0, 0], focus: [0.5, 0.5], lamps: [] };
export const KIND = { fire: 0, earth: 1, water: 2 };
export const RINGS = 4;

const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
out vec4 color;
uniform sampler2D uPhoto, uGeo, uLeaf;
uniform vec4 uBox;                 // dónde cae la foto en el lienzo: x, y, ancho, alto (en píxeles, origen abajo)
uniform vec2 uFocus, uSway;        // hacia dónde avanza la cámara y cuánto se asoma
uniform vec3 uUp, uE1, uLampP[3], uLampS[3], uRing[${RINGS}];
uniform vec4 uHand;                // luz en la mano: posición en la foto y fuerza
uniform float uRatio, uF, uTime, uLit, uDay, uPush, uSoft, uTurn, uGust, uBig;
uniform int uKind, uLamps;

const vec3 WARM = vec3(1.0, 0.56, 0.24), AMBER = vec3(1.0, 0.47, 0.15);
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 geo(vec2 s){ return textureLod(uGeo, vec2(clamp(s.x, 0.004, 0.996) * 0.5, s.y), 0.0).rgb; }
vec3 normalAt(vec2 s){ return normalize(textureLod(uGeo, vec2(0.5 + clamp(s.x, 0.004, 0.996) * 0.5, s.y), 0.0).rgb * 2.0 - 1.0); }
vec3 place(vec2 s, float near){ return vec3((s.x - 0.5) * uRatio / uF, (s.y - 0.5) / uF, 1.0) / near; }

/** Reflejo de una alberca: redes de luz que se juntan y se separan. */
float ripple(vec2 q, float t){
  vec2 p = mod(q * 6.2832, 6.2832) - 250.0, i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) { float k = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + k) / 0.005), p.y / (cos(i.y + k) / 0.005))); }
  return min(pow(abs(1.17 - pow(c / 4.0, 1.4)), 8.0), 1.6);
}
/** Farol de hojalata calada: estrellas de ocho puntas y puntitos, vistos desde su vela. */
float lantern(vec3 d, float turn, float blur){
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z) + turn, lit = 0.0;
  vec2 g = vec2(az * 20.0 / 6.2832, el * 3.5), c = floor(g), q = fract(g) - 0.5; float odd = mod(c.x + c.y, 2.0);
  q.x *= max(cos(el), 0.25) * 1.1; 
  float r = length(q), a = atan(q.y, q.x), k8 = abs(fract(a * 8.0 / 6.2832 + 0.5) - 0.5) * 2.0, big = 1.0 - abs(fract(a * 4.0 / 6.2832 + 0.5) - 0.5) * 2.0, star = mix(0.40 - 0.10 * step(0.5, big) , 0.10, pow(k8, 0.55));
  lit = odd < 0.5 ? 1.0 - smoothstep(star - blur, star + blur, r) : 0.0;
  if (odd > 0.5) { float ring = abs(r - 0.25), k = fract(a * 8.0 / 6.2832) - 0.5; lit = 0.85 - 0.85 * smoothstep(0.012, 0.012 + blur * 1.5, length(vec2(ring, k * 0.196))); }
  return lit * smoothstep(1.0, 0.62, abs(el)) * (0.72 + 0.28 * hash(c + 3.0));
}

void main(){
  vec2 px = gl_FragCoord.xy, p = (px - uBox.xy) / uBox.zw, s = p;
  // La cámara avanza y se asoma: lo cercano se mueve más que lo lejano.
  for (int i = 0; i < 5; i++) { float n = 0.25 + (min(textureLod(uGeo, vec2(clamp(s.x, 0.05, 0.95) * 0.5, s.y), 4.6).r * 0.9, 0.55) - 0.25) * mix(0.55, 0.20, smoothstep(0.2, 0.8, uPush)); s = uFocus + (p - uFocus) * (1.0 - uPush * n) + uSway * (n - 0.22); }
  s = clamp(s, 0.001, 0.999);
  vec3 g = geo(s); float near = max(g.r * 0.9, 0.05); vec3 N = normalAt(s), P = place(s, near);
  // El follaje de la ventana y las telas respiran.
  s += g.g * vec2(sin(uTime * 0.8 + s.y * 17.0) + 0.6 * sin(uTime * 1.7 + s.x * 40.0), cos(uTime * 0.7 + s.x * 23.0)) * 0.0011 * (1.0 + uGust);
  s.x += g.b * sin(uTime * 0.55 + s.y * 7.0 + s.x * 20.0) * 0.0034 * (1.0 + uGust * 0.6);
  vec3 A;
  if (uSoft > 0.01) { A = vec3(0.0); float R = uSoft * 0.016, j = hash(px) * 6.2832; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996 + j, r = sqrt((float(i) + 0.5) / 14.0) * R; A += textureLod(uPhoto, s + vec2(cos(a) / uRatio, sin(a)) * r, uSoft * 2.0).rgb; } A /= 14.0; }
  else A = texture(uPhoto, s).rgb;

  // ── de noche: luna por la ventana y las lámparas de la propia foto ──
  float pane = g.g * smoothstep(0.0, 0.10, A.g + 0.05);
  vec3 E = mix(vec3(0.060, 0.098, 0.118) * (1.0 + 0.55 * uLit), vec3(0.13, 0.36, 0.41), pane), glow = vec3(0.0);
  float power = 0.34 + 0.80 * uLit, lum = dot(A, vec3(0.3, 0.59, 0.11));
  for (int i = 0; i < 3; i++) { if (i >= uLamps) break;
    vec3 L = uLampP[i] - P; float d = length(L), breath = 1.0 + 0.03 * sin(uTime * (1.1 + float(i) * 0.3) + float(i) * 2.0);
    vec2 h = (s - uLampS[i].xy) * vec2(uRatio, 1.0) / uLampS[i].z;
    float close = 1.0 + 0.8 * uHand.w * exp(-dot(uHand.xyz - uLampP[i], uHand.xyz - uLampP[i]) * 2.5);
    E += WARM * power * breath * close * (0.28 + 0.72 * max(dot(N, L / d), 0.0)) * 1.75 / (0.42 + d * d * 0.62) * (1.0 - g.g * 0.8);
    float shade = exp(-dot(h, h) * 0.9);
    if (uKind == 2 && i == 2) close *= 0.62;
    glow += vec3(1.0, 0.66, 0.34) * power * close * (shade * lum * 1.5 + 0.085 * exp(-length(h) * 0.62));
  }
  if (uLamps == 0) E += WARM * power * 0.9 * exp(-dot(p - 0.5, p - 0.5) * 3.0);

  // ── el elemento, como luz ──
  vec3 side = normalize(cross(uUp, vec3(0.0, 0.0, 1.0)));
  if (uKind == 0) {
    vec3 src = side * 0.15 + uUp * 0.75 + vec3(0.0, 0.0, 1.55), D = P - src; float d = length(D);
    vec3 dir = D / d; float flick = 1.0 + 0.05 * sin(uTime * 2.3) * sin(uTime * 1.31 + 1.0);
    float a = lantern(vec3(dot(dir, side), dot(dir, uUp), dir.z), uTurn, 0.058 + 0.03 * uSoft);
    E += AMBER * flick * (0.55 + 0.85 * uLit) * (0.35 + 0.65 * max(dot(N, -dir), 0.0)) * (a * 3.1 + 0.14) / (0.7 + d * d * 0.13) * (1.0 - g.g);
  } else if (uKind == 1) {
    vec3 L = normalize(side * -0.62 + uUp * 0.42 + vec3(0.0, 0.0, -0.72)), tx = normalize(cross(uUp, L)), ty = cross(L, tx);
    vec2 q = vec2(dot(P, tx), dot(P, ty)); float sw = (1.0 + 1.6 * uGust);
    vec2 w1 = vec2(sin(uTime * 0.42 + q.y * 0.7), 0.4 * sin(uTime * 0.31 + q.x * 0.6)) * 0.055 * sw, w2 = vec2(sin(uTime * 0.29 + q.y * 0.5 + 2.0), 0.3 * cos(uTime * 0.37)) * 0.10 * sw;
    float lf = textureLod(uLeaf, q * 0.235 + w1 * 0.4 + 0.1, 1.6 + uSoft).r * mix(1.0, textureLod(uLeaf, q.yx * vec2(0.13, -0.13) + w2 * 0.3 + 0.4, 3.6).r, 0.75);
    E += vec3(1.0, 0.66, 0.32) * (0.42 + 0.78 * uLit) * max(dot(N, L), 0.0) * smoothstep(0.12, 0.85, lf) * 1.75 * (1.0 - g.g);
  } else {
    vec3 src = side * -2.6 - uUp * 1.7 + vec3(0.0, 0.0, 2.2), D = src - P; float d = length(D); vec3 L = D / d, tx = normalize(cross(uUp, L));
    vec2 q = vec2(dot(P, uE1) + P.z * 0.35, dot(P, uUp) - dot(P, cross(uE1, uUp)) * 0.5) * 0.46;
    float bump = 0.0; for (int i = 0; i < ${RINGS}; i++) { float age = uTime - uRing[i].z, r = length((s - uRing[i].xy) * vec2(uRatio, 1.0)), f = age * 0.16; bump += exp(-pow((r - f) * 26.0, 2.0)) * exp(-age * 1.1) * step(0.0, age); }
    q += normalize(s - 0.5 + 1e-4) * bump * 0.05;
    float c = ripple(q + vec2(uTime * 0.006, 0.0), uTime * 0.36) * 0.62 + ripple(q * 0.61 + 0.3, uTime * 0.28 + 9.0) * 0.38;
    E += vec3(0.42, 0.88, 0.94) * (0.50 + 0.85 * uLit) * (0.45 + 0.55 * max(dot(N, L), 0.0)) * (c * 4.6 + bump * 0.9 + 0.04) * (1.0 - g.g * 0.6);
  }
  // ── la luz en la mano ──
  if (uHand.w > 0.002) { vec3 L = uHand.xyz - P; float d2 = dot(L, L); vec3 tint = uKind == 2 ? vec3(0.62, 0.92, 0.92) : uKind == 1 ? vec3(1.0, 0.72, 0.40) : WARM; E += tint * uHand.w * (0.25 + 0.75 * max(dot(N, L) / sqrt(d2), 0.0)) * 0.62 / (0.16 + d2 * 0.95); }

  vec3 night = A * E + glow;
  night = 1.0 - exp(-night * 1.55);
  vec3 lin = mix(night, A * mix(vec3(1.0), vec3(1.05, 1.0, 0.95), 1.0 - uDay), uDay);
  lin *= 1.0 - 0.32 * (1.0 - uDay) * (1.0 - uBig) * smoothstep(0.35, 0.95, length((p - 0.5) * 1.25));
  vec3 c = mix(lin * 12.92, 1.055 * pow(max(lin, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lin));
  color = vec4(c + (hash(px + fract(uTime)) - 0.5) / 160.0, 1.0);
}`;

/** Sombra de bambú que se repite sin costura: cañas con sus hojas en abanico. */
function bamboo() {
  const S = 512, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), x = c.getContext('2d');
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.fillStyle = x.strokeStyle = '#000';
  const tile = (f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { x.save(); x.translate(dx, dy); f(); x.restore(); } };
  const leaf = (px, py, a, l) => tile(() => { x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * 0.22, -l * 0.10, l * 0.62, -l * 0.075, l, l * 0.03); x.bezierCurveTo(l * 0.58, l * 0.075, l * 0.2, l * 0.07, 0, 0); x.fill(); });
  for (let i = 0; i < 4; i++) {
    const bx = (i + 0.2 + R() * 0.5) * S / 4, lean = 0; tile(() => { x.lineWidth = 5 + R() * 0.01; x.beginPath(); x.moveTo(bx, 0); x.lineTo(bx + lean, S); x.stroke(); });
    for (let k = 0; k < 6; k++) { const y = (k + R() * 0.7) * S / 6, dir = k % 2 ? 1 : -1, tx = bx + dir * (18 + R() * 34), ty = y + 14 + R() * 16; tile(() => { x.lineWidth = 1.6; x.beginPath(); x.moveTo(bx, y); x.lineTo(tx, ty); x.stroke(); }); const n = 4 + Math.floor(R() * 3); for (let j = 0; j < n; j++) leaf(tx, ty, Math.PI / 2 - dir * (0.95 - j * 0.42 + R() * 0.22), 58 + R() * 46); }
  }
  return c;
}

export function createLight(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('Sin WebGL2');
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(), parts = [make(gl.VERTEX_SHADER, VS), make(gl.FRAGMENT_SHADER, FS)];
  parts.forEach((s) => gl.attachShader(prog, s)); gl.linkProgram(prog);
  const par = gl.getExtension('KHR_parallel_shader_compile'), aniso = gl.getExtension('EXT_texture_filter_anisotropic'), U = {};
  /** Espera a que el programa esté listo sin congelar la página. */
  const ready = (async () => {
    while (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16));
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(parts.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(prog));
    gl.bindVertexArray(gl.createVertexArray()); gl.useProgram(prog);
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(prog, i); U[a.name.replace('[0]', '')] = gl.getUniformLocation(prog, a.name); }
    ['uPhoto', 'uGeo', 'uLeaf'].forEach((n, i) => gl.uniform1i(U[n], i));
  })();
  const texture = (src, { srgb = false, mips = false, wrap = gl.CLAMP_TO_EDGE } = {}) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const f = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA;
    if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, f, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  let leaf = null;
  const flatGeo = new Uint8Array([72, 0, 0, 255, 128, 128, 0, 255]);

  return {
    gl, ready,
    /** Prepara un cuarto: su foto, su volumen y sus lámparas. `probe` responde qué punto del cuarto hay bajo un punto de la foto. */
    async room(img, name) {
      const m = ROOMS[name] || PLAIN, ratio = img.naturalWidth / img.naturalHeight;
      let geo = null, probe = () => ({ near: 0.28, n: [0, 0, -1] });
      if (ROOMS[name]) {
        geo = new Image(); geo.src = `assets/tex/cuarto-${name}.webp?v=11`; await geo.decode();
        const c = Object.assign(document.createElement('canvas'), { width: geo.naturalWidth, height: geo.naturalHeight }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(geo, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, w = c.width / 2, h = c.height;
        probe = (u, v) => { const i = Math.min(w - 1, Math.max(0, Math.floor(u * w))), j = Math.min(h - 1, Math.max(0, Math.floor((1 - v) * h))), a = (j * c.width + i) * 4, b = a + w * 4; return { near: Math.max(d[a] / 255 * 0.9, 0.05), n: [0, 1, 2].map((k) => d[b + k] / 127.5 - 1) }; };
      }
      const photo = await createImageBitmap(img, { imageOrientation: 'flipY' }).catch(() => null);
      return {
        ratio, m, photo: photo ? (() => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); const t = texture(photo, { srgb: true, mips: true }); photo.close(); return t; })() : texture(img, { srgb: true, mips: true }),
        geo: texture(geo || flatGeo, { mips: !!geo }),
        /** Posición en metros de un punto de la foto, un poco despegada de la superficie. */
        at(u, v, off = 0.5) { const { near, n } = probe(u, v); return [(u - 0.5) * ratio / m.f / near + n[0] * off, (v - 0.5) / m.f / near + n[1] * off, 1 / near + n[2] * off]; },
      };
    },
    draw(r, kind, w, h, box, s) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      leaf ||= texture(bamboo(), { mips: true, wrap: gl.REPEAT });
      gl.viewport(0, 0, w, h);
      [r.photo, r.geo, leaf].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
      gl.uniform4f(U.uBox, ...box); gl.uniform2f(U.uFocus, ...r.m.focus); gl.uniform2f(U.uSway, s.x || 0, s.y || 0);
      gl.uniform3f(U.uUp, ...r.m.up); gl.uniform3f(U.uE1, ...r.m.e1); gl.uniform1i(U.uKind, KIND[kind] ?? 0); gl.uniform1i(U.uLamps, r.m.lamps.length);
      if (r.m.lamps.length) { const pad = [0, 1, 2].map((i) => r.m.lamps[i] || r.m.lamps[0]); gl.uniform3fv(U.uLampS, pad.flatMap((l) => l[0])); gl.uniform3fv(U.uLampP, pad.flatMap((l) => l[1])); }
      gl.uniform4f(U.uHand, ...(s.hand || [0, 0, 1]), s.glow || 0); gl.uniform3fv(U.uRing, s.rings);
      const f = { uRatio: r.ratio, uF: r.m.f, uTime: s.time, uLit: s.lit, uDay: s.day || 0, uPush: s.push, uSoft: s.soft || 0, uTurn: s.turn || 0, uGust: s.gust || 0, uBig: s.big || 0 };
      for (const k in f) gl.uniform1f(U[k], f[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
