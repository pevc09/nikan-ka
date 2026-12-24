// Lo que pasa al tocar una esfera: ondas y burbujas en el agua, chispas y hogueras en el fuego, flores en la tierra.
import * as THREE from 'three';
import { TONE } from './orb-shaders.js?v=9';

export const SLOTS = 8;
const LIFE = 11; // segundos que vive una flor

/** Dónde y cuándo se tocó. Los mismos valores los leen la esfera, su mundo y el pasto. */
export const makeTouch = () => ({
  uTch: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, -99)) }, // los últimos toques: punto y hora
  uLast: { value: new THREE.Vector4(0, 0, 0, -99) },                                      // el último toque firme
  uPt: { value: new THREE.Vector3(0, 0, 1) }, uHover: { value: 0 },                       // el dedo o el cursor, mientras está encima
  uTap: { value: new THREE.Vector3(0.5, 0.5, -99) },                                      // el toque en pantalla, desde dentro
});

const PREMUL = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** Puñado de partículas que salta de cada toque. `outer`: se dibuja encima de la esfera; si no, dentro de su mundo. */
export function burst(el, uniforms, { outer = false, lite = false } = {}) {
  const M = Math.round({ water: 26, fire: 34, earth: 26 }[el] * (lite ? 0.7 : 1)), N = M * SLOTS, seed = new Float32Array(N * 3), slot = new Float32Array(N);
  for (let i = 0; i < N; i++) { const h = (k) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x); }; seed.set([h(12.9898), h(78.233), h(39.425)], i * 3); slot[i] = i % SLOTS; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aI', new THREE.BufferAttribute(slot, 1));
  const crumbs = el === 'earth' && outer;
  const MOVE = crumbs // terrones que se desprenden
    ? 'p = T.xyz * 1.01 + (n * 0.28 + dir * 0.34) * a + vec3(0.0, 0.42, 0.0) * a - vec3(0.0, 1.5, 0.0) * a * a; sz = 0.010 + 0.022 * s.x * s.x; vA = smoothstep(1.0, 0.75, a); vC = mix(vec3(0.05, 0.028, 0.014), vec3(0.23, 0.135, 0.07), s.y);'
    : {
      water: 'float w = uWide > 0.5 ? 1.0 : 0.84; p = T.xyz * w + dir * 0.13 * (1.0 - exp(-a * 5.0)); p.y += a * (0.14 + 0.26 * s.x); p.x += sin(a * 7.0 + s.y * 30.0) * 0.014; if (uWide < 0.5) p *= min(1.0, 0.92 / length(p)); sz = 0.008 + 0.024 * s.z * s.z; vA = smoothstep(0.0, 0.06, a) * smoothstep(2.4, 1.6, a + s.y * 0.7);',
      fire: 'float q = 1.0 - exp(-a * 2.6); p = T.xyz + (dir * 0.30 + n * 0.16) * q + vec3(0.0, 0.30, 0.0) * a * (0.5 + s.x); p.x += sin(a * 8.0 + s.y * 30.0) * 0.03 * a; sz = 0.007 + 0.013 * s.z; vA = smoothstep(1.7, 0.2, a + s.y * 0.6) * (0.7 + 0.3 * sin(a * 40.0 + s.x * 30.0)); vC = mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.78, 0.34), vA);',
      earth: 'p = T.xyz + dir * 0.26 * (1.0 - exp(-a * 2.2)) + vec3(0.0, 0.07, 0.0) * a; p.x += sin(a * 2.0 + s.y * 30.0) * 0.03; sz = 0.006 + 0.010 * s.z; vA = smoothstep(0.0, 0.2, a) * smoothstep(3.0, 1.2, a + s.y); vC = vec3(1.0, 0.80, 0.42);',
    }[el];
  const DRAW = crumbs
    ? 'float r = length(q) * 2.0; if (r > 0.9 + 0.1 * sin(atan(q.y, q.x) * 5.0) || vA < 0.05) discard; gl_FragColor = vec4(toScreen(vC * (1.1 - 1.5 * q.y - 0.5 * q.x)) * vA, vA);'
    : {
      water: 'float r = length(q) * 2.0; if (r > 1.0) discard; float e = smoothstep(0.6, 0.95, r) * 0.75 + smoothstep(0.3, 0.05, length(q - vec2(-0.16, -0.18))) * 1.3; gl_FragColor = vec4(vec3(0.6, 0.95, 0.95) * e * vA, 0.0);',
      fire: 'float r = 1.0 - min(length(q) * 2.0, 1.0); vec3 c = vC * r * r * vA * 3.6; OUT',
      earth: 'float r = 1.0 - min(length(q) * 2.0, 1.0); vec3 c = vC * r * r * vA * 1.5; OUT',
    }[el].replace('OUT', outer ? 'c = min(c, 1.0); gl_FragColor = vec4(c, max(c.r, c.g));' : 'gl_FragColor = vec4(c, 0.0);');
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, ...PREMUL, depthWrite: false, depthTest: !outer,
    vertexShader: `attribute float aI; uniform vec4 uTch[${SLOTS}]; uniform float uTime, uPx${outer ? '' : ', uWide'}; varying float vA; varying vec3 vC;
      void main(){ vec4 T = uTch[int(aI + 0.5)]; float a = uTime - T.w, sz = 0.0; vA = 0.0; vC = vec3(1.0); vec3 s = position, p = T.xyz, n = normalize(T.xyz + 1e-4);
        float z = s.x * 2.0 - 1.0, h = s.y * 6.2832; vec3 dir = vec3(cos(h) * sqrt(1.0 - z * z), sin(h) * sqrt(1.0 - z * z), z) * (0.4 + 0.6 * s.z);
        if (a >= 0.0 && a < 3.2) { ${MOVE} }
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
        ${outer ? 'vec2 e = abs(gl_Position.xy / gl_Position.w); vA *= smoothstep(1.0, 0.88, max(e.x, e.y));' : ''}
        gl_PointSize = vA <= 0.0 ? 0.0 : ${outer ? 'max(sz / uPx, 1.5)' : 'max(sz * uPx / -v.z, 1.5)'}; if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying float vA; varying vec3 vC; ${crumbs ? TONE : ''} void main(){ vec2 q = gl_PointCoord - 0.5; ${DRAW} }` }));
  m.frustumCulled = false; m.renderOrder = 7;
  return m;
}

