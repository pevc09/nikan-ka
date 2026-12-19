// Capa WebGL (three.js):
//  1. Atmósfera fija detrás del contenido: polen de día, luciérnagas al atardecer,
//     estrellas y brasas de noche. La gobierna la escena activa (air.day/night/ember).
//  2. Foto del estanque del inicio como agua viva: ondas suaves y onda del cursor.
import * as THREE from 'three';

const DPR = Math.min(window.devicePixelRatio || 1, 1.75);

export function initAtmosphere(canvas, air, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);

  const COUNTS = [90, 36, 260, 70]; // polen, luciérnagas, estrellas, brasas
  const total = COUNTS.reduce((a, b) => a + b, 0);
  const pos = new Float32Array(total * 3), seed = new Float32Array(total * 3), type = new Float32Array(total);
  let i = 0;
  COUNTS.forEach((n, t) => {
    for (let k = 0; k < n; k++, i++) {
      pos[i * 3] = Math.random() * 2 - 1;
      pos[i * 3 + 1] = t === 2 ? Math.pow(Math.random(), 0.7) * 2 - 1 : Math.random() * 2 - 1;
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
      type[i] = t;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  geo.setAttribute('aType', new THREE.BufferAttribute(type, 1));

  const uniforms = {
    uTime: { value: 0 }, uScale: { value: 1 }, uScroll: { value: 0 },
    uDay: { value: 0 }, uNight: { value: 0 }, uEmber: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec3 aSeed; attribute float aType;
      uniform float uTime, uScale, uScroll, uDay, uNight, uEmber;
      varying float vAlpha; varying vec3 vColor; varying float vSoft;
      float wrap(float v){ return mod(v + 1.0, 2.0) - 1.0; }
      void main(){
        vec2 p = position.xy; float t = uTime; float a = 0.0; float size = 1.0; vec3 col = vec3(1.0); vSoft = 1.0;
        if (aType < 0.5) {                       // polen al sol
          p.x = wrap(p.x + sin(t * 0.11 + aSeed.x * 6.28) * 0.06 + t * 0.006 * (aSeed.y - 0.5));
          p.y = wrap(p.y + t * (0.006 + aSeed.z * 0.012) + uScroll * (0.6 + aSeed.z));
          a = uDay * (0.22 + 0.4 * aSeed.x) * (0.6 + 0.4 * sin(t * 0.7 + aSeed.y * 20.0));
          size = 3.0 + aSeed.z * 7.0; col = vec3(0.93, 0.78, 0.5);
        } else if (aType < 1.5) {                // luciérnagas
          p += vec2(sin(t * 0.31 + aSeed.x * 10.0), cos(t * 0.23 + aSeed.y * 10.0)) * 0.1;
          p.y = wrap(p.y + uScroll * 0.8);
          float blink = smoothstep(0.5, 1.0, sin(t * (0.9 + aSeed.z) + aSeed.x * 20.0));
          a = max(uNight, uEmber * 0.5) * blink * 0.95; size = 7.0 + aSeed.z * 6.0; col = vec3(0.86, 1.0, 0.45);
        } else if (aType < 2.5) {                // estrellas
          p.y = wrap(p.y + uScroll * 0.12);
          float tw = 0.55 + 0.45 * sin(t * (0.8 + aSeed.x * 2.2) + aSeed.y * 30.0);
          a = uNight * uNight * tw * (0.25 + 0.75 * aSeed.z); size = 1.6 + aSeed.z * aSeed.z * 3.6;
          col = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.9, 0.74), aSeed.x); vSoft = 0.4;
        } else {                                 // brasas que suben
          float life = fract(t * (0.05 + aSeed.z * 0.09) + aSeed.x);
          p.x = (aSeed.x * 2.0 - 1.0) * 0.95 + sin(life * 9.0 + aSeed.y * 6.28) * 0.05;
          p.y = -1.08 + life * (1.1 + aSeed.y * 0.7);
          a = uEmber * (1.0 - life) * 0.95; size = 2.5 + aSeed.y * 4.0;
          col = mix(vec3(1.0, 0.78, 0.32), vec3(1.0, 0.28, 0.08), life);
        }
        vAlpha = a; vColor = col;
        gl_Position = vec4(p, 0.0, 1.0);
        gl_PointSize = size * uScale;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha; varying vec3 vColor; varying float vSoft;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float m = smoothstep(0.5, 0.5 - 0.5 * vSoft, d);
        if (vAlpha * m < 0.004) discard;
        gl_FragColor = vec4(vColor, vAlpha * m * m);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.Camera();

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    uniforms.uScale.value = DPR * Math.max(0.7, window.innerHeight / 900);
  };
  resize();
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();
  let raf = 0;
  const frame = () => {
    uniforms.uTime.value = still ? 12 : clock.getElapsedTime();
    uniforms.uDay.value = air.day; uniforms.uNight.value = air.night; uniforms.uEmber.value = air.ember;
    uniforms.uScroll.value = still ? 0 : window.scrollY / (window.innerHeight * 6);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const play = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  play();
}

export function initHeroWater(canvas, img, host) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(DPR, 1.5));
  const uniforms = {
    uTex: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 }, uImgAspect: { value: 1.5 },
    uMouse: { value: new THREE.Vector2(0.5, 0.3) }, uHover: { value: 0 }, uZoom: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      precision highp float;
      uniform sampler2D uTex; uniform float uTime, uAspect, uImgAspect, uHover, uZoom; uniform vec2 uMouse;
      varying vec2 vUv;
      vec2 cover(vec2 uv){
        vec2 s = uAspect > uImgAspect ? vec2(1.0, uImgAspect / uAspect) : vec2(uAspect / uImgAspect, 1.0);
        return (uv - 0.5) * s / uZoom + 0.5;
      }
      void main(){
        vec2 uv = vUv;
        vec2 iu = cover(uv);
        // El agua ocupa la franja baja de la foto; arriba sólo se mece el follaje.
        float water = smoothstep(0.52, 0.3, iu.y) * smoothstep(0.02, 0.16, iu.y);
        vec2 d = vec2(sin(iu.y * 70.0 + uTime * 1.2) + sin(iu.y * 31.0 - uTime * 0.8),
                      cos(iu.x * 26.0 + uTime * 0.9)) * 0.0016 * water;
        d.x += sin(uTime * 0.45 + iu.y * 5.0) * 0.0011 * (1.0 - water);
        vec2 a = vec2(uAspect, 1.0);
        float dist = distance(uv * a, uMouse * a);
        float rip = sin(dist * 46.0 - uTime * 5.0) * exp(-dist * 6.5) * uHover;
        d += normalize(uv - uMouse + 1e-5) * rip * 0.0045;
        gl_FragColor = texture2D(uTex, cover(uv + d));
      }`,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const camera = new THREE.Camera();

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    uniforms.uAspect.value = w / h;
  };

  const tex = new THREE.Texture(img);
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const ready = () => {
    tex.needsUpdate = true;
    uniforms.uTex.value = tex;
    uniforms.uImgAspect.value = img.naturalWidth / img.naturalHeight;
    resize();
    renderer.render(scene, camera);
    canvas.classList.add('is-ready');
    play();
  };

  let raf = 0, visible = true, target = 0;
  const clock = new THREE.Clock();
  const frame = () => {
    uniforms.uTime.value = clock.getElapsedTime();
    uniforms.uHover.value += (target - uniforms.uHover.value) * 0.05;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const play = () => { if (!raf && visible && !document.hidden && uniforms.uTex.value) raf = requestAnimationFrame(frame); };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };

  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    uniforms.uMouse.value.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
    target = 1;
  });
  host.addEventListener('pointerleave', () => { target = 0; });
  window.addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? play() : pause(); }).observe(host);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));

  if (img.complete && img.naturalWidth) ready(); else img.addEventListener('load', ready, { once: true });
  return { zoom: uniforms.uZoom };
}
