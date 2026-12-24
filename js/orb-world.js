// El mundo dentro de cada esfera: la casita (modelada en 3D Builds a partir de las fotos), su suelo, plantas y partículas.
import * as THREE from 'three';
import { NOISE, GATE, TONE } from './orb-shaders.js?v=9';
import { SLOTS, burst, flowers } from './orb-touch.js?v=9';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FLOOR = -0.43;
const TURN = 0.64; // giro de la casa: la esquina que se reconoce en su foto queda al frente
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
  water: { fog: 0x0b4148, k: 0.42, hemi: [0x8fd0cc, 0x2a4a3c, 1.45], sun: [0xeafff6, 3.6, V(-0.9, 2.2, 1.9)] },
  fire: { fog: 0x2a1009, k: 0.24, hemi: [0x5d6f8f, 0x5a2e1a, 0.68], sun: [0xc4d2ee, 1.0, V(-1.4, 1.6, 1.7)] }, // noche fría: lo cálido lo ponen las llamas
  earth: { fog: 0x1c1a0e, k: 0.36, hemi: [0xd6dcc0, 0x332a18, 1.1], sun: [0xffe6bd, 3.4, V(1.1, 2.3, 1.5)] },
};

export async function loadKit() {
  const tl = new THREE.TextureLoader(), cache = {};
  const tex = (n) => (cache[n] ||= Object.assign(tl.load(`assets/tex/${n}.webp`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }));
  const M = 256, m = (a) => ((a % M) + M) % M, data = new Uint8Array(M * M * 4), r = dice(7), base = Float32Array.from({ length: M * M }, () => r() * 255);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4; data[i] = base[y * M + x]; data[i + 1] = base[m(y - 17) * M + m(x - 37)]; data[i + 3] = 255; }
  const noise = new THREE.DataTexture(data, M, M);
  Object.assign(noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  // Una foto del jardín se refleja en el agua.
  const garden = await tl.loadAsync('assets/tex/jardin.webp?v=9');
  Object.assign(garden, { colorSpace: THREE.SRGBColorSpace, mapping: THREE.EquirectangularReflectionMapping, wrapS: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const raw = (n) => (cache[`${n}-raw`] ||= Object.assign(tl.load(`assets/tex/${n}.webp?v=9`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }));
  return { tex, raw, noise, garden };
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

/** Lo que sobresale del terrón: pasto, musgo alto y raicillas. Se dibuja encima de la esfera ya resuelta. */
function buildOuter(kit, lite, u) {
  const R = dice(91), N = lite ? 3200 : 7000, roots = lite ? 90 : 170, dir = new Float32Array((N + roots) * 3), sd = new Float32Array((N + roots) * 4);
  for (let i = 0; i < N + roots; i++) {
    const y = i < N ? 1 - 2 * Math.pow(R(), 1.35) : 0, a = i < N ? R() * 6.2832 : -0.75 + R() * 4.64, r = Math.sqrt(1 - y * y); // las raíces solo por arriba y los lados
    dir.set([Math.cos(a) * r, i < N ? y : Math.sin(a), i < N ? Math.sin(a) * r : 0], i * 3); sd.set([R(), R(), R(), i < N ? 0 : 1], i * 4);
  }
  const b = new THREE.PlaneGeometry(1, 1, 1, 6), g = new THREE.InstancedBufferGeometry(); b.translate(0, 0.5, 0);
  g.index = b.index; g.setAttribute('position', b.attributes.position);
  g.setAttribute('aD', new THREE.InstancedBufferAttribute(dir, 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4)); g.instanceCount = N + roots;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 aD; attribute vec4 aS; uniform float uTime, uPx, uHover; uniform vec3 uPt; uniform vec4 uLast; varying vec3 vW, vC; varying float vX; ${NOISE} ${GATE}
      void main(){ float y = position.y; vec3 p, n, side, col; float w; vX = position.x * 2.0;
        if (aS.w < 0.5) {
          n = normalize(aD); float ga = gate(n), my = mossy(n), on = step(RIM + 0.02, ga) * smoothstep(0.46, 0.54, my + (aS.z - 0.5) * 0.12), lip = smoothstep(0.28, 0.0, ga - RIM);
          float R = 1.0 + 0.07 * (fbm(n * 4.2) - 0.5), len = (0.035 + 0.085 * aS.x * aS.x) * (0.45 + 0.85 * max(n.y, 0.0) + 0.5 * lip * step(0.0, n.y)) * on;
          vec3 t = normalize(cross(n, vec3(aS.y - 0.5, aS.z - 0.5, aS.x - 0.4))); float g = 0.35 + aS.z * 0.6;
          p = n * (R - 0.012) + (n * y * (1.0 - 0.25 * y) + t * y * y * g + vec3(0.0, -0.5, 0.0) * y * y * g + t * y * y * sin(uTime * 1.2 + n.x * 6.0 + n.z * 5.0) * 0.12) * len;
          { vec3 v = n - uPt, l = n - uLast.xyz; float ag = uTime - uLast.w, dl = length(l), wv = (dl - ag * 1.2) * 4.0, wind = ag > 0.0 && ag < 3.0 ? exp(-wv * wv - ag * 1.1) : 0.0, dv = dot(v, v); // se aparta del dedo; el toque pasa como una ráfaga
            p += ((v / sqrt(dv + 0.01) - n * 0.45) * exp(-dv * 7.0) * uHover * 1.5 + (l / max(dl, 0.05) - n * 0.4) * wind * 1.3) * y * y * len; }
          side = normalize(cross(n, t)); w = max(0.0085 * (0.7 + 0.6 * aS.y), uPx * 2.6) * (1.0 - y * 0.75) * on;
          col = mix(vec3(0.030, 0.050, 0.010), mix(vec3(0.17, 0.23, 0.045), vec3(0.31, 0.30, 0.08), aS.z * aS.z), y); col = mix(col, vec3(0.30, 0.21, 0.09) * (0.3 + y), step(0.9, aS.y));
          col *= vec3(1.0, 0.92, 0.75) * max(dot(normalize(n + t * 0.4), normalize(vec3(-0.45, 0.8, 0.62))), 0.0) * 2.7 + vec3(0.20, 0.25, 0.28) * (0.55 + 0.45 * n.y);
        } else {                                              // raicillas que cuelgan del borde del corte
          vec2 q = aD.xy; float th = RIM - 0.03 - aS.x * 0.10; vec3 d0 = normalize(vec3(q * sin(th), cos(th))); th -= jag(d0); n = normalize(vec3(q * sin(th), cos(th) + 0.05));
          float len = 0.04 + 0.13 * aS.y * aS.y; p = n * (0.99 - aS.x * 0.05) + vec3((sin(y * 6.0 + aS.z * 30.0) * 0.12 + sin(y * 15.0 + aS.x * 40.0) * 0.05) * y * 1.0 + (aS.z - 0.5) * 0.7 * y, -y, 0.012 + 0.02 * y) * len;
          p.x += sin(uTime * 0.7 + aS.z * 20.0) * 0.004 * y * y; side = vec3(1.0, 0.0, 0.0); w = max(0.0045 + 0.007 * aS.z * aS.z, uPx * 2.0) * (1.0 - y * 0.75);
          col = mix(vec3(0.030, 0.016, 0.008), vec3(0.085, 0.048, 0.024), aS.y) * (1.25 - 0.4 * y);
        }
        p += side * position.x * w; vW = p; vC = col; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vW, vC; varying float vX; uniform vec3 uCam; uniform float uFade; ${TONE}
      void main(){ vec3 rd = normalize(vW - uCam); float tb = -dot(uCam, rd); if (distance(vW, uCam) > tb && length(uCam + rd * tb) < 0.985) discard; // detrás de la bola
        float a = clamp((1.0 - abs(vX)) / max(fwidth(vX), 1e-4), 0.0, 1.0) * uFade; if (a < 0.15) discard; gl_FragColor = vec4(toScreen(vC) * a, a); }` }));
  m.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(m);
  return { scene, u };
}

export async function buildWorld(el, id, kit, { lite = false, touch } = {}) {
  const look = LOOK[el], R = dice({ water: 11, fire: 23, earth: 37 }[el]), between = (a, b) => a + (b - a) * R();
  const scene = new THREE.Scene();
  const U = { uTime: { value: 0 }, uNoise: { value: kit.noise }, uFogC: { value: new THREE.Color(look.fog) }, uFog: { value: new THREE.Vector2(3.8, look.k) }, uWide: { value: 0 }, uFlick: { value: 1 }, uPx: { value: 400 }, ...touch };
  const FOG = 'gl_FragColor.rgb = mix(uFogC, gl_FragColor.rgb, exp(-uFog.y * pow(max(distance(vWp, cameraPosition) - uFog.x, 0.0), 1.25)));';

  /** Material estándar con textura por los tres ejes, relieve, cáusticas y la bruma del elemento. */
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
            transformed.z += y * y * (0.32 + 0.12 * sin(ph)) + y * y * sin(uTime * 1.1 + ph + y * 2.0) * ${sway.toFixed(3)}${el === 'water' ? ' + y * sin(uTime * 0.9 + ph - y * 5.5) * 0.045' : ''};
            transformed.x += y * y * cos(uTime * 0.8 + ph) * ${(sway * 0.7).toFixed(3)}; }` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWp = (modelMatrix * w).xyz;${sway ? `
          #ifdef USE_INSTANCING
            { vec2 v = instanceMatrix[3].xz - uLast.xz; float a = uTime - uLast.w, d = dot(v, v); // se mecen al tocar cerca
              if (a > 0.0 && a < 4.0) { vec3 mv = vec3(v.x, -0.25 * sqrt(d), v.y) / sqrt(d + 0.01) * uv.y * uv.y * length(instanceMatrix[1].xyz) * 0.75 * exp(-d * 1.6 - a * 1.2) * smoothstep(0.0, 0.18, a) * cos(max(a - 0.18, 0.0) * 5.0); vWp += mv; mvPosition.xyz += (viewMatrix * vec4(mv, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; } }
          #endif
` : ''} }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vWp; varying float vH, vU; uniform float uTime, uFlick, uWide; uniform vec3 uFogC; uniform vec2 uFog; uniform sampler2D uTex, uMoss; ${NOISE}
          float gH = 0.0; vec3 gN;
          vec3 relief(vec3 p, vec3 n, float h){ vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }`)
        .replace('#include <map_fragment>', `if (uWide < 0.5 && dot(vWp, vWp) > 0.97) discard; // lo lejano solo existe desde dentro
          gN = normalize(cross(dFdx(vWp), dFdy(vWp)));
          ${map ? `{ vec3 b = pow(abs(gN), vec3(6.0)); b /= b.x + b.y + b.z; vec3 q = vWp * ${scale.toFixed(2)};
            vec3 t = texture2D(uTex, q.zy).rgb * b.x + texture2D(uTex, q.xz).rgb * b.y + texture2D(uTex, q.xy).rgb * b.z;
            diffuseColor.rgb *= t; gH = dot(t, vec3(0.4)); }` : ''}
          diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(${(FLOOR - 0.02).toFixed(2)}, ${(FLOOR + 0.16).toFixed(2)}, vWp.y);
          ${leaf ? 'diffuseColor.rgb *= (0.30 + 0.85 * smoothstep(0.0, 0.85, vH)) * (0.86 + 0.14 * sin(vU * 75.0)) * (0.72 + 0.56 * n3(vWp * 17.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.012, smoothstep(0.07, 0.02, abs(vU - 0.5))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.13, 0.05), smoothstep(0.80, 1.0, vH + (n3(vWp * 30.0) - 0.5) * 0.3) * 0.55); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 0.85, 0.3) * LEAFLIT * vH;'.replace('LEAFLIT', { water: '0.55', fire: '0.05', earth: '0.35' }[el]) : ''}
          ${extra}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${bump ? `normal = relief(-vViewPosition, normal, gH * ${(bump * 0.02).toFixed(4)});` : ''}`)
        .replace('#include <opaque_fragment>', `${el === 'water' ? 'outgoingLight += diffuseColor.rgb * vec3(0.75, 1.0, 0.92) * caustic(vWp.xz * 0.85 + vWp.y * 0.3, uTime * 0.55) * (0.28 + 0.72 * max(gN.y, 0.0)) * 1.35;' : ''}\n#include <opaque_fragment>\n${FOG}`);
    };
    m.customProgramCacheKey = () => [el, map, scale, bump, sway, bend, leaf, extra].join('|');
    return m;
  }
  const flatUv = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(flatUv(g), m); o.castShadow = cast; o.receiveShadow = true; return o; };

  // ───── la casita ─────
  const home = new THREE.Group();
  home.position.y = FLOOR; home.rotation.y = TURN;
  for (const [slot, g] of await loadHouse(id)) {
    let m;
    if (slot === 'glow' || slot === 'lamp') m = skin({ color: 0x000000, emissive: slot === 'lamp' ? 0xffc27a : 0xff9b45, emissiveIntensity: slot === 'lamp' ? 2.6 : 1.15, extra: slot === 'glow' ? 'totalEmissiveRadiance *= (0.30 + 0.95 * n3(vWp * vec3(17.0, 11.0, 17.0)) + 0.5 * smoothstep(0.6, 0.9, n3(vWp * 31.0))) * uFlick;' : 'totalEmissiveRadiance *= uFlick;' });
    else if (slot === 'glass') m = skin({ color: 0x9fc4c4, rough: 0.12, metal: 0.1, transparent: true, opacity: 0.24, depthWrite: false });
    else { const [map, scale, color, rough, bump, metal = 0] = HOUSE[el][slot] || HOUSE[el].stucco; m = skin({ map, scale, color, rough, bump, metal }); }
    home.add(mesh(g, m, slot !== 'glass' && slot !== 'glow'));
  }
  scene.add(home);

  // ───── suelo ─────
  const ground = new THREE.RingGeometry(0.0001, 1, 56, 22); ground.rotateX(-Math.PI / 2);
  { const p = ground.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, r < 0.7 ? 0 : -(r - 0.7) * 0.18 + Math.sin(x * 19) * Math.cos(z * 17) * 0.012 * (r - 0.7) * 3); } ground.computeVertexNormals(); }
  const GROUND = {
    water: { color: 0xb8c9ad, extra: 'float gr = n3(vWp * 160.0); vec3 sand = mix(vec3(0.24, 0.215, 0.15), vec3(0.42, 0.39, 0.29), n3(vWp * 6.0)) * (0.72 + 0.5 * gr); sand = mix(sand, vec3(0.10, 0.12, 0.07), smoothstep(0.52, 0.75, fbm(vWp * 4.0 + 2.0)) * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, sand, 0.86); totalEmissiveRadiance += sand * vec3(0.42, 0.66, 0.60) * smoothstep(-0.44, -0.50, vWp.y) * (1.0 - uWide); gH = gH * 0.25 + gr * 0.10 + 0.42 * sin(vWp.x * 26.0 + vWp.z * 60.0 + n3(vWp * 4.5) * 9.0) * smoothstep(0.25, 0.6, n3(vWp * 3.0 + 1.0));' },
    fire: { color: 0x8a6a58, extra: '{ float ash = fbm(vWp * vec3(9.0, 1.0, 9.0)); float d = smoothstep(0.50, 0.70, length(vWp.xz * vec2(0.9, 1.1)) + (ash - 0.5) * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012), vec3(0.16, 0.15, 0.145), smoothstep(0.5, 0.75, ash)), d * 0.85); float co = smoothstep(0.62, 0.86, n3(vWp * vec3(30.0, 6.0, 30.0))) * smoothstep(0.62, 0.78, n3(vWp * vec3(3.4, 1.0, 3.4) + 3.0)); totalEmissiveRadiance += ember(co * (0.62 + 0.3 * sin(uTime * 1.3 + n3(vWp * 8.0) * 12.0))) * d * 2.2; }' },
    earth: { map: 'terron', scale: 1.6, bump: 2.2, color: 0xffffff, extra: '{ vec3 ms = texture2D(uMoss, vWp.xz * 1.9).rgb; float m = smoothstep(0.43, 0.56, fbm(vWp * 4.0) * 0.8 + n3(vWp * 34.0) * 0.2); diffuseColor.rgb = mix(diffuseColor.rgb * 0.85, ms * 1.15, m); gH = mix(gH, dot(ms, vec3(1.3)), m); }' },
  }[el];
  const land = mesh(ground, skin({ map: 'suelo', scale: 1.5, rough: 0.95, bump: 1.2, ...GROUND }), false);
  land.position.y = FLOOR;
  scene.add(land);
  // Bajo el suelo, la esfera va llena hasta el fondo.
  const cut = Math.acos((FLOOR - 0.045) / 0.975), bowl = mesh(new THREE.SphereGeometry(0.975, 56, 14, 0, Math.PI * 2, cut, Math.PI - cut), land.material, false);
  scene.add(bowl);

  // ───── fondo: el interior de la esfera ─────
  const BACK = {
    water: 'float y = d.y * 0.5 + 0.5; c = mix(vec3(0.002, 0.020, 0.024), vec3(0.018, 0.135, 0.145), smoothstep(0.15, 1.0, y)); c = mix(c, vec3(0.0034, 0.053, 0.065), smoothstep(0.22, 0.0, abs(d.y)) * uWide); c += vec3(0.12, 0.34, 0.33) * pow(y, 8.0); c += vec3(0.3, 0.7, 0.66) * caustic(d.xz * 0.9 / (0.6 + abs(d.y)), uTime * 0.5) * smoothstep(0.25, 0.95, d.y) * 0.7;',
    fire: 'float f = fbm(vec3(d.x * 2.6, d.y * 1.5 - uTime * 0.55, d.z * 2.6)); c = mix(vec3(0.0035, 0.0045, 0.009), vec3(0.023, 0.0052, 0.0027), smoothstep(0.42, 0.0, d.y)); c += vec3(0.036, 0.011, 0.004) * smoothstep(0.42, 0.72, fbm(vec3(d.x * 3.0, d.y * 7.0 - uTime * 0.05, d.z * 3.0))) * smoothstep(0.5, 0.1, d.y); float k = clamp((fbm(vec3(d.x * 4.2, d.y * 2.0 - uTime * 0.8, d.z * 4.2)) - 0.5) * 3.0 + 0.1 - d.y * 1.1, 0.0, 1.0) * (1.0 - uWide); c += ember(k) * k * 0.7 * uFlick; vec3 g = d * 60.0; float st = smoothstep(0.86, 0.95, n3(g)) * smoothstep(0.15, 0.5, d.y); c += vec3(1.0, 0.8, 0.6) * st * 0.35 * uWide;',
    earth: 'vec3 b = pow(abs(d), vec3(5.0)); b /= b.x + b.y + b.z; vec3 q = d * mix(1.1, 4.5, uWide); c = texture2D(uSoil, q.zy).rgb * b.x + texture2D(uSoil, q.xz).rgb * b.y + texture2D(uSoil, q.xy).rgb * b.z; c *= 0.16; c *= 0.5 + n3(d * 7.0); float m = smoothstep(0.5, 0.7, fbm(d * 4.0 + 3.0) + d.y * 0.12); c = mix(c, vec3(0.03, 0.06, 0.012), m * 0.35); c = mix(c, vec3(0.0116, 0.0103, 0.0044) + vec3(0.02, 0.028, 0.012) * n3(vec3(d.x * 26.0, d.y * 2.0, d.z * 26.0)) * smoothstep(-0.05, 0.4, d.y), uWide); c += vec3(0.55, 0.46, 0.26) * pow(max(dot(d, normalize(vec3(0.35, 0.9, -0.1))), 0.0), 22.0);',
  }[el];
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uSoil: { value: kit.tex('terron') } },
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
  const distant = []; // lo que sólo existe desde dentro no se calcula en la tarjeta
  function sow(geo, mat, all) {
    const near = all.filter((it) => Math.hypot(...it.p) <= 1.05), far = all.filter((it) => Math.hypot(...it.p) > 1.05);
    if (near.length) plant(geo, mat, near);
    if (far.length) distant.push(plant(geo, mat, far));
  }
  function plant(geo, mat, list) {
    const im = new THREE.InstancedMesh(flatUv(geo), mat, list.length);
    list.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(it.tilt || 0, it.a || 0, it.roll || 0, 'YXZ'); o.scale.set(...it.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.c) im.setColorAt(i, tint.set(it.c)); });
    im.frustumCulled = false; im.receiveShadow = true;
    scene.add(im);
    return im;
  }
  const blade = new THREE.PlaneGeometry(1, 1, 2, lite ? 5 : 7); blade.translate(0, 0.5, 0);
  /** Canto rodado o piedra: una bola abollada, distinta por cada lado. */
  const stone = (k) => { const s = new THREE.IcosahedronGeometry(1, k), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.16 * Math.sin(x * 2.3 + 1) * Math.cos(z * 2.9) + 0.10 * Math.sin(y * 4.1 + x * 3.3) + 0.05 * Math.sin(z * 8.3 + y * 6.1); p.setXYZ(i, x * f, y * f, z * f); } return s; };
  const n = lite ? 0.6 : 1, tufts = [];
  /** Una mata: hojas en abanico desde un punto. `far` son las que solo se ven desde dentro. */
  const tuft = (r0, r1, k, h, w, cs, tilt = 0.5) => { const [x, z] = spot(r0, r1, h > 0.17); for (let i = 0; i < k; i++) tufts.push({ p: [x + between(-0.02, 0.02), FLOOR - 0.01, z + between(-0.02, 0.02)], a: between(0, 6.28), tilt: between(0.05, tilt), s: [w * between(0.7, 1.3), h * between(0.6, 1.25), h], c: cs[Math.floor(R() * cs.length)] }); };
  if (el === 'water') {
    const g = [0x4d6b2e, 0x6b7f34, 0x3c5a34, 0x86863c, 0x55702c];
    for (let i = 0; i < 34 * n; i++) tuft(0.6, 0.84, 9, between(0.18, 0.46), 0.0105, g, 0.3);
    for (let i = 0; i < 30 * n; i++) tuft(0.55, 0.84, 10, between(0.04, 0.10), 0.006, g, 0.8);
    for (let i = 0; i < 90 * n; i++) tuft(1.0, 2.7, 9, between(0.35, 1.0), 0.022, g, 0.3);
    sow(blade, skin({ rough: 0.42, side: THREE.DoubleSide, sway: 0.13, leaf: true }), tufts);
    const rocks = []; for (let i = 0; i < 70 * n; i++) { const [x, z] = spot(0.5, i % 3 ? 0.85 : 2.2), s = between(0.015, 0.05); rocks.push({ p: [x, FLOOR + s * 0.2, z], a: between(0, 6), s: [s * 1.4, s, s * 1.2], c: [0x9a948a, 0x6f7672, 0xb59f7e][i % 3] }); }
    sow(stone(3), skin({ map: 'cal', scale: 6, bump: 0.9, extra: 'diffuseColor.rgb *= 0.55 + 0.7 * n3(vWp * 45.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.075, 0.025), smoothstep(0.45, 0.7, n3(vWp * 14.0) * 0.6 + gN.y * 0.35) * 0.75);' }), rocks);
    // Nenúfares del estanque, vistos desde abajo, con su tallo.
    const pads = [], stems = []; for (let i = 0; i < 20; i++) { const far = i > 7, a = i * 2.4 + 0.5, r = far ? between(1.0, 2.4) : between(0.28, 0.6), y = far ? between(0.95, 1.25) : Math.sqrt(0.84 - r * r) * between(0.86, 0.95), x = Math.cos(a) * r, z = Math.sin(a) * r, s = far ? between(0.13, 0.26) : between(0.08, 0.14); pads.push({ p: [x, y, z], a: between(0, 6), s: [s, s, s], c: [0x5d9c4a, 0x3f8446, 0x86ab4f][i % 3] }); if (free(x, z) && !(z > 0 && Math.abs(x) < 0.5 + z * 0.4)) stems.push({ p: [x, (y + FLOOR) / 2, z], s: [0.0035, y - FLOOR, 0.0035], c: 0x6f8f4c }); }
    const pad = new THREE.CircleGeometry(1, 22, 0.25, 5.8); pad.rotateX(-Math.PI / 2);
    sow(pad, skin({ rough: 1, side: THREE.DoubleSide, extra: 'diffuseColor.rgb *= 0.35 + 0.2 * n3(vWp * 24.0); totalEmissiveRadiance += diffuseColor.rgb * 0.5;' }), pads);
    sow(new THREE.CylinderGeometry(1, 1, 1, 5), skin({}), stems);
  }
  if (el === 'fire') {
    const g = [0x4a4a24, 0x6a5426, 0x3c4426, 0x7a5a2c];
    for (let i = 0; i < 26 * n; i++) tuft(0.62, 0.8, 14, between(0.05, 0.13), 0.0055, g, 0.9);
    for (let i = 0; i < 60 * n; i++) tuft(1.1, 2.6, 16, between(0.14, 0.34), 0.012, g, 0.9);
    sow(blade, skin({ rough: 0.8, side: THREE.DoubleSide, sway: 0.04, leaf: true }), tufts);
    const rocks = []; for (let i = 0; i < 90 * n; i++) { const [x, z] = spot(0.58, i % 2 ? 0.86 : 2.3), s = between(0.014, 0.05); rocks.push({ p: [x, FLOOR + s * 0.25, z], a: between(0, 6), tilt: between(0, 1), s: [s * 1.3, s, s], c: [0x3b302c, 0x54443c, 0x2a2422][i % 3] }); }
    sow(stone(2), skin({ map: 'corteza', scale: 5, bump: 1.2, extra: 'diffuseColor.rgb *= 0.5; totalEmissiveRadiance += ember(smoothstep(0.60, 0.88, n3(vWp * 34.0)) * (0.7 + 0.2 * sin(uTime * 1.7 + vWp.x * 30.0))) * 1.5 * smoothstep(0.3, -0.5, gN.y);' }), rocks);
  }
  if (el === 'earth') {
    const g = [0x4a6424, 0x66792e, 0x7c8838, 0x38502a, 0x8a8440];
    for (let i = 0; i < 46 * n; i++) tuft(0.55, 0.82, 13, between(0.05, 0.15), 0.0065, g, 0.8);
    for (let i = 0; i < 9 * n; i++) tuft(0.6, 0.82, 9, between(0.12, 0.2), 0.02, g, 0.95);
    for (let i = 0; i < 110 * n; i++) tuft(0.95, 2.6, 14, between(0.10, 0.30), 0.012, g, 0.8);
    for (let i = 0; i < 26 * n; i++) tuft(1.1, 2.6, 10, between(0.25, 0.5), 0.045, g, 0.95);
    // Bambú, como el que rodea la casa.
    const canes = []; for (let i = 0; i < 44; i++) { const near = i < 22, side = i < 10, x = near ? (side ? between(-0.72, -0.56) : between(-0.45, 0.62)) : between(-2.3, 2.3), z = near ? (side ? between(-0.35, 0.2) : between(-0.72, -0.6)) : between(-2.2, -0.9), h = near ? between(0.6, 0.95) * Math.sqrt(Math.max(0.2, 1 - x * x - z * z)) + 0.12 : between(1.3, 2.3), tl = between(-0.06, 0.06); canes.push({ p: [x, FLOOR, z], roll: tl, s: [near ? 0.0085 : 0.018, h, near ? 0.0085 : 0.018], c: [0x9aa648, 0xb0a04c, 0x7d9440][i % 3] }); for (let k = 0; k < (near ? 9 : 12); k++) { const y = h * between(0.3, 1); tufts.push({ p: [x - Math.sin(tl) * y, FLOOR + y, z], a: between(0, 6.28), tilt: between(0.7, 1.7), s: near ? [0.016, between(0.07, 0.13), 0.1] : [0.034, between(0.16, 0.3), 0.2], c: g[k % 4] }); } }
    const cane = new THREE.CylinderGeometry(1, 1, 1, 6); cane.translate(0, 0.5, 0);
    sow(cane, skin({ rough: 0.55, extra: 'diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.12, abs(fract(vWp.y * 9.0) - 0.5));' }), canes);
    sow(blade, skin({ rough: 0.55, side: THREE.DoubleSide, sway: 0.05, leaf: true }), tufts);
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
    const list = []; for (let i = 0; i < 34; i++) { const far = i > 15, a = far ? between(0, 6.28) : (i / 16) * 6.28 + 0.2, r = far ? between(1.1, 2.4) : between(0.7, 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r, front = z > 0.25; if (far && z > 0.5 && Math.abs(x) < 1.3) continue; list.push([x, FLOOR - 0.03, z, (far ? between(0.5, 1.15) : between(0.30, 0.56)) * (front ? 0.3 : 1), i * 1.7]); }
    for (let i = 0; i < SLOTS; i++) list.push([100 + i, 0, 0, 0.46, 60 + i * 2.3]); // las que se encienden con el dedo
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); p.translate(0, 0.5, 0);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(0, 3))), 3));
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(3))), 2));
    g.instanceCount = list.length;
    const f = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 aP; attribute vec2 aS; uniform float uWide, uTime; uniform vec4 uTch[8], uLast; varying vec2 vUv; varying float vP; void main(){ vUv = uv; vP = aS.y; vec3 P = aP; float on = uWide < 0.5 && length(aP) > 1.0 ? 0.0 : 1.0; if (aP.x > 50.0) { vec4 T = uTch[int(aP.x - 99.5)]; float a = uTime - T.w, r = max(length(T.xz), 0.01); P = vec3(T.x * max(1.0, 0.76 / r), -0.46, T.z * max(1.0, 0.76 / r)); on *= a > 0.0 ? smoothstep(0.0, 0.45, a) * smoothstep(6.5, 3.5, a) * (P.z > 0.0 && abs(P.x) < 0.6 ? 0.62 : 1.0) : 0.0; } else { vec2 v = aP.xz - uLast.xz; float a = uTime - uLast.w; if (a > 0.0 && a < 3.0) on *= 1.0 + 0.4 * exp(-dot(v, v) * 1.5 - a * 1.2) * smoothstep(0.0, 0.2, a); } vec4 c = viewMatrix * vec4(P, 1.0); vec3 u = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; c.xyz += vec3(1.0, 0.0, 0.0) * position.x * aS.x * 1.15 * on + u * position.y * aS.x * on; gl_Position = projectionMatrix * c; }',
      fragmentShader: `varying vec2 vUv; varying float vP; uniform float uTime, uFlick; ${NOISE} void main(){ float y = vUv.y, x = vUv.x * 2.0 - 1.0, t = uTime; // el mismo fuego de la esfera, en una hoguera
        vec2 q = vec2(x * 1.55, y * 1.75 - t * 1.25); float w = n3(vec3(q * 0.8, vP + t * 0.15)); q.x += (w - 0.5) * 1.5 * (0.06 + y); q.y += w * 0.5;
        float n = n3(vec3(q * 1.5, vP)) * 0.52 + n3(vec3(q * vec2(4.2, 3.0) - vec2(0.0, t * 1.0), vP + 5.0)) * 0.30 + n3(vec3(q * vec2(10.0, 6.5) - vec2(0.0, t * 1.9), vP + 9.0)) * 0.18;
        float wd = 0.80 * pow(max(1.0 - y, 0.0), 0.6) * smoothstep(-0.03, 0.16, y - 0.05 * (1.0 - x * x)) + 0.02, e = abs(x) / wd;
        float k = clamp((n - 0.5) * 3.3 + 0.55 + 0.75 * smoothstep(0.42, 0.05, y) - e * e * 1.05 - y * 0.78, 0.0, 1.0) * smoothstep(1.0, 0.75, y) * smoothstep(1.0, 0.8, abs(x)), foot = smoothstep(0.02, 0.20, y + 0.05 * n); // al pie se apaga, no se enfría
        gl_FragColor = vec4(ember(0.40 + 0.40 * k) * foot * k * smoothstep(0.12, 0.55, k) * 1.6 * uFlick, k * 0.55 * foot); }` }));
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
    // Koi: cuerpo afinado hacia la cola, aletas y manchas; la cola empuja en vaivén.
    const g = fishShape();
    fish = new THREE.InstancedMesh(g, skin({ rough: 0.28, side: THREE.DoubleSide, bend: 'transformed.z += sin(uTime * 6.5 + instanceMatrix[3].y * 40.0 + position.x * 2.6) * 0.16 * (1.0 - position.x) * (1.0 - position.x);', extra: 'vec3 kp = vec3(vU, vH, 0.0) * 5.0 + floor(instanceSeed()); float pt = smoothstep(0.50, 0.56, n3(kp * vec3(1.6, 1.1, 1.0)) + (vH - 0.5) * 0.35); vec3 kc = mix(vec3(0.80, 0.74, 0.64), diffuseColor.rgb, pt); kc *= 0.78 + 0.3 * step(0.4, fract(vU * 26.0 + floor(vH * 22.0) * 0.5)); diffuseColor.rgb = mix(kc, vec3(0.75, 0.68, 0.6), smoothstep(0.45, 0.2, vH) * 0.6);'.replace('floor(instanceSeed())', 'dot(diffuseColor.rgb, vec3(37.0))') }), 7);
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
  if (el === 'fire') [[-0.75, -0.1, 0.45, 2.2], [0.72, -0.1, 0.4, 2.0], [0, 0.1, -0.7, 1.4]].forEach(([x, y, z, i]) => { const l = new THREE.PointLight(0xffa25c, i * 0.62, 2.4, 1.6); l.position.set(x, y, z); l.userData.i = i * 0.62; lamps.push(l); scene.add(l); });
  const door = new THREE.PointLight(0xffa04a, 0.3, 0.9, 1.8); door.position.set(-0.22, FLOOR + 0.14, 0.52); scene.add(door);

  // ───── lo que responde al dedo ─────
  const outerU = { uNoise: { value: kit.noise }, uTime: { value: 0 }, uFade: { value: 1 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 0.004 }, ...touch };
  const outer = el === 'earth' ? buildOuter(kit, lite, outerU) : el === 'fire' ? { scene: new THREE.Scene(), u: outerU } : null;
  outer?.scene.add(burst(el, outerU, { outer: true, lite }));
  const puff = burst(el, U, { lite }); scene.add(puff);
  const beds = el === 'earth' ? { out: flowers(outerU, { outer: true, lite }), in: flowers(U, { lite }) } : null;
  if (beds) { outer.scene.add(beds.out.mesh); scene.add(beds.in.mesh); }
  const AXIS = V(0, 0.05, 1).normalize();
  /** Brotan flores: en el pasto que rodea el corte o, desde dentro, en el suelo. */
  function bloom(p, t, wide, k) {
    for (let i = 0; i < k; i++) {
      const late = t + i * 0.09 + Math.random() * 0.05;
      if (wide) {
        const a = Math.random() * 6.2832, r = k > 1 ? 0.05 + 0.20 * Math.sqrt(Math.random()) : 0, q = V(p.x + Math.cos(a) * r, FLOOR - 0.005, p.z + Math.sin(a) * r), l = Math.hypot(q.x, q.z);
        if (!free(q.x, q.z)) { const s = 0.74 / Math.max(l, 0.01); q.x *= s; q.z *= s; }
        beds.in.plant(q, V(0, 1, 0), late);
      } else {
        const j = k > 1 ? 0.2 : 0.05, n = V(p.x + (Math.random() - 0.5) * j * 2, p.y + (Math.random() - 0.5) * j * 2, p.z + (Math.random() - 0.5) * j).normalize(), c = Math.acos(clampTo(n.dot(AXIS))), side = n.clone().addScaledVector(AXIS, -n.dot(AXIS));
        if (side.length() < 0.02) side.set(Math.random() - 0.5, 0.6, 0);
        const g = Math.max(c, 1.14 + Math.random() * 0.24); // nunca en el hueco del corte
        n.copy(AXIS).multiplyScalar(Math.cos(g)).addScaledVector(side.normalize(), Math.sin(g));
        beds.out.plant(n.clone().multiplyScalar(0.985), n, late);
      }
    }
  }
  const clampTo = (v) => Math.min(1, Math.max(-1, v));
  const seen = []; // posición anterior de cada pez, para que mire hacia donde nada

  function update(t, wide) {
    if (el !== 'water') puff.visible = wide;
    if (beds) { beds.out.tick(t); beds.in.tick(t); if (!wide) beds.in.mesh.visible = false; }
    const since = t - touch.uLast.value.w, flare = since > 0 && since < 5 ? Math.exp(-since * 1.1) * Math.min(1, since * 8) : 0;
    U.uFog.value.y = look.k * (wide && el === 'fire' ? 2.4 : 1);
    U.uTime.value = t; U.uWide.value = wide ? 1 : 0;
    back.scale.setScalar(wide ? 6 : 0.985);
    land.scale.set(wide ? 5 : 0.853, 1, wide ? 5 : 0.853); bowl.visible = !wide; distant.forEach((d) => { d.visible = wide; });
    const f = el === 'fire' ? 0.86 + 0.14 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + 0.09 * Math.sin(t * 23.7) : 1;
    U.uFlick.value = f; lamps.forEach((l, i) => { l.intensity = l.userData.i * (f + 0.12 * Math.sin(t * 9 + i * 2) + flare * 1.1); });
    if (fish) for (let i = 0; i < 7; i++) {
      const v = t * (0.16 + i * 0.017) * (i % 2 ? 1 : -1) + i * 1.9, r = 0.66 + 0.07 * Math.sin(i * 5 + t * 0.2), s = 0.036 + 0.008 * (i % 3), y = -0.24 + 0.09 * i + 0.03 * Math.sin(t * 0.5 + i), k = Math.min(1, Math.sqrt(Math.max(0.84 - y * y, 0.1)) / 0.78);
      const z = Math.sin(v) * r * k; // en la tarjeta, ninguno se pega al cristal de enfrente
      if (!wide) o.scale.setScalar(s * Math.min(1, Math.max(0, (0.42 - z) / 0.12))); else o.scale.setScalar(s);
      o.position.set(Math.cos(v) * r * k, y, z);
      let head = -v + (i % 2 ? -Math.PI / 2 : Math.PI / 2);
      if (since > 0 && since < 4) { // huyen del dedo y vuelven poco a poco
        const T = touch.uLast.value, d = V(o.position.x - T.x, (o.position.y - T.y) * 0.4, o.position.z - T.z), l = Math.max(d.length(), 0.05);
        o.position.addScaledVector(d.divideScalar(l), 0.55 * Math.exp(-l * 1.1) * (1 - Math.exp(-since * 6)) * Math.exp(-since * 0.9));
        const h = Math.hypot(o.position.x, o.position.z); if (h < 0.62) { o.position.x *= 0.62 / h; o.position.z *= 0.62 / h; } // nunca a través de la casa
        const m = wide ? 1.6 : Math.sqrt(Math.max(0.05, 0.80 - o.position.y ** 2)), q = Math.hypot(o.position.x, o.position.z); if (q > m) { o.position.x *= m / q; o.position.z *= m / q; }
      }
      const was = seen[i], dt = was ? t - was.t : 0;
      if (dt > 0.001 && dt < 0.2) { const dx = o.position.x - was.x, dz = o.position.z - was.z; if (Math.hypot(dx, dz) / dt > 0.02) head = Math.atan2(-dz, dx); const turn = Math.atan2(Math.sin(head - was.a), Math.cos(head - was.a)); head = was.a + turn * Math.min(1, dt * 9); }
      seen[i] = { x: o.position.x, z: o.position.z, t, a: head };
      o.rotation.set(0, head + 0.05 * Math.sin(t * 6.5 + i), 0); o.updateMatrix(); fish.setMatrixAt(i, o.matrix);
    }
    if (fish) fish.instanceMatrix.needsUpdate = true;
  }
  return { scene, U, update, el, outer, bloom: beds && bloom };
}
