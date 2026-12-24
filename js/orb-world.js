// Lo que vive en cada globo: la casa (modelada en 3D Builds a partir de las fotos) en su jardín, decorada con su elemento.
// Fuego: velas, luces colgantes y atardecer. Agua: un espejo de agua con lirios. Tierra: bambú, macetas de barro y sol de la tarde.
import * as THREE from 'three';
import { NOISE, TONE, LIP, POND } from './orb-shaders.js?v=10';
import { burst, flowers } from './orb-touch.js?v=10';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FLOOR = -0.43, POOL = FLOOR - 0.012;
export const TURN = 0.64; // giro de la casa: la esquina que se reconoce en su foto queda al frente
const HC = Math.cos(TURN), HS = Math.sin(TURN);
/** Azar con semilla: cada visita encuentra el mismo jardín. */
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Cada parte de la casa con su textura: [imagen, escala, tinte, rugosidad, relieve, metal]
const COMMON = {
  wood: ['madera', 3.2, 0xffffff, 0.75, 0.5], beam: ['madera', 4, 0x8d6f5c, 0.8, 0.5], tile: ['teja', 2.4, 0xffffff, 0.85, 0.6], metal: [null, 1, 0x1d2022, 0.45, 0, 0.6],
  cantera: ['cal', 5, 0xa9917e, 0.95, 0.9], clay: ['teja', 3, 0xe9b48e, 0.8, 0.4], floor: ['barro', 2.6, 0xffffff, 0.7, 0.4], bark: ['corteza', 2.2, 0xb9aea2, 0.95, 1.2], stone: ['piedra', 2.5, 0xffffff, 0.9, 1.1],
};
const HOUSE = {
  fire: { ...COMMON, stucco: ['cal', 1.7, 0xffffff, 0.92, 0.35] },
  earth: { ...COMMON, stucco: ['adobe', 1.3, 0xffffff, 0.95, 0.8], clay: ['cal', 3, 0x24407c, 0.95, 0.3] }, // «clay» aquí es la colcha azul
  water: { ...COMMON, stucco: ['panel', 2.1, 0xffffff, 0.8, 0.4], floor: ['madera', 3, 0xd8a27c, 0.7, 0.4] },
};
const LOOK = {
  fire: { fog: 0x2c1414, k: 0.10, hemi: [0xa98cae, 0x6b3a26, 0.72], sun: [0xffa878, 1.25, V(-1.7, 1.25, 1.5)] }, // la hora en que se prenden las velas
  water: { fog: 0x1d4a50, k: 0.08, hemi: [0x9fd0d6, 0x31483f, 1.15], sun: [0xd8f0ee, 1.75, V(-1.1, 2.2, 1.7)] },   // hora azul, con las ventanas ya encendidas
  earth: { fog: 0x4a3a1c, k: 0.08, hemi: [0xd9cfa4, 0x4a3820, 0.90], sun: [0xffcf90, 3.0, V(1.6, 1.5, 1.5)] },    // sol de la tarde
};

export async function loadKit() {
  const tl = new THREE.TextureLoader(), cache = {};
  const tex = (n) => (cache[n] ||= Object.assign(tl.load(`assets/tex/${n}.webp`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }));
  const M = 256, m = (a) => ((a % M) + M) % M, data = new Uint8Array(M * M * 4), r = dice(7), base = Float32Array.from({ length: M * M }, () => r() * 255);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4; data[i] = base[y * M + x]; data[i + 1] = base[m(y - 17) * M + m(x - 37)]; data[i + 3] = 255; }
  const noise = new THREE.DataTexture(data, M, M);
  Object.assign(noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  // Una foto del jardín, desenfocada, es el fondo de cada globo y lo que se refleja en el vidrio.
  const garden = await tl.loadAsync('assets/tex/jardin.webp?v=10');
  Object.assign(garden, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  return { tex, noise, garden };
}

/** Lee una casita empaquetada por herramientas/casitas.mjs: posiciones de 16 bits e índices, por material. */
async function loadHouse(id) {
  const res = await fetch(`assets/models/${id}.bin?v=10`);
  if (!res.ok) throw new Error(`Modelo ${id}: ${res.status}`);
  const buf = await res.arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const at = 4 + n;
  return head.slots.map((s) => {
    const q = new Uint16Array(buf, at + s.p, s.v * 3), pos = new Float32Array(s.v * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = head.min[i % 3] + (q[i] / 65535) * head.size[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + s.i, s.t * 3), 1));
    g.computeVertexNormals();
    return [s.n, g];
  });
}

