// El fondo de toda la página: una pared de cal con relieve, iluminada con luces que tienen posición y color.
//  · El sol la cruza según la hora que marca el recorrido; de noche queda la luna y un farol cálido.
//  · Las sombras son de hojas de palma en 3D, proyectadas sobre la pared desde donde está la luz.
// Se dibuja como luz y sombra sobre el color de la página (--bg): sin WebGL queda ese color, liso.
import * as THREE from 'three';

// Relieve de cal pulida a llana, sin costuras: normal (r, g) y altura (b). Se hace con herramientas/pared.html.
const RELIEF = 'assets/tex/pared.webp?v=14';

/** Una hoja de palma: nervio curvo y folíolos que caen. En unidades de su propio largo. */
function frond() {
  const p = [], tri = (a, b, c) => p.push(...a, ...b, ...c), N = 30;
  const at = (t) => [t, 0.10 * Math.sin(t * 2.6) - 0.20 * t * t, 0.12 * Math.sin(t * 3.0)];
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N, a = at(t0), b = at(t1), w = 0.008 * (1 - t0) + 0.002;
    tri([a[0], a[1] - w, a[2]], [b[0], b[1] - w, b[2]], [a[0], a[1] + w, a[2]]);
    tri([b[0], b[1] - w, b[2]], [b[0], b[1] + w, b[2]], [a[0], a[1] + w, a[2]]);
    if (i < 3) continue;
    const len = 0.40 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t0 * 0.8)), 0.7);
    for (const s of [-1, 1]) {
      const an = (1.12 - t0 * 0.72) * s, j = Math.sin(i * 12.9 + s * 4.1) * 0.05, dx = Math.cos(an + j), dy = Math.sin(an + j), hw = 0.0135;
      const mid = [a[0] + dx * len * 0.45, a[1] + dy * len * 0.45, a[2] + 0.02], tip = [a[0] + dx * len, a[1] + dy * len - len * 0.13, a[2] - 0.05];
      const l = [mid[0] - dy * hw, mid[1] + dx * hw, mid[2]], r = [mid[0] + dy * hw, mid[1] - dx * hw, mid[2]];
      tri(a, l, r); tri(l, tip, r);
    }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}

