// Las fotos del inicio, con vida: el agua ondula, el follaje se mece, las lámparas respiran y la fogata arde.
// Todas comparten un solo lienzo; lo que se mueve en cada una lo decide su propio color y su «clase» (KIND).
// (El fondo de la página está en wall.js.)
import * as THREE from 'three';

const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
/** Qué hay en cada foto: agua hasta qué altura (0 a 1, desde abajo) y dónde arde el fuego (x, y, radio). */
const KIND = [
  { water: 0.5, fire: [0, 0, 0] }, // la alberca
  { water: 0, fire: [0.49, 0.503, 0.075] }, // la fogata
  { water: 0, fire: [0, 0, 0] }, // la mesa
  { water: 0, fire: [0.692, 0.47, 0.035] }, // el temazcal
  { water: 0.5, fire: [0, 0, 0], pond: true }, // el estanque: toda la franja de abajo es agua
];

export function initHeroLife(canvas, imgs, host) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(DPR);
  const side = () => ({ value: { aspect: 1.5, water: 0, fire: new THREE.Vector3(), zoom: 1, first: 0 } });
  const u = { uA: side(), uB: side(), uTexA: { value: null }, uTexB: { value: null }, uMix: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uMouse: { value: new THREE.Vector2(0.5, 0.3) }, uHover: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      precision highp float;
      struct Side { float aspect, water, zoom, first; vec3 fire; };
      uniform Side uA, uB; uniform sampler2D uTexA, uTexB;
      uniform float uMix, uTime, uAspect, uHover; uniform vec2 uMouse;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      vec2 cover(vec2 uv, Side s){
        vec2 k = uAspect > s.aspect ? vec2(1.0, s.aspect / uAspect) : vec2(uAspect / s.aspect, 1.0);
        return (uv - 0.5) * k / s.zoom + 0.5;
      }
      vec3 draw(sampler2D tex, Side s, vec2 ripple){
        vec2 iu = cover(vUv, s);
        vec3 c0 = texture2D(tex, iu).rgb;
        float lum = dot(c0, vec3(0.3, 0.59, 0.11));
        // Agua: azul verdosa y en la parte baja. En el estanque basta la franja; en la alberca manda el color.
        float low = smoothstep(s.water, s.water - 0.16, iu.y) * step(0.01, s.water);
        float teal = smoothstep(0.0, 0.07, (c0.g + c0.b) * 0.5 - c0.r);
        float water = low * mix(teal, 1.0, s.first) * mix(1.0, smoothstep(0.02, 0.16, iu.y), s.first);
        // Follaje: lo verde se mece; más arriba, más viento.
        float leaf = smoothstep(0.015, 0.09, c0.g - max(c0.r, c0.b) + 0.03) * (1.0 - water) * smoothstep(0.02, 0.6, iu.y + 0.15);
        float gust = noise(vec2(iu.x * 2.2 - uTime * 0.16, uTime * 0.11)) + 0.35;
        vec2 d = vec2(sin(iu.y * 70.0 + uTime * 1.25) + sin(iu.y * 31.0 - uTime * 0.85) + 0.7 * sin(iu.x * 38.0 + iu.y * 24.0 + uTime * 1.1), cos(iu.x * 26.0 + uTime * 0.95) + 0.6 * sin(iu.x * 47.0 - uTime * 0.7)) * 0.00155 * water;
        d.x += (sin(uTime * 0.75 + iu.x * 9.0 + iu.y * 5.0) + 0.45 * sin(uTime * 1.7 + iu.x * 31.0 + iu.y * 12.0)) * 0.0021 * leaf * gust;
        d.y += sin(uTime * 0.9 + iu.x * 17.0) * 0.0007 * leaf * gust;
        // Fuego: el aire tiembla sobre las llamas.
        vec2 q = (iu - s.fire.xy) * vec2(s.aspect, 1.0);
        float r = max(s.fire.z, 1e-4), near = exp(-dot(q, q) / (r * r)) * step(1e-3, s.fire.z);
        vec2 heat = vec2(noise(vec2(iu.x * 60.0, iu.y * 34.0 - uTime * 2.6)), noise(vec2(iu.x * 44.0 + 7.0, iu.y * 30.0 - uTime * 3.1))) - 0.5;
        d += heat * vec2(0.010, 0.016) * near * (0.4 + r * 8.0);
        vec3 c = texture2D(tex, iu + d + ripple * (0.35 + 0.65 * max(water, s.first))).rgb;
        // Luces cálidas: cada lámpara respira a su ritmo; la fogata parpadea y alumbra alrededor.
        float warm = smoothstep(0.25, 0.6, c.r - c.b) * smoothstep(0.4, 0.8, lum);
        float beat = noise(vec2(floor(iu.x * 9.0) + 3.0, uTime * 1.4)) - 0.5;
        c *= 1.0 + warm * beat * 0.26;
        float flick = noise(vec2(uTime * 5.0, 1.0)) * 0.6 + noise(vec2(uTime * 11.0, 5.0)) * 0.4;
        c *= 1.0 + near * (flick - 0.42) * 0.9;
        float glow = exp(-dot(q, q) / (r * r * 22.0)) * step(1e-3, s.fire.z);
        c += c * vec3(1.0, 0.5, 0.18) * glow * (flick - 0.3) * 0.75;
        // Destellos del sol sobre el agua.
        c += water * smoothstep(0.80, 1.0, noise(vec2(iu.x * 90.0 + uTime * 0.5, iu.y * 190.0 - uTime * 0.8))) * smoothstep(0.32, 0.75, lum) * 0.22;
        return c;
      }
      void main(){
        vec2 a = vec2(uAspect, 1.0);
        float dist = distance(vUv * a, uMouse * a);
        vec2 ripple = normalize(vUv - uMouse + 1e-5) * sin(dist * 46.0 - uTime * 5.0) * exp(-dist * 6.5) * uHover * 0.0045;
        vec3 c = draw(uTexA, uA, ripple);
        if (uMix > 0.001) c = mix(c, draw(uTexB, uB, ripple), uMix);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const camera = new THREE.Camera();
  const texs = [];
  const texOf = (i) => {
    if (texs[i]) return texs[i];
    const t = new THREE.Texture(imgs[i]);
    t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return (texs[i] = t);
  };
  const dress = (slot, tex, i) => {
    const k = KIND[i] || { water: 0, fire: [0, 0, 0] };
    u[tex].value = texOf(i);
    // En el teléfono la foto llega recortada al centro: el fuego se busca en el recorte.
    const aspect = imgs[i].naturalWidth / imgs[i].naturalHeight, whole = imgs[i].getAttribute('width') / imgs[i].getAttribute('height');
    Object.assign(u[slot].value, { aspect, water: k.water, first: k.pond ? 1 : 0 });
    u[slot].value.fire.set((k.fire[0] - 0.5) * (whole / aspect) + 0.5, k.fire[1], k.fire[2]);
  };
  const resize = () => { renderer.setSize(host.clientWidth, host.clientHeight, false); u.uAspect.value = host.clientWidth / host.clientHeight; };

  let raf = 0, visible = true, target = 0, now = 0, last = 0, fade = null, queued = -1, at = -1, sinceA = 0, sinceB = 0;
  const zoom = (from) => 1 + 0.05 * Math.min(1, (now - from) / 9);
  const frame = (ms) => {
    raf = requestAnimationFrame(frame);
    if (ms - last < 15) return; // en pantallas de 120 Hz basta con 60
    now += Math.min(0.1, (ms - last) / 1000); last = ms;
    u.uTime.value = now;
    u.uHover.value += (target - u.uHover.value) * 0.05;
    if (fade != null) {
      const k = Math.min(1, (now - fade) / 1.5);
      u.uMix.value = k * k * (3 - 2 * k);
      if (k === 1) { dress('uA', 'uTexA', at); sinceA = sinceB; u.uMix.value = 0; fade = null; if (queued >= 0) { const n = queued; queued = -1; show(n); } }
    }
    u.uA.value.zoom = zoom(sinceA); u.uB.value.zoom = zoom(sinceB);
    renderer.render(scene, camera);
  };
  const play = () => { if (!raf && visible && !document.hidden && at >= 0) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };

  /** Pasa a la foto i, con un fundido. */
  function show(i) {
    if (i === at) return;
    if (!imgs[i].complete || !imgs[i].naturalWidth) return void imgs[i].addEventListener('load', () => show(i), { once: true });
    if (at < 0) { at = i; dress('uA', 'uTexA', i); dress('uB', 'uTexB', i); resize(); renderer.render(scene, camera); canvas.classList.add('is-ready'); return play(); }
    if (fade != null) { queued = i; return; }
    at = i; dress('uB', 'uTexB', i); sinceB = now; fade = now;
    if (!raf) { fade = null; dress('uA', 'uTexA', i); sinceA = now; u.uMix.value = 0; }
  }

  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    u.uMouse.value.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
    target = 1;
  });
  host.addEventListener('pointerleave', () => { target = 0; });
  window.addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) play(); else pause(); }).observe(host);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  canvas.addEventListener('webglcontextlost', () => { pause(); canvas.classList.remove('is-ready'); }); // vuelven las fotos quietas
  return { show };
}
