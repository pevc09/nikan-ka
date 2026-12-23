// Foto del estanque del inicio como agua viva: ondas suaves y onda del cursor. (El fondo de la página está en wall.js.)
import * as THREE from 'three';

const DPR = Math.min(window.devicePixelRatio || 1, 1.75);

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
