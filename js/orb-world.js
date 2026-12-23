// El mundo dentro de cada esfera: la casita (modelada en 3D Builds a partir de las fotos), su suelo, plantas y partículas.
import * as THREE from 'three';
import { NOISE } from './orb-shaders.js?v=9';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FLOOR = -0.43, TURN = 0.64; // giro de la casa: la esquina que se reconoce en su foto queda al frente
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
  water: { fog: 0x0a4a52, k: 0.3, hemi: [0x9fe0dc, 0x1c4a48, 1.7], sun: [0xe2fff4, 3.6, V(-0.9, 2.2, 1.9)] },
  fire: { fog: 0x1c0a06, k: 0.24, hemi: [0xffd2ac, 0x5a2a16, 0.85], sun: [0xffdcb8, 2.3, V(-1.4, 1.6, 1.7)] },
  earth: { fog: 0x2b1a0d, k: 0.34, hemi: [0xf0dcb4, 0x3a2614, 1.1], sun: [0xffe0ab, 3.1, V(1.1, 2.3, 1.5)] },
};

export function loadKit() {
  const tl = new THREE.TextureLoader(), cache = {};
  const tex = (n) => (cache[n] ||= Object.assign(tl.load(`assets/tex/${n}.webp`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }));
  const M = 256, m = (a) => ((a % M) + M) % M, data = new Uint8Array(M * M * 4), r = dice(7), base = Float32Array.from({ length: M * M }, () => r() * 255);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4; data[i] = base[y * M + x]; data[i + 1] = base[m(y - 17) * M + m(x - 37)]; data[i + 3] = 255; }
  const noise = new THREE.DataTexture(data, M, M);
  Object.assign(noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  return { tex, noise };
}