/** Un koi mirando a +x: perfil de pez, dorsal, pectorales y cola partida. uv = (largo, alto). */
function fishShape() {
  const P = [], T = [], I = [], put = (x, y, z, u, v) => { P.push(x, y, z); T.push(u, v); return P.length / 3 - 1; }, NX = 18, NA = 12;
  const prof = (u) => 0.30 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, u * 0.94 + 0.03), 0.62)), 0.8) + 0.035;
  for (let i = 0; i <= NX; i++) { const u = i / NX, r = i === 0 ? 0.05 : prof(u); for (let k = 0; k <= NA; k++) { const a = (k / NA) * Math.PI * 2; put(1 - u * 1.75, Math.cos(a) * r, Math.sin(a) * r * 0.68, u, Math.cos(a) * 0.5 + 0.5); } }
  for (let i = 0; i < NX; i++) for (let k = 0; k < NA; k++) { const a = i * (NA + 1) + k, b = a + NA + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const fin = (pts) => { const o = pts.map((p) => put(p[0], p[1], p[2], 0.9, 0.62)); for (let i = 1; i < o.length - 1; i++) I.push(o[0], o[i], o[i + 1]); };
  fin([[-0.70, 0, 0], [-0.95, 0.16, 0], [-1.42, 0.40, 0], [-1.28, 0.12, 0], [-1.12, 0, 0]]); fin([[-0.70, 0, 0], [-1.12, 0, 0], [-1.26, -0.12, 0], [-1.38, -0.36, 0], [-0.95, -0.15, 0]]);
  fin([[0.35, 0.28, 0], [0.12, 0.50, 0], [-0.35, 0.40, 0], [-0.40, 0.18, 0]]);
  for (const s of [-1, 1]) fin([[0.48, -0.12, s * 0.17], [0.30, -0.16, s * 0.48], [0.08, -0.22, s * 0.46], [0.24, -0.16, s * 0.17]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}


/** Una maceta torneada: panza, cuello y borde. uv.y = altura. */
const potShape = () => new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.62, 0.18], [0.72, 0.45], [0.66, 0.72], [0.56, 0.86], [0.66, 0.92], [0.67, 1], [0.56, 1], [0.52, 0.88], [0, 0.86]].map((p) => new THREE.Vector2(...p)), 20);
/** Un loto abierto: tres coronas de pétalos. uv.y = del centro a la punta. */
function lotusShape() {
  const P = [], T = [], I = [];
  [[8, 0.35, 1.0], [8, 0.80, 0.86], [6, 1.20, 0.62]].forEach(([n, up, len], l) => { for (let k = 0; k < n; k++) {
    const a = ((k + l * 0.5) / n) * Math.PI * 2, s = P.length / 3;
    for (let i = 0; i <= 4; i++) for (let j = -1; j <= 1; j++) { const u = i / 4, w = 0.26 * Math.pow(Math.sin(Math.PI * Math.min(0.06 + u * 0.92, 1)), 0.75) * j, e = up + u * 0.45, r = 0.06 + u * len * Math.cos(e), y = u * len * Math.sin(e) + 0.07 * j * j * len; P.push(Math.cos(a) * r - Math.sin(a) * w * len, y, Math.sin(a) * r + Math.cos(a) * w * len); T.push(j * 0.5 + 0.5, u); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const q = s + i * 3 + j; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export async function buildWorld(el, id, kit, { lite = false, touch } = {}) {
  const look = LOOK[el], R = dice({ water: 11, fire: 23, earth: 37 }[el]), between = (a, b) => a + (b - a) * R();
  const scene = new THREE.Scene(), n = lite ? 0.6 : 1;
  const U = { uTime: { value: 0 }, uNoise: { value: kit.noise }, uFogC: { value: new THREE.Color(look.fog) }, uFog: { value: new THREE.Vector2(3.8, look.k) }, uFlick: { value: 1 }, uPx: { value: 400 }, uGarden: { value: kit.garden }, ...touch };
  const PONDS = `const float HC = ${HC.toFixed(5)}, HS = ${HS.toFixed(5)}; ${POND}`;

  /** Material estándar con textura por los tres ejes, relieve y una bruma leve. */
  function skin({ map = null, scale = 2, color = 0xffffff, rough = 0.85, bump = 0, metal = 0, sway = 0, bend = '', leaf = false, extra = '', ...rest }) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true, ...rest });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uTex: { value: map && kit.tex(map) }, uMoss: { value: extra.includes('uMoss') ? kit.tex('musgo') : null } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying float vH, vU; uniform float uTime; uniform vec4 uLast;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vH = uv.y; vU = uv.x; ${bend}
          ${sway ? `{ float y = uv.y, sd = abs(transformed.x); transformed.x *= (1.0 - pow(y, 3.0)) * (0.45 + 1.0 * min(y * 3.0, 1.0));
            transformed.z += sd * (1.0 - y) * 0.8 * length(instanceMatrix[0].xyz) / length(instanceMatrix[2].xyz); // hoja acanalada
            float ph = instanceMatrix[3].x * 9.0 + instanceMatrix[3].z * 7.0;
            transformed.z += y * y * (0.32 + 0.12 * sin(ph)) + y * y * sin(uTime * 0.8 + ph + y * 2.0) * ${sway.toFixed(3)};
            transformed.x += y * y * cos(uTime * 0.6 + ph) * ${(sway * 0.7).toFixed(3)}; }` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWp = (modelMatrix * w).xyz;${sway ? `
          #ifdef USE_INSTANCING
            { vec2 v = instanceMatrix[3].xz - uLast.xz; float a = uTime - uLast.w, d = dot(v, v); // se mecen al tocar cerca
              if (a > 0.0 && a < 5.0) { vec3 mv = vec3(v.x, -0.25 * sqrt(d), v.y) / sqrt(d + 0.01) * uv.y * uv.y * length(instanceMatrix[1].xyz) * 0.55 * exp(-d * 1.4 - a * 0.9) * smoothstep(0.0, 0.5, a) * cos(max(a - 0.5, 0.0) * 3.0); vWp += mv; mvPosition.xyz += (viewMatrix * vec4(mv, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; } }
          #endif
` : ''} }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vWp; varying float vH, vU; uniform float uTime, uFlick, uHover; uniform vec3 uFogC, uPt; uniform vec4 uLast; uniform vec2 uFog; uniform sampler2D uTex, uMoss; ${NOISE} ${PONDS}
          float gH = 0.0; vec3 gN;
          /** Lo que está encendido brilla más cerca del dedo. */
          float near(vec3 p){ vec3 v = p - uPt * 0.8, l = p - uLast.xyz * 0.8; float a = uTime - uLast.w; return 1.0 + 1.3 * uHover * exp(-dot(v, v) * 5.0) + (a > 0.0 && a < 6.0 ? 1.8 * exp(-dot(l, l) * 3.0 - a * 0.8) * smoothstep(0.0, 0.35, a) : 0.0); }
          vec3 relief(vec3 p, vec3 n, float h){ vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }`)
        .replace('#include <map_fragment>', `if (vWp.y > ${(FLOOR - 0.02).toFixed(2)} && dot(vWp, vWp) > 0.965) discard; // nada atraviesa el vidrio
          gN = normalize(cross(dFdx(vWp), dFdy(vWp)));
          ${map ? `{ vec3 b = pow(abs(gN), vec3(6.0)); b /= b.x + b.y + b.z; vec3 q = vWp * ${scale.toFixed(2)};
            vec3 t = texture2D(uTex, q.zy).rgb * b.x + texture2D(uTex, q.xz).rgb * b.y + texture2D(uTex, q.xy).rgb * b.z;
            diffuseColor.rgb *= t; gH = dot(t, vec3(0.4)); }` : ''}
          diffuseColor.rgb *= 0.66 + 0.34 * smoothstep(${(FLOOR - 0.02).toFixed(2)}, ${(FLOOR + 0.12).toFixed(2)}, vWp.y);
          ${leaf ? `diffuseColor.rgb *= (0.34 + 0.85 * smoothstep(0.0, 0.85, vH)) * (0.86 + 0.14 * sin(vU * 75.0)) * (0.72 + 0.56 * n3(vWp * 17.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.012, smoothstep(0.07, 0.02, abs(vU - 0.5))); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 0.85, 0.3) * ${{ water: '0.40', fire: '0.10', earth: '0.45' }[el]} * vH;` : ''}
          ${extra}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${bump ? `normal = relief(-vViewPosition, normal, gH * ${(bump * 0.02).toFixed(4)});` : ''}`)
        .replace('#include <opaque_fragment>', `${el === 'water' ? '{ float c = caustic(vec2(vWp.x * 0.7 + vWp.z * 0.5, vWp.y) * 0.9, uTime * 0.32); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.98, 0.88) * c * (1.0 - max(gN.y, 0.0)) * smoothstep(0.42, 0.0, vWp.y - (' + FLOOR.toFixed(2) + ')) * smoothstep(-0.25, 0.15, pondAt(vWp.xz)) * 1.1; } // la luz del agua baila en los muros' : ''}\n#include <opaque_fragment>
          gl_FragColor.rgb = mix(uFogC, gl_FragColor.rgb, exp(-uFog.y * max(distance(vWp, cameraPosition) - uFog.x, 0.0)));`);
    };
    m.customProgramCacheKey = () => ['globo', el, map, scale, bump, sway, bend, leaf, extra].join('|');
    return m;
  }
  const flatUv = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(flatUv(g), m); o.castShadow = cast; o.receiveShadow = true; return o; };

  // ───── la casita ─────
  const home = new THREE.Group(), mirror = el === 'water' ? new THREE.Group() : null;
  home.position.y = FLOOR; home.rotation.y = TURN;
  if (mirror) { mirror.position.y = 2 * POOL - FLOOR; mirror.rotation.y = TURN; mirror.scale.y = -1; scene.add(mirror); } // su reflejo: la misma casa, de cabeza bajo el agua
  for (const [slot, g] of await loadHouse(id)) {
    let m;
    if (slot === 'glow' || slot === 'lamp') m = skin({ color: 0x000000, emissive: slot === 'lamp' ? 0xffc88a : 0xffa65a, emissiveIntensity: (slot === 'lamp' ? 2.4 : 1.0) * (el === 'fire' ? 1.15 : 0.8), extra: slot === 'glow' ? 'totalEmissiveRadiance *= (0.45 + 0.8 * n3(vWp * vec3(17.0, 11.0, 17.0))) * uFlick;' : 'totalEmissiveRadiance *= uFlick * near(vWp);' });
    else if (slot === 'glass') m = skin({ color: 0x9fc4c4, rough: 0.12, metal: 0.1, transparent: true, opacity: 0.22, depthWrite: false });
    else { const [map, scale, color, rough, bump, metal = 0] = HOUSE[el][slot] || HOUSE[el].stucco; m = skin({ map, scale, color, rough, bump, metal }); }
    home.add(mesh(g, m, slot !== 'glass' && slot !== 'glow'));
    if (mirror && slot !== 'glass') { const r = mesh(g, m, false); r.receiveShadow = false; mirror.add(r); }
  }
  scene.add(home);

  // ───── suelo: patio alrededor de la casa y jardín hasta el borde del cuenco ─────
  const ground = new THREE.RingGeometry(0.0001, 0.897, 64, 26); ground.rotateX(-Math.PI / 2);
  { const p = ground.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, el === 'water' ? 0 : Math.sin(x * 9 + 1) * Math.cos(z * 8) * 0.014 * Math.max(0, r - 0.6) * 3); } ground.computeVertexNormals(); }
  const PATIO = 'vec2 h = vec2(vWp.x * HC - vWp.z * HS, vWp.x * HS + vWp.z * HC), bx = abs(h) - vec2(0.555, 0.395); float pd = length(max(bx, 0.0)) + min(max(bx.x, bx.y), 0.0) + (n3(vWp * 22.0) - 0.5) * 0.03, walk = abs(vWp.x + 0.05 * sin(vWp.z * 6.0)) - 0.105 + (n3(vWp * 30.0) - 0.5) * 0.03; if (vWp.z > 0.2) pd = min(pd, walk); float patio = smoothstep(0.012, -0.012, pd);'
    + 'vec3 ms = texture2D(uMoss, vWp.xz * 2.3).rgb * LAWN * (0.75 + 0.5 * n3(vWp * 7.0)); diffuseColor.rgb = mix(ms, diffuseColor.rgb, patio); gH = mix(dot(ms, vec3(1.6)), gH, patio); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.03, 0.0, abs(pd));';
  const GROUND = {
    fire: { map: 'barro', scale: 2.6, color: 0xe8c9b4, bump: 1.1, rough: 0.7, extra: PATIO.replace('LAWN', 'vec3(1.15, 1.0, 0.75)') },
    earth: { map: 'piedra', scale: 2.4, color: 0xf0dcc0, bump: 1.3, extra: PATIO.replace('LAWN', 'vec3(1.55, 1.45, 0.95)') },
    water: { map: 'piedra', scale: 2.6, color: 0xe4e6e0, bump: 1.2, extra: 'float wd = pondAt(vWp.xz); if (wd > 0.0) discard; ' + PATIO.replace('LAWN', 'vec3(1.2, 1.45, 1.05)') + 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.46, 0.39) * (0.7 + 0.5 * n3(vWp * 40.0)) * (0.55 + 0.45 * smoothstep(0.02, 0.10, abs(fract((h.x + h.y) * 9.0) - 0.5))), smoothstep(-0.055, -0.048, wd)); // el brocal del estanque' },
  }[el];
  const land = mesh(ground, skin(GROUND), false);
  land.position.y = FLOOR;
  scene.add(land);

  // ───── fondo: el jardín de verdad, fuera de foco ─────
  const BACK = {
    fire: 'c = g * vec3(1.05, 0.58, 0.50) * 0.85 + vec3(0.010, 0.004, 0.005); c = mix(c, mix(vec3(0.150, 0.046, 0.030), vec3(0.026, 0.012, 0.030), smoothstep(0.20, 0.80, d.y)), smoothstep(0.05, 0.50, d.y) * 0.93); c += vec3(0.190, 0.062, 0.022) * exp(-abs(d.y - 0.10) * 6.0) * 0.6; c += dots(d, 7.0) * vec3(1.0, 0.56, 0.22) * 0.26;', // atardecer cobrizo que sube a ciruela
    water: 'c = g * vec3(0.55, 1.05, 1.05) * 1.05 + vec3(0.002, 0.016, 0.019); c = mix(c, mix(vec3(0.050, 0.155, 0.165), vec3(0.010, 0.050, 0.066), smoothstep(0.25, 0.90, d.y)), smoothstep(0.08, 0.60, d.y) * 0.88); c += dots(d, 7.0) * vec3(1.0, 0.80, 0.50) * 0.13;',
    earth: 'c = g * vec3(1.45, 1.02, 0.50) * 1.05 + vec3(0.012, 0.009, 0.002); c = mix(c, mix(vec3(0.265, 0.138, 0.050), vec3(0.074, 0.049, 0.030), smoothstep(0.25, 0.95, d.y)), smoothstep(0.08, 0.70, d.y) * 0.80); c += vec3(0.62, 0.34, 0.10) * pow(max(dot(d, normalize(vec3(0.60, 0.42, -0.65))), 0.0), 9.0) * 0.65; c += dots(d, 7.0) * vec3(1.0, 0.78, 0.34) * 0.14;',
  }[el];
  const back = new THREE.Mesh(new THREE.SphereGeometry(1.006, 64, 40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; uniform sampler2D uGarden; ${NOISE}
      vec3 far(vec2 u){ return textureLod(uGarden, clamp(u, 0.01, 0.99), 2.4).rgb; }
      float dots(vec3 d, float k){ // luces lejanas fuera de foco
        vec2 p = vec2(atan(d.x, -d.z), asin(d.y)) * k; p.x += 0.37 * floor(p.y); vec2 i = floor(p), f = fract(p) - 0.5, h = fract(sin(vec2(dot(i, vec2(12.98, 78.2)), dot(i, vec2(39.3, 11.1)))) * 43758.5);
        float r = 0.07 + 0.19 * h.y * h.y; return step(0.70, h.x) * (0.35 + 0.65 * h.y) * smoothstep(r, r * 0.60, length(f - (h - 0.5) * 0.44))  * smoothstep(-0.05, 0.10, d.y) * smoothstep(0.62, 0.35, d.y) * (0.75 + 0.25 * sin(uTime * 0.7 + h.x * 40.0)); }
      void main(){ vec3 d = normalize(vD), c; d.y = abs(d.y); vec2 u = vec2(0.37 + atan(d.x, -d.z) * 0.125, 0.40 + asin(d.y) * 0.42), e = vec2(0.012, 0.018);
        vec3 g = (far(u + e) + far(u - e) + far(u + vec2(e.x, -e.y)) + far(u + vec2(-e.x, e.y))) * 0.25; ${BACK} gl_FragColor = vec4(c, 1.0); }`,
  }));
  back.renderOrder = -5;
  scene.add(back);

  // ───── plantar ─────
  const local = (x, z) => [x * HC - z * HS, x * HS + z * HC], world = (a, b) => [a * HC + b * HS, -a * HS + b * HC];
  const wet = (x, z) => { const [a, b] = local(x, z); return el === 'water' && b > 0.33 && a > -0.45; };
  const free = (x, z) => { const [a, b] = local(x, z); return (Math.abs(a) > 0.56 || Math.abs(b) > 0.41) && !(z > 0.2 && Math.abs(x) < 0.13) && !wet(x, z); };
  /** Lo alto nunca se planta entre la casa y quien mira. */
  const spot = (r0, r1, tall = false) => { for (let i = 0; i < 200; i++) { const a = between(0, 6.2832), r = Math.sqrt(between(r0 * r0, r1 * r1)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z) && !(tall && z > 0.05 && Math.abs(x) < 0.60)) return [x, z]; } return [-r1, -0.1]; };
  const o = new THREE.Object3D(), tint = new THREE.Color();
  function sow(geo, mat, list, cast = false) {
    const im = new THREE.InstancedMesh(flatUv(geo), mat, list.length);
    list.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(it.tilt || 0, it.a || 0, it.roll || 0, 'YXZ'); o.scale.set(...it.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.c) im.setColorAt(i, tint.set(it.c)); });
    im.frustumCulled = false; im.receiveShadow = true; im.castShadow = cast;
    scene.add(im);
    return im;
  }
  const blade = new THREE.PlaneGeometry(1, 1, 2, lite ? 5 : 7); blade.translate(0, 0.5, 0);
  /** Canto rodado: una bola abollada, distinta por cada lado. */
  const stone = (k) => { const s = new THREE.IcosahedronGeometry(1, k), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.16 * Math.sin(x * 2.3 + 1) * Math.cos(z * 2.9) + 0.10 * Math.sin(y * 4.1 + x * 3.3); p.setXYZ(i, x * f, y * f, z * f); } return s; };
  const tufts = [], pots = [], greens = { water: [0x5c7c38, 0x7a9040, 0x47683c, 0x8f9c4c], fire: [0x55602e, 0x6f6a34, 0x45552f, 0x7d6c38], earth: [0x5c7a2c, 0x7a8e36, 0x909848, 0x486430] }[el];
  const fan = (x, y, z, k, h, w, tilt, cs = greens) => { for (let i = 0; i < k; i++) tufts.push({ p: [x + between(-0.012, 0.012), y, z + between(-0.012, 0.012)], a: between(0, 6.28), tilt: between(0.08, tilt), s: [w * between(0.7, 1.3), h * between(0.65, 1.2), h], c: cs[Math.floor(R() * cs.length)] }); };
  const tuft = (r0, r1, k, h, w, tilt = 0.6) => { const [x, z] = spot(r0, r1, h > 0.15); fan(x, FLOOR - 0.01, z, k, h, w, tilt); };
  for (let i = 0; i < 70 * n; i++) tuft(0.55, 0.86, 12, between(0.03, 0.075), 0.0052, 0.9);       // pasto
  for (let i = 0; i < 16 * n; i++) tuft(0.62, 0.84, 10, between(0.10, 0.17), 0.013, 0.9);         // helechos y liriopes
  for (let i = 0; i < 11 * n; i++) tuft(0.66, 0.82, 9, between(0.24, 0.40), 0.048, 0.85);         // hojas anchas del jardín
  // Macetas a los lados del camino y en las esquinas del patio.
  const jar = (x, z, s, c) => { pots.push({ p: [x, FLOOR - 0.004, z], a: between(0, 6), s: [s, s * 1.05, s], c }); fan(x, FLOOR + s * 0.85, z, 11, s * between(1.5, 2.1), s * 0.20, 0.8); };
  const PC = { fire: [0xb5673f, 0x8a4a30], earth: [0xc97b4c, 0xa95c36, 0xd49a6a], water: [0xd9d2c2, 0x3f8f92] }[el];
  if (el !== 'water') [[-0.18, 0.76], [0.18, 0.76]].forEach(([x, z], i) => jar(x, z, 0.048, PC[0]));
  [[-0.60, -0.02, 0.055], [-0.62, 0.26, 0.044], [0.70, -0.28, 0.055], ...(el === 'earth' ? [[0.42, 0.40, 0.062], [0.52, 0.33, 0.045], [-0.42, 0.58, 0.05], [0.36, 0.52, 0.04]] : el === 'fire' ? [[0.46, 0.40, 0.058], [-0.42, 0.58, 0.05]] : [[-0.42, 0.62, 0.05]])].forEach(([x, z, s], i) => jar(x, z, s, PC[(i + 1) % PC.length]));
  const rocks = []; for (let i = 0; i < 46 * n; i++) { const [x, z] = spot(0.56, 0.86), s = between(0.010, 0.030); rocks.push({ p: [x, FLOOR + s * 0.2, z], a: between(0, 6), s: [s * 1.4, s, s * 1.2], c: [0xa39c90, 0x7c7f78, 0xb8a88c][i % 3] }); }
  sow(stone(2), skin({ map: 'cal', scale: 6, bump: 0.8, extra: 'diffuseColor.rgb *= 0.6 + 0.6 * n3(vWp * 45.0);' }), rocks);

  const petals = (list) => sow(lotusShape(), skin({ rough: 0.6, side: THREE.DoubleSide, extra: 'diffuseColor.rgb = mix(vec3(0.86, 0.66, 0.18), diffuseColor.rgb, smoothstep(0.02, 0.22, vH)) * (0.72 + 0.4 * vH); totalEmissiveRadiance += diffuseColor.rgb * 0.16;' }), list, true);
  if (el === 'water') { // hojas de lirio y lotos sobre el espejo
    const pads = [], lotus = [], pond = (a, b) => world(a, b);
    for (let i = 0; i < 26; i++) { const a = between(-0.26, 0.66), b = between(0.46, 0.80), [x, z] = pond(a, b), s = between(0.020, 0.052); if (Math.hypot(x, z) + s > 0.88) continue; pads.push({ p: [x, POOL + 0.003 + i * 0.0002, z], a: between(0, 6), s: [s, s, s], c: [0x6f9a48, 0x55853f, 0x8fa850][i % 3] }); }
    [[0.02, 0.60, 0.040], [0.34, 0.66, 0.046], [0.50, 0.55, 0.032], [-0.14, 0.72, 0.034]].forEach(([a, b, s], i) => { const [x, z] = pond(a, b); lotus.push({ p: [x, POOL + 0.004, z], a: i, s: [s, s, s], c: [0xf6d5d8, 0xfbeee2, 0xf0b9c4, 0xfbeee2][i] }); });
    const pad = new THREE.CircleGeometry(1, 24, 0.22, 5.85); pad.rotateX(-Math.PI / 2);
    sow(pad, skin({ rough: 0.5, side: THREE.DoubleSide, extra: 'diffuseColor.rgb *= 0.75 + 0.4 * n3(vWp * 40.0);' }), pads); petals(lotus);
    const sheet = new THREE.Mesh(ground, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `varying vec3 vW; uniform float uTime, uHover; uniform vec4 uTch[8]; uniform vec3 uPt; ${NOISE} ${PONDS} void main(){ float w = pondAt(vW.xz); if (w < -0.015) discard; float t = uTime;
        float r = sin(vW.x * 34.0 + vW.z * 21.0 + t * 0.9 + 3.0 * n3(vW * 9.0 + t * 0.12)) * sin(vW.z * 44.0 - vW.x * 13.0 - t * 0.7), s = 0.0;
        for (int i = 0; i < 8; i++) { float a = t - uTch[i].w; if (a < 0.0 || a > 4.0) continue; float d = distance(vW.xz, uTch[i].xz * 0.8), f = (d - a * 0.16) * 26.0; s += cos(f * 2.0) * exp(-f * f * 0.12 - a * 0.9); }
        float k = smoothstep(0.72, 1.0, r) * 0.22 + max(s, 0.0) * 0.45; vec3 v = normalize(cameraPosition - vW); float fr = 0.10 + 0.7 * pow(1.0 - v.y, 5.0);
        gl_FragColor = vec4(mix(vec3(0.012, 0.115, 0.120), vec3(0.62, 0.86, 0.84), clamp(k + fr * 0.10, 0.0, 1.0)), 0.40 + 0.35 * k + 0.25 * smoothstep(0.03, 0.0, w)); }` }));
    sheet.position.y = POOL; sheet.renderOrder = 2; scene.add(sheet);
  }
  if (el === 'earth') { // el bambú que rodea la casa y flores de temporada
    const canes = []; for (let i = 0; i < 40 * (lite ? 0.75 : 1); i++) { const side = i % 5 < 2, x = side ? between(-0.76, -0.60) : between(-0.55, 0.70), z = side ? between(-0.35, 0.16) : between(-0.76, -0.60), r = Math.hypot(x, z); if (r > 0.86) continue; const h = Math.sqrt(Math.max(0.05, 0.93 - r * r)) * between(0.75, 1.0) - FLOOR, tl = between(-0.05, 0.05); canes.push({ p: [x, FLOOR, z], roll: tl, s: [0.0085, h, 0.0085], c: [0xa9b250, 0xbfae58, 0x8ba048][i % 3] }); for (let k = 0; k < 9; k++) { const y = h * between(0.35, 1); tufts.push({ p: [x - Math.sin(tl) * y, FLOOR + y, z], a: between(0, 6.28), tilt: between(0.7, 1.7), s: [0.015, between(0.07, 0.13), 0.1], c: greens[k % 4] }); } }
    const cane = new THREE.CylinderGeometry(1, 1, 1, 7); cane.translate(0, 0.5, 0);
    sow(cane, skin({ rough: 0.5, extra: 'diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.12, abs(fract(vWp.y * 9.0) - 0.5));' }), canes, true);
    const buds = []; for (let i = 0; i < 26 * n; i++) { const [x, z] = spot(0.60, 0.84), s = between(0.014, 0.024), h = between(0.03, 0.08); buds.push({ p: [x, FLOOR + h, z], a: i, tilt: between(-0.3, 0.6), s: [s, s, s], c: [0xd8478a, 0xe9853c, 0xf4e3c0, 0xc23a62][i % 4] }); }
    petals(buds);
  }
  // ───── velas y luces colgantes (fuego) ─────
  if (el === 'fire') {
    const wax = [], put = (x, z, h = between(0.018, 0.05), y = FLOOR) => { if (Math.hypot(x, z) < 0.86) wax.push([x, y, z, h]); };
    for (let i = 0; i < 9; i++) { const z = 0.44 + i * 0.05; if (z < 0.84) for (const s of [-1, 1]) if (i % 2 === (s > 0 ? 1 : 0)) put(s * 0.118 - 0.05 * Math.sin(z * 6), z); } // el camino
    for (let i = 0; i < 40; i++) { const side = i % 4, k = between(-1, 1), [x, z] = side < 2 ? world(k * 0.54, 0.40) : side === 2 ? world(-0.575, k * 0.36) : world(0.575, k * 0.36); if (z > -0.15 && Math.abs(x) > 0.05) put(x + between(-0.02, 0.02), z + between(-0.01, 0.02)); }
    [[0.40, 0.62], [-0.32, 0.70], [0.62, 0.30], [-0.70, 0.16]].forEach(([x, z]) => { for (let i = 0; i < 4; i++) put(x + between(-0.035, 0.035), z + between(-0.03, 0.03), between(0.02, 0.07)); }); // racimos
    const stick = new THREE.CylinderGeometry(1, 1.04, 1, 12, 3); stick.translate(0, 0.5, 0);
    sow(stick, skin({ rough: 0.6, extra: 'float up = smoothstep(0.1, 1.0, vH); totalEmissiveRadiance += mix(vec3(0.10, 0.025, 0.006), vec3(1.0, 0.44, 0.15), up * up) * 0.85 * near(vWp);' }), wax.map(([x, y, z, h], i) => ({ p: [x, y, z], s: [0.0105, h, 0.0105], c: [0xf6e6cf, 0xefd3b0][i % 2] })), true);
    // Tres guirnaldas de focos cálidos de lado a lado.
    const bulbs = [], cords = []; [[-0.30, 0.52, 0.10], [0.06, 0.60, 0.13], [0.36, 0.50, 0.10]].forEach(([z, y, sag], j) => {
      const x1 = Math.sqrt(0.93 - z * z - y * y), pts = []; for (let i = 0; i <= 20; i++) { const u = i / 10 - 1; pts.push(V(u * x1, y - sag * (1 - u * u), z + 0.05 * u * (j - 1))); }
      cords.push(pts); for (let i = 1; i < 20; i += 2) { const q = pts[i]; bulbs.push({ p: [q.x, q.y - 0.016, q.z], s: [0.0115, 0.0145, 0.0115] }); }
    });
    cords.forEach((pts) => scene.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.0016, 4), skin({ color: 0x2a1c16 }), false)));
    sow(new THREE.IcosahedronGeometry(1, 2), skin({ color: 0x000000, emissive: 0xffb468, emissiveIntensity: 2.6, extra: 'totalEmissiveRadiance *= uFlick * near(vWp);' }), bulbs);
    // La flama de cada vela: una gota de luz que apenas respira.
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); p.translate(0, 0.42, 0);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(wax.flatMap(([x, y, z, h], i) => [x, y + h, z, i * 1.7])), 4)); g.instanceCount = wax.length;
    const f = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aP; uniform float uTime, uHover; uniform vec3 uPt; uniform vec4 uLast; varying vec2 vUv; varying float vP; void main(){ vUv = uv; vP = aP.w; vec3 v = aP.xyz - uPt * 0.8, l = aP.xyz - uLast.xyz * 0.8; float a = uTime - uLast.w, s = 0.052 * (1.0 + 0.06 * sin(uTime * 2.1 + aP.w * 3.0) + 0.45 * uHover * exp(-dot(v, v) * 5.0) + (a > 0.0 && a < 6.0 ? 0.6 * exp(-dot(l, l) * 3.0 - a * 0.8) * smoothstep(0.0, 0.35, a) : 0.0)); vec4 c = viewMatrix * vec4(aP.xyz, 1.0); vec3 u = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; c.xyz += vec3(1.0, 0.0, 0.0) * position.x * s + u * position.y * s; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'varying vec2 vUv; varying float vP; uniform float uTime; void main(){ vec2 q = vec2(vUv.x - 0.5, vUv.y - 0.10); q.x += q.y * q.y * 0.16 * sin(uTime * 1.6 + vP); float y = clamp(q.y / 0.62, 0.0, 1.0), w = 0.115 * sqrt(y) * (1.0 - y) * 2.4 + 0.004, in1 = q.y > 0.0 && q.y < 0.62 ? smoothstep(w, w * 0.35, abs(q.x)) : 0.0; float halo = exp(-dot(q - vec2(0.0, 0.2), q - vec2(0.0, 0.2)) * 22.0) * smoothstep(0.5, 0.25, length(vUv - 0.5)); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.80, 0.46), in1 * (1.0 - y * 0.6)) * in1 * 1.9 + vec3(1.0, 0.40, 0.12) * halo * 0.34, in1 * 0.6); }' }));
    f.frustumCulled = false; f.renderOrder = 4;
    scene.add(f);
  }
  sow(blade, skin({ rough: 0.55, side: THREE.DoubleSide, sway: 0.045, leaf: true }), tufts);
  sow(potShape(), skin({ map: el === 'water' ? 'cal' : 'teja', scale: 3, rough: 0.7, bump: 0.3, extra: 'if (vH > 0.94) diffuseColor.rgb *= 0.25;' }), pots, true);

  // ───── lo que flota en el aire: luciérnagas, rocío o polen ─────
  {
    const N = Math.round({ water: 46, fire: 70, earth: 90 }[el] * n), a = new Float32Array(N * 3), s = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const t = between(0, 6.28), r = Math.sqrt(R()) * 0.84; a.set([Math.cos(t) * r, R(), Math.sin(t) * r], i * 3); s.set([R(), R()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    const C = { water: 'vec3(0.85, 1.0, 0.96), 0.55', fire: 'vec3(1.0, 0.66, 0.30), 1.7', earth: 'vec3(1.0, 0.86, 0.52), 1.2' }[el].split(/, (?=[\d.]+$)/);
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 aS; uniform float uTime, uPx; varying float vA; void main(){ vec3 p = position; float l = fract(position.y + uTime * (0.006 + aS.x * 0.010)); p.x += sin(uTime * 0.25 + aS.y * 40.0) * 0.06; p.z += cos(uTime * 0.21 + aS.x * 40.0) * 0.06; vA = smoothstep(0.0, 0.12, l) * smoothstep(1.0, 0.8, l) * (0.55 + 0.45 * sin(uTime * (0.6 + aS.x) + aS.y * 30.0));
        p.y = ${FLOOR.toFixed(2)} + l * (sqrt(max(0.9 - dot(p.xz, p.xz), 0.05)) - (${FLOOR.toFixed(2)})) * 0.92; vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = max((0.006 + 0.009 * aS.y) * uPx / -m.z, 1.5); }`,
      fragmentShader: `varying float vA; void main(){ float r = 1.0 - min(length(gl_PointCoord - 0.5) * 2.0, 1.0); gl_FragColor = vec4(${C[0]} * r * r * vA * ${C[1]}, 1.0); }` }));
    pts.frustumCulled = false; pts.renderOrder = 6;
    scene.add(pts);
  }

  // ───── peces del estanque (agua) ─────
  let fish = null; const SWIM = 5;
  if (el === 'water') {
    // Koi: cuerpo afinado hacia la cola, aletas y manchas; la cola empuja en vaivén.
    fish = new THREE.InstancedMesh(fishShape(), skin({ rough: 0.3, side: THREE.DoubleSide, bend: 'transformed.z += sin(uTime * 4.0 + instanceMatrix[3].y * 900.0 + position.x * 2.6) * 0.16 * (1.0 - position.x) * (1.0 - position.x);', extra: 'float pt = smoothstep(0.50, 0.56, n3(vec3(vU * 8.0, vH * 5.5, dot(diffuseColor.rgb, vec3(37.0)))) + (vH - 0.5) * 0.35); diffuseColor.rgb = mix(vec3(0.86, 0.80, 0.70), diffuseColor.rgb, pt); totalEmissiveRadiance += diffuseColor.rgb * 0.35;' }), SWIM);
    for (let i = 0; i < SWIM; i++) fish.setColorAt(i, tint.set([0xf0703a, 0xf4a25a, 0xe8623a, 0xf4c07a, 0xf08a4a][i]));
    fish.frustumCulled = false;
    scene.add(fish);
  }

  // ───── luz ─────
  scene.add(new THREE.HemisphereLight(...look.hemi));
  const sun = new THREE.DirectionalLight(look.sun[0], look.sun[1]);
  sun.position.copy(look.sun[2]); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.006; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.5, far: 5 });
  scene.add(sun);
  const lamps = [], lamp = (x, y, z, i, c = 0xffa45e, d = 1.6) => { const l = new THREE.PointLight(c, i, d, 1.7); l.position.set(x, y, z); l.userData.i = i; lamps.push(l); scene.add(l); };
  if (el === 'fire') { lamp(-0.42, -0.22, 0.56, 0.55); lamp(0.42, -0.20, 0.52, 0.60); lamp(0, 0.42, 0.25, 0.42, 0xffb478); } else lamp(-0.22, FLOOR + 0.14, 0.52, 0.16, 0xffb060, 0.8);

  // ───── lo que responde al dedo ─────
  const outerU = { uNoise: { value: kit.noise }, uTime: { value: 0 }, uFade: { value: 1 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 0.004 }, ...touch };
  const outer = { scene: new THREE.Scene(), u: outerU };
  outer.scene.add(burst(el, outerU, { lite }));
  const bed = el === 'earth' ? flowers(outerU, { lite }) : null;
  if (bed) outer.scene.add(bed.mesh);
  /** Brotan flores en el borde del cuenco, debajo del dedo. */
  function bloom(p, t, k) {
    const at = Math.atan2(p.x, p.z), r = Math.sqrt(1 - LIP * LIP) * 0.985;
    for (let i = 0; i < k; i++) { const a = at + (Math.random() - 0.5) * (k > 1 ? 0.75 : 0.12); bed.plant(V(Math.sin(a) * r, LIP + 0.012, Math.cos(a) * r), V(Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55).normalize(), t + i * 0.12 + Math.random() * 0.05); }
  }
  const seen = []; // posición anterior de cada pez, para que mire hacia donde nada

  function update(t) {
    bed?.tick(t);
    const since = t - touch.uLast.value.w, flare = since > 0 && since < 6 ? Math.exp(-since * 0.8) * Math.min(1, since * 3) : 0;
    U.uTime.value = t;
    const f = 1 + (el === 'fire' ? 0.05 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 3.1 + 1) : 0.02 * Math.sin(t * 0.8)); // respira; no parpadea
    U.uFlick.value = f; lamps.forEach((l, i) => { l.intensity = l.userData.i * (f + 0.05 * Math.sin(t * 2.3 + i * 2) + flare * 0.7); });
    if (!fish) return;
    for (let i = 0; i < SWIM; i++) {
      const v = t * (0.13 + i * 0.015) * (i % 2 ? 1 : -1) + i * 1.9, s = 0.021 + 0.004 * (i % 3), T = touch.uLast.value;
      let a = 0.18 + Math.cos(v) * (0.30 + 0.03 * i), b = 0.60 + Math.sin(v) * (0.10 + 0.012 * i);
      if (since > 0 && since < 5) { const [ta, tb] = local(T.x * 0.8, T.z * 0.8), da = a - ta, db = b - tb, l = Math.max(Math.hypot(da, db), 0.04), k = 0.22 * Math.exp(-l * 3) * (1 - Math.exp(-since * 4)) * Math.exp(-since * 0.7); a += (da / l) * k; b += (db / l) * k; } // se apartan del dedo y vuelven
      a = Math.min(0.56, Math.max(-0.22, a)); b = Math.min(0.72, Math.max(0.47, b));
      let [x, z] = world(a, b); const q = Math.hypot(x, z); if (q > 0.83) { x *= 0.83 / q; z *= 0.83 / q; }
      const was = seen[i], dt = was ? t - was.t : 0; let head = was ? was.a : 0;
      if (dt > 0.001 && dt < 0.2) { const dx = x - was.x, dz = z - was.z; if (Math.hypot(dx, dz) / dt > 0.01) { const to = Math.atan2(-dz, dx), turn = Math.atan2(Math.sin(to - was.a), Math.cos(to - was.a)); head = was.a + turn * Math.min(1, dt * 7); } }
      seen[i] = { x, z, t, a: head };
      o.position.set(x, POOL - 0.016 - i * 0.0008, z); o.scale.setScalar(s); o.rotation.set(0, head, 0); o.updateMatrix(); fish.setMatrixAt(i, o.matrix);
    }
    fish.instanceMatrix.needsUpdate = true;
  }
  return { scene, U, update, el, outer, bloom: bed && bloom };
}