export async function initWall(canvas, air, { still = false } = {}) {
  const phone = innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1); renderer.setClearColor(0, 0); renderer.autoClear = false;
  const flat = new THREE.Camera(), tex = await new THREE.TextureLoader().loadAsync(RELIEF);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 2;

  // ───────── hojas: x, y (en altos de pantalla desde el borde), distancia a la pared, largo, giro ─────────
  const L = [[-0.10, 0.62, 0.10, 0.86, -0.42], [-0.16, 0.20, 0.16, 0.80, 0.16], [-0.12, -0.34, 0.12, 0.78, 0.52], [-0.20, 0.44, 0.52, 1.10, -0.16], [-0.24, -0.12, 0.62, 1.05, 0.34]];
  const all = [...L.map((l) => [...l, 1]), ...L.map((l, i) => [l[0], l[1] + [0.05, -0.08, 0.06, -0.05, 0.08][i], l[2], l[3], l[4] + 0.05, -1])];
  const leaf = frond();
  leaf.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((l) => l.slice(0, 4))), 4));
  leaf.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((l) => [l[4], l[5]])), 2));
  leaf.instanceCount = all.length;
  const sun = { value: new THREE.Vector3(0, 0.5, 0.7) }, time = { value: 0 }, aspect = { value: 1 };
  const shade = new THREE.WebGLRenderTarget(16, 16, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  const leaves = new THREE.Mesh(leaf, new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uSun: sun, uTime: time, uAspect: aspect, uLift: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 aA; attribute vec2 aB; uniform vec3 uSun; uniform float uTime, uAspect, uLift; varying float vFar;
      void main(){
        float k = min(1.0, 0.42 + uAspect * 0.36), an = aB.x + sin(uTime * 0.42 + aA.y * 9.0 + aB.y) * 0.022 + sin(uTime * 1.1 + aA.x * 40.0) * 0.007;
        vec3 p = position; p.y += sin(uTime * 0.8 + p.x * 3.0 + aA.y * 5.0) * 0.014 * p.x * p.x; p *= aA.w * k;
        p.xy = mat2(cos(an), sin(an), -sin(an), cos(an)) * p.xy;
        p.x = (p.x + aA.x * k - uAspect) * aB.y; p.y += aA.y + uLift * (0.5 + aA.z);
        p.z += aA.z;                                    // separación de la pared
        p.xy -= uSun.xy / uSun.z * p.z * 0.75;          // la sombra cae al lado opuesto de la luz
        vFar = step(0.35, aA.z);
        gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);
      }`,
    fragmentShader: 'varying float vFar; void main(){ gl_FragColor = vec4(1.0 - vFar, vFar, 0.0, 1.0); }',
  }));
  leaves.frustumCulled = false;
  const leafScene = new THREE.Scene(); leafScene.add(leaves);

  // ───────── la pared ─────────
  const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
  const U = {
    uTex: { value: tex }, uShade: { value: shade.texture }, uSun: sun, uAspect: aspect, uTime: time, uScroll: { value: 0 },
    uBg: { value: V3() }, uDay: { value: 1 }, uMoon: { value: 0 }, uSunCol: { value: V3() }, uGlow: { value: 0 }, uLeaf: { value: 1 }, uLod: { value: new THREE.Vector2(1, 3) },
    uLp: { value: [V4(), V4(), V4()] }, uLc: { value: [V3(), V3(), V3()] },
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform sampler2D uTex, uShade; uniform vec3 uSun, uBg, uSunCol, uLc[3]; uniform vec4 uLp[3]; uniform vec2 uLod;
      uniform float uAspect, uTime, uScroll, uDay, uMoon, uGlow, uLeaf;
      float lamp(vec3 to, vec3 N, float reach){ float d = length(to); return max(dot(N, to / d), 0.0) / (1.0 + d * d * reach); }
      void main(){
        vec2 s = vec2((vUv.x * 2.0 - 1.0) * uAspect, vUv.y * 2.0 - 1.0);           // 1 = media altura de pantalla
        vec2 w = vec2(s.x, s.y - uScroll) * 0.5;
        vec4 a = texture2D(uTex, w * 0.92 + 0.13), b = texture2D(uTex, w.yx * 0.31 + 0.4);
        // El centro, donde se lee, queda en calma: el relieve y las sombras viven a los lados.
        float side = smoothstep(0.30, 1.0, abs(s.x) / uAspect), calm = mix(0.42, 1.0, side);
        vec2 g = (a.rg - 0.5) * 1.4 + (b.rg - 0.5) * 2.4;
        vec3 N = normalize(vec3(g * mix(0.42, 0.20, uDay) * calm, 1.0));
        // sombra propia del relieve: lo alto tapa la luz rasante
        vec2 dir = normalize(uSun.xy + 1e-4);
        float ao = clamp(1.0 - max(texture2D(uTex, w * 0.92 + 0.13 + dir * 0.006).b - a.b, 0.0) * 4.0 * calm, 0.0, 1.0);
        float lit = clamp(1.0 + dot(N.xy, uSun.xy) / uSun.z / N.z, 0.0, 1.7) * mix(1.0, ao, mix(0.5, 0.25, uDay));
        // hojas: las cercanas a la pared, nítidas; las lejanas, difusas
        float near = textureLod(uShade, vUv, uLod.x).r, far = (textureLod(uShade, vUv, uLod.y).g + textureLod(uShade, vUv, uLod.y + 1.0).g) * 0.5;
        float open = (1.0 - near * 0.8) * (1.0 - far * 0.75);
        open = mix(1.0, open, uLeaf * mix(0.25, 1.0, smoothstep(0.22, 0.72, abs(s.x) / uAspect)));
        float stain = (textureLod(uTex, w.yx * 0.31 + 0.4, 4.0).b - textureLod(uTex, vec2(0.5), 10.0).b) * 0.16 * calm;
        // luz de día: parte del cielo (fría, pareja) y parte del sol (cálida, con sombra)
        float edge = length(s * vec2(0.62 / uAspect, 0.42));
        vec3 sky = vec3(0.95, 0.985, 0.985) * 0.56, day = sky * mix(1.0, ao, 0.12) + uSunCol * 0.45 * lit * open;
        vec3 night = vec3(0.98) * (0.76 + 0.24 * lit);   // de noche el color sigue siendo el de la marca, no uno más negro
        vec3 m = mix(night, day, uDay) * (1.0 + stain) * (1.0 - 0.10 * edge * edge);
        vec3 target = uBg * m;
        // luces que suman: luna, farol y cuartos
        vec3 alb = uBg * 0.55 + vec3(0.20, 0.215, 0.21);
        vec3 add = vec3(0.13, 0.12, 0.10) * uMoon * lit * open * (0.35 + 0.65 * smoothstep(-1.1, 1.0, s.y + abs(s.x) * 0.25));
        add += vec3(1.0, 0.50, 0.20) * uGlow * 0.55 * lamp(vec3(-s.x, -1.25 - s.y, 0.42), N, 1.5) * (1.0 - 0.35 * far);
        for (int i = 0; i < 3; i++) if (uLp[i].w > 0.0) add += uLc[i] * uLp[i].w * lamp(vec3(uLp[i].xy - s, uLp[i].z), N, 5.5);
        target += alb * add;
        target += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0; // sin bandas en lo oscuro
        // luz y sombra sobre el color que ya tiene la página
        vec3 k = target / max(uBg, vec3(0.012)); float keep = clamp(min(k.r, min(k.g, k.b)), 0.0, 1.0);
        gl_FragColor = vec4(max(target - uBg * keep, 0.0), 1.0 - keep);
      }`,
  }));
  wall.frustumCulled = false;
  const wallScene = new THREE.Scene(); wallScene.add(wall);

  // ───────── polvo en la luz, luciérnagas y brasas: pocas y con profundidad ─────────
  const COUNT = phone ? [10, 5, 26] : [22, 9, 44], total = COUNT.reduce((x, y) => x + y, 0), pos = new Float32Array(total * 3), type = new Float32Array(total);
  for (let t = 0, i = 0; t < 3; t++) for (let k = 0; k < COUNT[t]; k++, i++) { pos.set([Math.random(), Math.random(), Math.random()], i * 3); type[i] = t; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aT', new THREE.BufferAttribute(type, 1));
  const P = { uTime: time, uScroll: U.uScroll, uPx: { value: 1 }, uDust: { value: 0 }, uFly: { value: 0 }, uEmber: { value: 0 } };
  const motes = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: P, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute float aT; uniform float uTime, uScroll, uPx, uDust, uFly, uEmber; varying vec4 vC; varying float vS;
      void main(){ vec3 q = position; float z = q.z, t = uTime; vec2 p; float a, s; vec3 c;
        if (aT < 0.5) { p = vec2(q.x + sin(t * 0.09 + q.y * 20.0) * 0.03, fract(q.y + t * 0.004 * (0.4 + z) + uScroll * (0.08 + z * 0.22))); a = uDust * 0.5 * (0.4 + 0.6 * sin(t * 0.5 + q.x * 30.0)); s = 3.0 + z * z * 16.0; c = vec3(1.0, 0.93, 0.78); a /= 1.0 + z * z * 4.0; }
        else if (aT < 1.5) { p = vec2(q.x + sin(t * 0.31 + q.y * 10.0) * 0.05, fract(q.y + cos(t * 0.23 + q.x * 10.0) * 0.05 + uScroll * 0.2)); a = uFly * smoothstep(0.45, 1.0, sin(t * (0.6 + z * 0.7) + q.x * 20.0)); s = 8.0 + z * 12.0; c = vec3(0.92, 0.95, 0.45); }
        else { float l = fract(t * (0.05 + z * 0.09) + q.x); p = vec2(q.y + sin(l * 9.0 + q.x * 6.28) * 0.025, -0.04 + l * (0.55 + z * 0.35)); a = uEmber * (1.0 - l); s = 2.5 + z * 5.0; c = mix(vec3(1.0, 0.78, 0.32), vec3(1.0, 0.28, 0.08), l); }
        vC = vec4(c, max(a, 0.0)); vS = aT; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = a <= 0.003 ? 0.0 : s * uPx; }`,
    fragmentShader: 'varying vec4 vC; varying float vS; void main(){ float d = 1.0 - min(length(gl_PointCoord - 0.5) * 2.0, 1.0); float m = vS < 0.5 ? smoothstep(0.0, 0.5, d) : d * d; gl_FragColor = vec4(vC.rgb * vC.a * m, vC.a * m * 0.35); }',
  }));
  motes.frustumCulled = false;
  const moteScene = new THREE.Scene(); moteScene.add(motes);

  // ───────── la hora manda ─────────
  const root = document.documentElement, ss = THREE.MathUtils.smoothstep, col = new THREE.Color();
  let min = air.min ?? 390, scr = scrollY / innerHeight, last = 0, raf = 0, odd = 0, seenBg = '', quality = 1, slow = 16;
  const api = { lamps: () => [], stats: () => ({ quality, slow, min, W: canvas.width, H: canvas.height }) };
  function resize() {
    const k = Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.15) * quality, w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    renderer.setSize(w, h, false); aspect.value = innerWidth / innerHeight;
    const sh = 560; shade.setSize(Math.round(sh * Math.min(aspect.value, 2.2)), sh);
    P.uPx.value = h / 900; U.uLod.value.set(phone ? 0.7 : 1.5, phone ? 2.6 : 3.6);
  }
  function draw() {
    const d = min % 1440, f = (d - 380) / 720;                                   // 0 amanece, 1 anochece
    const up = ss(d, 350, 420) * (1 - ss(d, 1040, 1150)), high = Math.sin(Math.PI * Math.min(1, Math.max(0, f)));
    const mf = ((min - 1110 + 1440) % 1440) / 720;                                // la luna hace el camino contrario
    const x = up > 0.02 ? -1.05 + 2.1 * f : 0.75 - 1.5 * Math.min(1, mf), y = up > 0.02 ? 0.28 + 0.62 * high : 0.75;
    sun.value.set(x, y, 0.8).normalize();
    U.uDay.value = Math.max(up, 0.0); U.uMoon.value = (1 - up) * (0.55 + 0.45 * ss(d < 600 ? d + 1440 : d, 1200, 1330));
    U.uSunCol.value.set(1.04, 0.93 + 0.06 * high, 0.84 + 0.11 * high); // cálida, sin teñir la paleta
    U.uGlow.value = Math.max(0, ss(min, 1120, 1240) * (1 - ss(min, 1330, 1400)));
    U.uLeaf.value = (0.62 + 0.2 * high) * (phone ? 0.62 : 0.9);
    U.uScroll.value = -scr * 0.7; leaves.material.uniforms.uLift.value = 0.16 * Math.sin(scr * 0.55);
    P.uDust.value = up * 0.9; P.uFly.value = air.night * 0.8; P.uEmber.value = air.ember;
    const bg = getComputedStyle(root).getPropertyValue('--bg');
    if (bg !== seenBg) { seenBg = bg; col.setStyle(bg, THREE.LinearSRGBColorSpace); U.uBg.value.set(col.r, col.g, col.b); }
    const on = api.lamps();
    for (let i = 0; i < 3; i++) { const l = on[i]; if (!l) { U.uLp.value[i].w = 0; continue; } U.uLp.value[i].set((l.x / innerWidth * 2 - 1) * aspect.value, 1 - l.y / innerHeight * 2, 0.34, l.power * 1.25); U.uLc.value[i].set(...l.color); }
    renderer.setRenderTarget(shade); renderer.clear(); renderer.render(leafScene, flat);
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(wallScene, flat); renderer.render(moteScene, flat);
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const goal = scrollY / innerHeight, moving = Math.abs(goal - scr) > 0.0005 || Math.abs((air.min ?? min) - min) > 0.5;
    if (last && !moving && ++odd % 2) return;                                     // quieta, basta la mitad de cuadros
    if (goal <= 0.02 || root.classList.contains('in-world')) { last = t; return; } // tapada por la foto o por una casa abierta
    const dt = Math.min(last ? t - last : 16, 60); last = t;
    time.value += dt / 1000;
    const jump = Math.abs(goal - scr) > 2.5; scr = goal; min = jump ? air.min : min + ((air.min ?? min) - min) * Math.min(1, dt / 220);
    draw();
    slow = slow * 0.985 + (moving ? dt : dt / 2) * 0.015; if (slow > 30 && quality > 0.75) { quality -= 0.15; slow = 16; resize(); } // sólo si va lento de verdad
  }
  addEventListener('resize', () => { resize(); if (still) draw(); });
  resize();
  // Los programas se preparan aparte, sin congelar la página; la pared aparece cuando ya está lista.
  renderer.setRenderTarget(shade); const first = renderer.compileAsync(leafScene, flat); renderer.setRenderTarget(null);
  await Promise.all([first, renderer.compileAsync(wallScene, flat), renderer.compileAsync(moteScene, flat)]);
  canvas.classList.add('is-ready');
  if (still) { // sin movimiento: la luz cambia con el apartado, nada se mece
    time.value = 12; let wait = 0; const once = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; scr = scrollY / innerHeight; min = air.min ?? min; draw(); }); };
    addEventListener('scroll', once, { passive: true }); new MutationObserver(() => { once(); setTimeout(once, 60); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); once();
    api.poke = once;
  } else {
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); last = 0; if (!document.hidden) raf = requestAnimationFrame(frame); });
  }
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.style.display = 'none'; });
  return api;
}