/** Lee una casita empaquetada por herramientas/casitas.mjs: posiciones de 16 bits e índices, por material. */
async function loadHouse(id) {
  const res = await fetch(`assets/models/${id}.bin?v=9`);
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

export async function buildWorld(el, id, kit, { lite = false } = {}) {
  const look = LOOK[el], R = dice({ water: 11, fire: 23, earth: 37 }[el]), between = (a, b) => a + (b - a) * R();
  const scene = new THREE.Scene();
  const U = { uTime: { value: 0 }, uNoise: { value: kit.noise }, uFogC: { value: new THREE.Color(look.fog) }, uFog: { value: new THREE.Vector2(3.8, look.k) }, uWide: { value: 0 }, uFlick: { value: 1 }, uPx: { value: 400 } };
  const FOG = 'gl_FragColor.rgb = mix(uFogC, gl_FragColor.rgb, exp(-uFog.y * pow(max(distance(vWp, cameraPosition) - uFog.x, 0.0), 1.25)));';

  /** Material estándar con textura por los tres ejes, relieve, cáusticas y la bruma del elemento. */
  function skin({ map = null, scale = 2, color = 0xffffff, rough = 0.85, bump = 0, metal = 0, sway = 0, extra = '', ...rest }) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true, ...rest });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uTex: { value: map && kit.tex(map) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying float vH; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vH = uv.y;
          ${sway ? `{ float y = uv.y; transformed.x *= (1.0 - pow(y, 2.5)) * (0.35 + 1.3 * min(y * 3.0, 1.0));
            float ph = instanceMatrix[3].x * 9.0 + instanceMatrix[3].z * 7.0;
            transformed.z += y * y * (0.32 + 0.12 * sin(ph)) + y * y * sin(uTime * 1.1 + ph + y * 2.0) * ${sway.toFixed(3)};
            transformed.x += y * y * cos(uTime * 0.8 + ph) * ${(sway * 0.7).toFixed(3)}; }` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWp = (modelMatrix * w).xyz; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vWp; varying float vH; uniform float uTime, uFlick, uWide; uniform vec3 uFogC; uniform vec2 uFog; uniform sampler2D uTex; ${NOISE}
          float gH = 0.0; vec3 gN;
          vec3 relief(vec3 p, vec3 n, float h){ vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }`)
        .replace('#include <map_fragment>', `if (uWide < 0.5 && dot(vWp, vWp) > 0.97) discard; // lo lejano solo existe desde dentro
          gN = normalize(cross(dFdx(vWp), dFdy(vWp)));
          ${map ? `{ vec3 b = pow(abs(gN), vec3(6.0)); b /= b.x + b.y + b.z; vec3 q = vWp * ${scale.toFixed(2)};
            vec3 t = texture2D(uTex, q.zy).rgb * b.x + texture2D(uTex, q.xz).rgb * b.y + texture2D(uTex, q.xy).rgb * b.z;
            diffuseColor.rgb *= t; gH = dot(t, vec3(0.4)); }` : ''}
          diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(${(FLOOR - 0.02).toFixed(2)}, ${(FLOOR + 0.16).toFixed(2)}, vWp.y);
          ${extra}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${bump ? `normal = relief(-vViewPosition, normal, gH * ${(bump * 0.02).toFixed(4)});` : ''}`)
        .replace('#include <opaque_fragment>', `${el === 'water' ? 'outgoingLight += diffuseColor.rgb * vec3(0.75, 1.0, 0.92) * caustic(vWp.xz * 0.85 + vWp.y * 0.3, uTime * 0.55) * (0.28 + 0.72 * max(gN.y, 0.0)) * 1.7;' : ''}\n#include <opaque_fragment>\n${FOG}`);
    };
    m.customProgramCacheKey = () => [el, map, scale, bump, sway, extra].join('|');
    return m;
  }
  const flatUv = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(flatUv(g), m); o.castShadow = cast; o.receiveShadow = true; return o; };

  // ───── la casita ─────
  const home = new THREE.Group();
  home.position.y = FLOOR; home.rotation.y = TURN;
  for (const [slot, g] of await loadHouse(id)) {
    let m;
    if (slot === 'glow' || slot === 'lamp') m = skin({ color: 0x000000, emissive: slot === 'lamp' ? 0xffc27a : 0xff9b45, emissiveIntensity: slot === 'lamp' ? 2.6 : 1.15, extra: slot === 'glow' ? 'totalEmissiveRadiance *= (0.55 + 0.6 * n3(vWp * 9.0)) * uFlick;' : 'totalEmissiveRadiance *= uFlick;' });
    else if (slot === 'glass') m = skin({ color: 0x9fc4c4, rough: 0.12, metal: 0.1, transparent: true, opacity: 0.24, depthWrite: false });
    else { const [map, scale, color, rough, bump, metal = 0] = HOUSE[el][slot] || HOUSE[el].stucco; m = skin({ map, scale, color, rough, bump, metal }); }
    home.add(mesh(g, m, slot !== 'glass' && slot !== 'glow'));
  }
  scene.add(home);

  // ───── suelo ─────
  const ground = new THREE.RingGeometry(0.0001, 1, 56, 22); ground.rotateX(-Math.PI / 2);
  { const p = ground.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, r < 0.7 ? 0 : -(r - 0.7) * 0.18 + Math.sin(x * 19) * Math.cos(z * 17) * 0.012 * (r - 0.7) * 3); } ground.computeVertexNormals(); }
  const GROUND = {
    water: { color: 0xb8c9ad, extra: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.36, 0.26), 0.45);' },
    fire: { color: 0x8a6a58, extra: '{ float c = abs(n3(vWp * vec3(7.0, 1.0, 7.0)) - 0.5) + abs(n3(vWp * vec3(16.0, 1.0, 16.0) + 9.0) - 0.5) * 0.45; float d = smoothstep(0.42, 0.72, length(vWp.xz * vec2(0.9, 1.15))); float z = smoothstep(0.52, 0.72, n3(vWp * vec3(2.6, 1.0, 2.6) + 3.0)); totalEmissiveRadiance += vec3(1.0, 0.24, 0.04) * smoothstep(0.075, 0.0, c) * d * z * 1.7 * uFlick; diffuseColor.rgb *= 0.55 + c; }' },
    earth: { color: 0xd8c2a6, extra: '{ float m = smoothstep(0.46, 0.6, fbm(vWp * 5.5) * 0.8 + n3(vWp * 30.0) * 0.2); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.08, 0.015), vec3(0.15, 0.24, 0.045), n3(vWp * 40.0)), m * 0.9); }' },
  }[el];
  const land = mesh(ground, skin({ map: 'suelo', scale: 1.5, rough: 0.95, bump: 1.2, ...GROUND }), false);
  land.position.y = FLOOR;
  scene.add(land);
  // Bajo el suelo, la esfera va llena hasta el fondo.
  const cut = Math.acos((FLOOR - 0.045) / 0.975), bowl = mesh(new THREE.SphereGeometry(0.975, 56, 14, 0, Math.PI * 2, cut, Math.PI - cut), land.material, false);
  scene.add(bowl);

  // ───── fondo: el interior de la esfera ─────
  const BACK = {
    water: 'float y = d.y * 0.5 + 0.5; c = mix(vec3(0.003, 0.035, 0.045), vec3(0.03, 0.24, 0.27), smoothstep(0.1, 0.95, y)); c += vec3(0.16, 0.5, 0.5) * pow(y, 7.0); c += vec3(0.3, 0.7, 0.68) * caustic(d.xz * 0.9 / (0.6 + abs(d.y)), uTime * 0.5) * smoothstep(0.25, 0.95, d.y) * 0.7;',
    fire: 'float f = fbm(vec3(d.x * 2.6, d.y * 1.5 - uTime * 0.55, d.z * 2.6)); c = mix(vec3(0.006, 0.004, 0.007), vec3(0.13, 0.032, 0.009), smoothstep(0.55, -0.35, d.y)); float k = clamp(f * 1.8 - 0.86 - d.y * mix(0.7, 1.9, uWide), 0.0, 1.0); c += ember(k) * k * mix(0.55, 0.3, uWide) * uFlick; vec3 g = d * 60.0; float st = smoothstep(0.86, 0.95, n3(g)) * smoothstep(0.15, 0.5, d.y); c += vec3(1.0, 0.8, 0.6) * st * 0.35 * uWide;',
    earth: 'vec3 b = pow(abs(d), vec3(5.0)); b /= b.x + b.y + b.z; vec3 q = d * mix(1.3, 4.5, uWide); c = texture2D(uSoil, q.zy).rgb * b.x + texture2D(uSoil, q.xz).rgb * b.y + texture2D(uSoil, q.xy).rgb * b.z; c *= c * 0.55; float la = fract(d.y * 7.0 + n3(d * 3.0) * 1.6); c *= 0.55 + 0.6 * smoothstep(0.0, 0.2, la); float m = smoothstep(0.5, 0.7, fbm(d * 4.0 + 3.0) + d.y * 0.12); c = mix(c, vec3(0.03, 0.06, 0.012), m * 0.35); c = mix(c, vec3(0.022, 0.016, 0.008), uWide * 0.72); c += vec3(0.75, 0.5, 0.22) * pow(max(dot(d, normalize(vec3(0.35, 0.9, -0.1))), 0.0), 22.0);',
  }[el];
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uSoil: { value: kit.tex('suelo') } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime, uFlick, uWide; uniform sampler2D uSoil; ${NOISE} void main(){ vec3 d = normalize(vD), c; ${BACK} gl_FragColor = vec4(c, 1.0); }`,
  }));
  back.renderOrder = -5;
  scene.add(back);

  // ───── plantas, piedras y raíces ─────
  const free = (x, z) => { const a = x * Math.cos(TURN) - z * Math.sin(TURN), b = x * Math.sin(TURN) + z * Math.cos(TURN); return Math.abs(a) > 0.55 || Math.abs(b) > 0.42; };
  /** Lo alto nunca se planta entre la casa y quien mira. */
  const clear = (x, z, r, tall) => (tall ? !(z > 0.02 && Math.abs(x) < (r < 1 ? 0.62 : 0.85 + z * 0.35)) : !(z > 0.3 && Math.abs(x) < 0.26 && r < 1.1));
  const spot = (r0, r1, tall = false) => { for (let i = 0; i < 160; i++) { const a = between(0, 6.2832), r = Math.sqrt(between(r0 * r0, r1 * r1)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z) && clear(x, z, r, tall)) return [x, z]; } return [-r1, -0.1]; };
  const o = new THREE.Object3D(), tint = new THREE.Color();
  function sow(geo, mat, list) {
    const im = new THREE.InstancedMesh(flatUv(geo), mat, list.length);
    list.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(it.tilt || 0, it.a || 0, it.roll || 0, 'YXZ'); o.scale.set(...it.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.c) im.setColorAt(i, tint.set(it.c)); });
    im.frustumCulled = false; im.receiveShadow = true;
    scene.add(im);
    return im;
  }
  const blade = new THREE.PlaneGeometry(1, 1, 2, 5); blade.translate(0, 0.5, 0);
  const n = lite ? 0.6 : 1, tufts = [];
  /** Una mata: hojas en abanico desde un punto. `far` son las que solo se ven desde dentro. */
  const tuft = (r0, r1, k, h, w, cs, tilt = 0.5) => { const [x, z] = spot(r0, r1, h > 0.17); for (let i = 0; i < k; i++) tufts.push({ p: [x + between(-0.02, 0.02), FLOOR - 0.01, z + between(-0.02, 0.02)], a: between(0, 6.28), tilt: between(0.05, tilt), s: [w * between(0.7, 1.3), h * between(0.6, 1.25), h], c: cs[Math.floor(R() * cs.length)] }); };
  if (el === 'water') {
    const g = [0x2f7d4a, 0x4c9a55, 0x2a6b57, 0x7fae5a];
    for (let i = 0; i < 20 * n; i++) tuft(0.6, 0.84, 7, between(0.2, 0.46), 0.022, g, 0.35);
    for (let i = 0; i < 16 * n; i++) tuft(0.55, 0.84, 8, between(0.05, 0.11), 0.014, g, 0.8);
    for (let i = 0; i < 46 * n; i++) tuft(1.0, 2.6, 7, between(0.35, 0.95), 0.05, g, 0.35);
    sow(blade, skin({ rough: 0.6, side: THREE.DoubleSide, sway: 0.16 }), tufts);
    const rocks = []; for (let i = 0; i < 70 * n; i++) { const [x, z] = spot(0.5, i % 3 ? 0.85 : 2.2), s = between(0.015, 0.05); rocks.push({ p: [x, FLOOR + s * 0.2, z], a: between(0, 6), s: [s * 1.4, s, s * 1.2], c: [0x9a948a, 0x6f7672, 0xb59f7e][i % 3] }); }
    sow(new THREE.IcosahedronGeometry(1, 1), skin({ map: 'corteza', scale: 6, bump: 0.6 }), rocks);
    // Nenúfares del estanque, vistos desde abajo, con su tallo.
    const pads = [], stems = []; for (let i = 0; i < 20; i++) { const far = i > 7, a = i * 2.4 + 0.5, r = far ? between(1.0, 2.4) : between(0.28, 0.6), y = far ? between(0.95, 1.25) : Math.sqrt(0.84 - r * r) * between(0.86, 0.95), x = Math.cos(a) * r, z = Math.sin(a) * r, s = far ? between(0.13, 0.26) : between(0.08, 0.14); pads.push({ p: [x, y, z], a: between(0, 6), s: [s, s, s], c: [0x5d9c4a, 0x3f8446, 0x86ab4f][i % 3] }); if (free(x, z) && !(z > 0 && Math.abs(x) < 0.5 + z * 0.4)) stems.push({ p: [x, (y + FLOOR) / 2, z], s: [0.0035, y - FLOOR, 0.0035], c: 0x6f8f4c }); }
    const pad = new THREE.CircleGeometry(1, 22, 0.25, 5.8); pad.rotateX(-Math.PI / 2);
    sow(pad, skin({ rough: 1, side: THREE.DoubleSide, extra: 'diffuseColor.rgb *= 0.35 + 0.2 * n3(vWp * 24.0); totalEmissiveRadiance += diffuseColor.rgb * 0.5;' }), pads);
    sow(new THREE.CylinderGeometry(1, 1, 1, 5), skin({}), stems);
  }
  if (el === 'fire') {
    const g = [0x6d7a3a, 0x8a7a3c, 0x4f6a3c, 0x9a6a34];
    for (let i = 0; i < 9 * n; i++) tuft(0.62, 0.8, 11, between(0.09, 0.17), 0.026, g, 1.0);
    for (let i = 0; i < 20 * n; i++) tuft(1.1, 2.4, 11, between(0.16, 0.36), 0.05, g, 1.0);
    sow(blade, skin({ rough: 0.7, side: THREE.DoubleSide, sway: 0.04 }), tufts);
    const rocks = []; for (let i = 0; i < 90 * n; i++) { const [x, z] = spot(0.58, i % 2 ? 0.86 : 2.3), s = between(0.014, 0.05); rocks.push({ p: [x, FLOOR + s * 0.25, z], a: between(0, 6), tilt: between(0, 1), s: [s * 1.3, s, s], c: [0x3b302c, 0x54443c, 0x2a2422][i % 3] }); }
    sow(new THREE.IcosahedronGeometry(1, 0), skin({ map: 'corteza', scale: 5, bump: 0.8, extra: 'totalEmissiveRadiance += vec3(1.0, 0.2, 0.02) * smoothstep(0.66, 0.84, n3(vWp * 26.0)) * 0.9 * uFlick;' }), rocks);
  }
  if (el === 'earth') {
    const g = [0x4f7a2c, 0x6c9636, 0x86a744, 0x3c6428];
    for (let i = 0; i < 20 * n; i++) tuft(0.56, 0.82, 9, between(0.08, 0.2), 0.024, g, 0.95);
    for (let i = 0; i < 40 * n; i++) tuft(1.0, 2.5, 9, between(0.16, 0.42), 0.05, g, 0.95);
    // Bambú, como el que rodea la casa.
    const canes = []; for (let i = 0; i < 44; i++) { const near = i < 22, side = i < 10, x = near ? (side ? between(-0.72, -0.56) : between(-0.45, 0.62)) : between(-2.3, 2.3), z = near ? (side ? between(-0.35, 0.2) : between(-0.72, -0.6)) : between(-2.2, -0.9), h = near ? between(0.6, 0.95) * Math.sqrt(Math.max(0.2, 1 - x * x - z * z)) + 0.12 : between(1.3, 2.3), tl = between(-0.06, 0.06); canes.push({ p: [x, FLOOR, z], roll: tl, s: [near ? 0.0085 : 0.018, h, near ? 0.0085 : 0.018], c: [0x9aa648, 0xb0a04c, 0x7d9440][i % 3] }); for (let k = 0; k < (near ? 9 : 12); k++) { const y = h * between(0.3, 1); tufts.push({ p: [x - Math.sin(tl) * y, FLOOR + y, z], a: between(0, 6.28), tilt: between(0.7, 1.7), s: near ? [0.016, between(0.07, 0.13), 0.1] : [0.034, between(0.16, 0.3), 0.2], c: g[k % 4] }); } }
    const cane = new THREE.CylinderGeometry(1, 1, 1, 6); cane.translate(0, 0.5, 0);
    sow(cane, skin({ rough: 0.55, extra: 'diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.12, abs(fract(vWp.y * 9.0) - 0.5));' }), canes);
    sow(blade, skin({ rough: 0.7, side: THREE.DoubleSide, sway: 0.05 }), tufts);
    // Raíces que cuelgan de la bóveda.
    const roots = new THREE.Group();
    for (let i = 0; i < (lite ? 16 : 26); i++) {
      const far = i > 12, a = between(0, 6.28), r = far ? between(0.9, 2.2) : between(0.15, 0.62), top = far ? 2.0 : Math.sqrt(0.9 - r * r), len = far ? between(0.7, 1.3) : between(0.14, 0.42), pts = [];
      let x = Math.cos(a) * r, z = Math.sin(a) * r; if (far && z > 0.4) z = -z;
      for (let k = 0; k <= 6; k++) { pts.push(V(x, top - (len * k) / 6, z)); x += between(-0.035, 0.035) * (far ? 2 : 1); z += between(-0.035, 0.035) * (far ? 2 : 1); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, (far ? 0.016 : 0.008) * between(0.6, 1.4), 5);
      const p = tg.attributes.position, uv = tg.attributes.uv, c = new THREE.CatmullRomCurve3(pts), q = V();
      for (let j = 0; j < p.count; j++) { const t = uv.getX(j), k = 1 - t * 0.85; c.getPointAt(t, q); p.setXYZ(j, q.x + (p.getX(j) - q.x) * k, q.y + (p.getY(j) - q.y) * k, q.z + (p.getZ(j) - q.z) * k); }
      roots.add(mesh(tg, skin({ map: 'corteza', scale: 7, color: 0xc8a078, bump: 0.8 }), false));
    }
    scene.add(roots);
  }

  // ───── llamas (fuego) ─────
  if (el === 'fire') {
    const list = []; for (let i = 0; i < 34; i++) { const far = i > 15, a = far ? between(0, 6.28) : (i / 16) * 6.28 + 0.2, r = far ? between(1.1, 2.4) : between(0.7, 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r, front = z > 0.25; if (far && z > 0.5 && Math.abs(x) < 1.3) continue; list.push([x, FLOOR - 0.03, z, (far ? between(0.35, 0.8) : between(0.26, 0.5)) * (front ? 0.3 : 1), i * 1.7]); }
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); p.translate(0, 0.5, 0);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(0, 3))), 3));
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(3))), 2));
    g.instanceCount = list.length;
    const f = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aP; attribute vec2 aS; uniform float uWide; varying vec2 vUv; varying float vP; void main(){ vUv = uv; vP = aS.y; vec4 c = viewMatrix * vec4(aP, 1.0); float on = uWide < 0.5 && length(aP) > 1.0 ? 0.0 : 1.0; vec3 u = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; c.xyz += vec3(1.0, 0.0, 0.0) * position.x * aS.x * 0.85 * on + u * position.y * aS.x * on; gl_Position = projectionMatrix * c; }',
      fragmentShader: `varying vec2 vUv; varying float vP; uniform float uTime, uFlick; ${NOISE} void main(){ vec2 p = vec2(vUv.x - 0.5, vUv.y); float n = fbm(vec3(p.x * 3.4, p.y * 2.2 - uTime * 1.5, vP)) - 0.5; p.x += n * 0.42 * p.y; float w = 0.3 * (1.0 - p.y * 0.86) * smoothstep(-0.02, 0.16, p.y); float k = (1.0 - abs(p.x) / max(w, 0.001)) - p.y * 0.35 + n * 1.4; k = clamp(k, 0.0, 1.0) * smoothstep(1.0, 0.65, vUv.y); gl_FragColor = vec4(ember(k) * smoothstep(0.1, 0.75, k) * 1.6 * uFlick, 1.0); }` }));
    f.frustumCulled = false; f.renderOrder = 4;
    scene.add(f);
  }

  // ───── burbujas, brasas o esporas ─────
  {
    const N = Math.round({ water: 130, fire: 200, earth: 120 }[el] * n), a = new Float32Array(N * 3), s = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const t = between(0, 6.28), r = Math.sqrt(R()) * (i % 3 ? 0.8 : 2.2); a.set([Math.cos(t) * r, R(), Math.sin(t) * r], i * 3); s.set([R(), R(), i % 3 ? 0 : 1], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 3));
    const MOVE = {
      water: 'float l = fract(position.y + uTime * (0.05 + aS.x * 0.07)); p.x += sin(l * 14.0 + aS.y * 6.0) * 0.02; vA = 0.85 * smoothstep(0.0, 0.05, l); sz = 0.007 + 0.02 * aS.y * aS.y;',
      fire: 'float l = fract(position.y + uTime * (0.1 + aS.x * 0.16)); p.x += sin(l * 9.0 + aS.y * 6.0) * 0.09 * l; p.z += cos(l * 8.0 + aS.x * 6.0) * 0.08 * l; vA = (1.0 - l) * 1.6; sz = 0.005 + 0.011 * aS.y; ',
      earth: 'float l = fract(position.y - uTime * (0.008 + aS.x * 0.012)); p.x += sin(uTime * 0.3 + aS.y * 40.0) * 0.05; vA = 0.3 + 0.5 * sin(uTime * (0.7 + aS.x) + aS.y * 30.0); sz = 0.004 + 0.008 * aS.y; ',
    }[el];
    const DRAW = {
      water: 'float r = length(q) * 2.0; if (r > 1.0) discard; float e = smoothstep(0.6, 0.95, r) * 0.75 + smoothstep(0.3, 0.05, length(q - vec2(-0.16, -0.18))) * 1.2; gl_FragColor = vec4(vec3(0.6, 0.95, 0.95) * e * vA, 1.0);',
      fire: 'float r = 1.0 - min(length(q) * 2.0, 1.0); gl_FragColor = vec4(mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.75, 0.3), vA * 0.6) * r * r * vA * 3.2, 1.0);',
      earth: 'float r = 1.0 - min(length(q) * 2.0, 1.0); gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * r * r * max(vA, 0.0) * 1.3, 1.0);',
    }[el];
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aS; uniform float uTime, uPx, uWide; varying float vA; void main(){ vec3 p = position; float sz; ${MOVE} float rr = length(p.xz), top = mix(sqrt(max(0.9 - rr * rr, 0.0)), 1.6, uWide); p.y = ${FLOOR.toFixed(2)} + l * (top - (${FLOOR.toFixed(2)})); if (aS.z > 0.5 && uWide < 0.5) vA = 0.0; vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = vA <= 0.0 ? 0.0 : sz * uPx / -m.z; }`,
      fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; ${DRAW} }` }));
    pts.frustumCulled = false; pts.renderOrder = 6;
    scene.add(pts);
  }

  // ───── peces del estanque (agua) ─────
  let fish = null;
  if (el === 'water') {
    const g = new THREE.SphereGeometry(1, 10, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < -0.55) { const k = (-0.55 - x) / 0.45; x -= k * 0.55; y *= 0.35 + k * 3.4; z *= 0.25; } p.setXYZ(i, x, y * 0.42, z * 0.26); }
    fish = new THREE.InstancedMesh(g, skin({ rough: 0.4, extra: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.92, 0.86), smoothstep(0.5, 0.62, n3(vWp * 16.0)) * 0.6);' }), 7);
    for (let i = 0; i < 7; i++) fish.setColorAt(i, tint.set([0xf0703a, 0xf4a25a, 0xe88a3c, 0xf0703a, 0xf4c07a, 0xf08a4a, 0xe8623a][i]));
    fish.frustumCulled = false;
    scene.add(fish);
  }

  // ───── luz ─────
  scene.add(new THREE.HemisphereLight(...look.hemi));
  const sun = new THREE.DirectionalLight(look.sun[0], look.sun[1]);
  sun.position.copy(look.sun[2]); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.006; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.5, far: 5 });
  scene.add(sun);
  const lamps = [];
  if (el === 'fire') [[-0.75, -0.1, 0.45, 2.2], [0.72, -0.1, 0.4, 2.0], [0, 0.1, -0.7, 1.4]].forEach(([x, y, z, i]) => { const l = new THREE.PointLight(0xff6a22, i, 2.4, 1.6); l.position.set(x, y, z); l.userData.i = i; lamps.push(l); scene.add(l); });
  const door = new THREE.PointLight(0xffa04a, 0.3, 0.9, 1.8); door.position.set(-0.22, FLOOR + 0.14, 0.52); scene.add(door);

  function update(t, wide) {
    U.uTime.value = t; U.uWide.value = wide ? 1 : 0;
    back.scale.setScalar(wide ? 6 : 0.985);
    land.scale.set(wide ? 5 : 0.853, 1, wide ? 5 : 0.853); bowl.visible = !wide;
    const f = el === 'fire' ? 0.86 + 0.14 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + 0.09 * Math.sin(t * 23.7) : 1;
    U.uFlick.value = f; lamps.forEach((l, i) => { l.intensity = l.userData.i * (f + 0.12 * Math.sin(t * 9 + i * 2)); });
    if (fish) for (let i = 0; i < 7; i++) {
      const v = t * (0.16 + i * 0.017) * (i % 2 ? 1 : -1) + i * 1.9, r = 0.66 + 0.07 * Math.sin(i * 5 + t * 0.2), s = 0.03 + 0.007 * (i % 3), y = -0.24 + 0.09 * i + 0.03 * Math.sin(t * 0.5 + i), k = Math.min(1, Math.sqrt(Math.max(0.84 - y * y, 0.1)) / 0.78);
      const z = Math.sin(v) * r * k; // en la tarjeta, ninguno se pega al cristal de enfrente
      if (!wide) o.scale.setScalar(s * Math.min(1, Math.max(0, (0.42 - z) / 0.12))); else o.scale.setScalar(s);
      o.position.set(Math.cos(v) * r * k, y, z); o.rotation.set(0, -v + (i % 2 ? -Math.PI / 2 : Math.PI / 2) + 0.16 * Math.sin(t * 7 + i), 0); o.updateMatrix(); fish.setMatrixAt(i, o.matrix);
    }
    if (fish) fish.instanceMatrix.needsUpdate = true;
  }
  return { scene, U, update, el };
}