/** Flores que brotan donde se toca, se abren y al rato se cierran. */
export function flowers(uniforms, { outer = false, lite = false } = {}) {
  const N = lite ? 36 : 60, P = [], K = [], I = [], put = (x, y, z, k) => { P.push(x, y, z); K.push(k); return K.length - 1; };
  for (let i = 0; i <= 4; i++) { put(-1, i / 4, 0, 0); put(1, i / 4, 0, 0); if (i) { const a = i * 2; I.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
  for (let l = 0; l < 2; l++) for (let k = 0; k < 7; k++) { // dos coronas de pétalos
    const a = ((k + l * 0.5) / 7) * Math.PI * 2, s = K.length;
    for (let i = 0; i <= 4; i++) for (let j = -1; j <= 1; j++) put(a, i / 4, j, 1 + l);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const q = s + i * 3 + j; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  }
  { const c = put(0, 0, 0, 3); for (let k = 0; k <= 8; k++) put((k / 8) * Math.PI * 2, 1, 0, 3); for (let k = 0; k < 8; k++) I.push(c, c + 1 + k, c + 2 + k); }
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(N * 4), up = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) at[i * 4 + 3] = -99;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  const aO = new THREE.InstancedBufferAttribute(at, 4), aN = new THREE.InstancedBufferAttribute(up, 4);
  g.setAttribute('aO', aO); g.setAttribute('aN', aN); g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, ...(outer ? PREMUL : {}),
    vertexShader: `attribute float aK; attribute vec4 aO, aN; uniform float uTime; varying vec3 vW, vC; varying float vS;
      void main(){ float a = uTime - aO.w, s = aN.w, live = step(0.0, a) * step(a, ${LIFE.toFixed(1)}); vec3 n = normalize(aN.xyz), T = normalize(cross(n, vec3(0.31, 0.2, 0.9))), B = cross(n, T);
        float shut = smoothstep(${(LIFE - 1.4).toFixed(1)}, ${LIFE.toFixed(1)}, a), grow = (1.0 - exp(-a * 4.2) * cos(a * 7.5)) * (1.0 - shut), open = smoothstep(0.25, 1.0, a) * (1.0 - shut);
        float f1 = fract(s * 7.31), f2 = fract(s * 13.7), f3 = fract(s * 29.3), h = (0.075 + 0.075 * f1) * grow * live, R = (0.034 + 0.018 * f2) * min(grow, 1.1) * live;
        vec3 lean = (T * (f1 - 0.5) + B * (f3 - 0.5)) * 0.7 + T * 0.10 * sin(uTime * 1.6 + s * 40.0), tip = n * h + lean * h, head = normalize(n + lean * 0.8${outer ? ' + vec3(0.0, 0.1, 0.55)' : ' + vec3(0.0, 0.0, 0.35)'}), p;
        vec3 X = normalize(cross(head, vec3(0.31, 0.2, 0.9))), Y = cross(head, X), tone = f3 < 0.34 ? vec3(0.80, 0.17, 0.008) : f3 < 0.62 ? vec3(0.50, 0.035, 0.13) : f3 < 0.84 ? vec3(0.86, 0.74, 0.50) : vec3(0.27, 0.15, 0.42);
        if (aK < 0.5) { float y = position.y; vec3 c = n * h * y + lean * h * y * y; p = c + normalize(cross(n + lean, cameraPosition - aO.xyz)) * position.x * 0.0042 * live * (1.2 - 0.4 * y); vC = mix(vec3(0.05, 0.10, 0.02), vec3(0.16, 0.26, 0.05), y); }
        else if (aK < 2.5) { float l = aK - 1.0, u = position.y, th = position.x + s * 6.0; vec3 rad = cos(th) * X + sin(th) * Y, tn = cross(head, rad);
          float e = mix(0.12, 1.32 - 0.5 * l, open) + u * 0.35 * open, w = 0.40 * pow(max(sin(3.1416 * min(0.08 + u * 0.88, 1.0)), 0.0), 0.7);
          p = tip + ((rad * sin(e) + head * cos(e)) * u + tn * position.z * w + head * position.z * position.z * 0.07) * R * (1.0 - 0.32 * l);
          vC = tone * mix(0.45, 1.1, u) * (0.88 + 0.12 * abs(position.z)) * (1.0 - 0.12 * l); }
        else { p = tip + (head * (0.22 - 0.14 * position.y) + (cos(position.x) * X + sin(position.x) * Y) * position.y * 0.20) * R; vC = mix(vec3(0.62, 0.36, 0.04), vec3(0.20, 0.09, 0.02), position.y); }
        vS = smoothstep(0.0, 0.05, h); vW = aO.xyz + p; gl_Position = live > 0.5 ? projectionMatrix * viewMatrix * vec4(vW, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec3 vW, vC; varying float vS; ${outer ? `uniform vec3 uCam; uniform float uFade; ${TONE}` : ''}
      void main(){ ${outer ? 'vec3 rd = normalize(vW - uCam); float tb = -dot(uCam, rd); if (distance(vW, uCam) > tb && length(uCam + rd * tb) < 0.985) discard;' : ''}
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), L = normalize(${outer ? 'vec3(-0.45, 0.8, 0.62)' : 'vec3(1.1, 2.3, 1.5)'}); float d = abs(dot(N, L));
        vec3 c = vC * (vec3(1.0, 0.92, 0.76) * (0.35 + 1.25 * d) + vec3(0.14, 0.17, 0.18));
        gl_FragColor = ${outer ? 'vec4(toScreen(c) * uFade, uFade)' : 'vec4(c, 1.0)'}; }` }));
  m.frustumCulled = false; m.renderOrder = outer ? 2 : 1;
  let next = 0, born = -99;
  return {
    mesh: m,
    plant(p, n, t) { const i = next++ % N; aO.setXYZW(i, p.x, p.y, p.z, t); aN.setXYZW(i, n.x, n.y, n.z, Math.random()); aO.needsUpdate = aN.needsUpdate = true; born = Math.max(born, t); },
    /** Sin flores vivas no se dibuja nada. */
    tick(t) { m.visible = t - born < LIFE; },
  };
}
