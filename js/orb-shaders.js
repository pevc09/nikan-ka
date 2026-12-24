// La materia de cada esfera: un globo de vidrio soplado que descansa en un cuenco hecho a mano.
// Fuego: cobre martillado. Agua: cerámica esmaltada. Tierra: barro bruñido con greca.
// Un solo cuadro a pantalla completa la resuelve por rayos, encima de la escena de la casa.

export const NOISE = /* glsl */`
  uniform sampler2D uNoise;
  float n3(vec3 x){
    vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    vec2 rg = textureLod(uNoise, (p.xy + vec2(37.0, 17.0) * p.z + f.xy + 0.5) / 256.0, 0.0).yx;
    return mix(rg.x, rg.y, f.z);
  }
  float fbm(vec3 p){ return n3(p) * 0.54 + n3(p * 2.03 + 7.1) * 0.29 + n3(p * 4.1 + 3.7) * 0.17; }
  float caustic(vec2 uv, float t){
    vec2 p = mod(uv * 6.2831, 6.2831) - 250.0, i = p; float c = 1.0;
    for (int n = 0; n < 3; n++) {
      float tt = t * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
    }
    c = 1.17 - pow(c / 3.0, 1.4);
    return min(pow(abs(c), 7.0), 1.6);
  }
`;


/** Altura del borde del cuenco (radio 1). */
export const LIP = -0.40;
export const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const TONE = /* glsl */`
  vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  vec3 toScreen(vec3 x){ vec3 c = aces(max(x, 0.0) * 1.12); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;

const HEAD = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uScene, uGarden;
  uniform mat4 uPI, uCW;
  uniform vec3 uCam, uPt;
  uniform vec4 uTch[8], uLast; // toques: punto y hora
  uniform vec2 uRad;
  uniform float uTime, uNear, uSoft, uHover, uAspect; // uNear: la cámara ya va entrando; uSoft: desenfoque
  const float LIP = ${LIP.toFixed(2)};
  ${NOISE}
  ${TONE}
  vec3 scn(vec2 uv){ return texture2D(uScene, clamp(uv, 0.002, 0.998)).rgb; }
  /** En la tarjeta el resplandor se apaga antes del borde del lienzo. */
  float edge(vec2 uv){ vec2 q = abs(uv - 0.5) * 2.0; return uRad.y > 0.42 || uAspect != 1.0 ? 1.0 : smoothstep(1.0, 0.84, max(q.x, q.y)); }
  vec3 bloom(vec2 uv){
    vec3 s = textureLod(uScene, uv, 4.0).rgb * 2.0;
    vec2 o = min(uRad, vec2(0.6)) * 0.10;
    s += textureLod(uScene, uv + vec2(o.x, 0.0), 4.0).rgb + textureLod(uScene, uv - vec2(o.x, 0.0), 4.0).rgb;
    s += textureLod(uScene, uv + vec2(0.0, o.y), 4.0).rgb + textureLod(uScene, uv - vec2(0.0, o.y), 4.0).rgb;
    s /= 6.0; float m = max(s.r, max(s.g, s.b)); return s * max(m - 0.30, 0.0) / max(m, 1e-3); // se recorta la fuerza, no el color
  }
  /** El jardín del santuario, reflejado en el vidrio y en los esmaltes. */
  vec3 env(vec3 d, float lod){ return min(textureLod(uGarden, vec2(abs(atan(d.x, -d.z)) / 3.14159, asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5), lod).rgb, 0.34) * 1.9 + vec3(0.30, 0.31, 0.30) * smoothstep(0.30, 1.0, d.y); }
  float glint(vec3 r, vec3 l, float k){ return pow(max(dot(r, normalize(l)), 0.0), k); }
  /** Cada toque deja un anillo que se abre despacio. */
  vec3 rings(vec3 p){
    vec3 g = vec3(0.0);
    for (int i = 0; i < 8; i++) { float a = uTime - uTch[i].w; if (a < 0.0 || a > 3.4) continue; vec3 v = p - uTch[i].xyz; float d = length(v), f = d - a * 0.62, e = f * 5.0; g += v / max(d, 0.02) * cos(f * 26.0) * exp(-e * e - a * 1.1) * 3.0; }
    return g;
  }
`;

// ───── el cuenco de cada elemento: `carve` es el relieve labrado; `clay`, el material ─────
const BOWL = {
  fire: /* glsl */`
  float carve(vec3 n){ // golpes de martillo
    float la = asin(clamp(n.y, -1.0, 1.0)), an = atan(n.x, n.z); vec2 p = vec2(an * cos(la), la) * 9.0, c = floor(p); float s = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = c + vec2(float(x), float(y)), k = fract(sin(vec2(dot(g, vec2(12.98, 78.2)), dot(g, vec2(39.3, 11.1)))) * 43758.5), v = g + 0.2 + k * 0.6 - p; s += exp(-6.5 * dot(v, v)); }
    return -log(max(s, 1e-3)) * 0.0024;
  }
  vec3 clay(vec3 p, vec3 n, vec3 rd, float ao){
    vec3 r = reflect(rd, n), F0 = mix(vec3(0.80, 0.33, 0.18), vec3(0.50, 0.18, 0.11), smoothstep(0.35, 0.75, n3(p * 5.0))); float f = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 c = mix(F0, vec3(1.0, 0.86, 0.74), f) * (env(r, 4.6) * 1.45 + vec3(0.075, 0.055, 0.046)) * ao;
    c += F0 * (glint(r, vec3(-0.55, 0.62, 0.62), 26.0) * 0.55 + glint(r, vec3(-0.55, 0.62, 0.62), 160.0) * 0.8 + glint(r, vec3(0.85, 0.10, 0.45), 14.0) * 0.22);
    return c + F0 * vec3(1.0, 0.55, 0.24) * exp((p.y - LIP) * 7.0) * 0.34; // las velas tiñen el borde
  }`,
  water: /* glsl */`
  float carve(vec3 n){ // olas en relieve sobre el torno
    float an = atan(n.x, n.z), y = n.y, w = y + 0.60 + 0.030 * sin(an * 9.0), w2 = y + 0.70 + 0.030 * sin(an * 9.0 + 1.4);
    return 0.0075 * smoothstep(0.026, 0.0, abs(w)) + 0.0060 * smoothstep(0.022, 0.0, abs(w2)) + 0.0009 * sin(y * 95.0 + sin(an * 2.0));
  }
  vec3 clay(vec3 p, vec3 n, vec3 rd, float ao){
    float an = atan(p.x, p.z), h = carve(normalize(p)) / 0.0075, pool = fbm(p * vec3(4.0, 1.6, 4.0) + 3.0); // el esmalte se junta en lo hondo
    vec3 b = mix(vec3(0.006, 0.075, 0.095), vec3(0.055, 0.285, 0.290), smoothstep(0.30, 0.72, pool) * 0.75 + 0.25 * h); b = mix(b, vec3(0.30, 0.46, 0.40), h * 0.45);
    b = mix(b, vec3(0.26, 0.15, 0.075), smoothstep(LIP - 0.040, LIP + 0.012, p.y + 0.010 * sin(an * 14.0) * n3(p * 9.0)) * 0.80); // el labio, donde el esmalte adelgaza
    vec3 L = normalize(vec3(-0.55, 0.75, 0.55)); float li = 0.22 + 0.78 * max(dot(n, L), 0.0); vec3 r = reflect(rd, n); float f = 0.045 + 0.95 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    return b * (vec3(1.0, 0.97, 0.90) * li * 1.35 + vec3(0.10, 0.16, 0.17)) * ao + env(r, 1.6) * f * 1.25 * ao + vec3(1.0, 0.98, 0.94) * (glint(r, L, 900.0) * 1.7 + glint(r, L, 60.0) * 0.10);
  }`,
  earth: /* glsl */`
  float carve(vec3 n){ // greca escalonada, incisa en el barro
    float an = atan(n.x, n.z) / 6.28318 * 16.0, y = (n.y + 0.735) / 0.21, s = 0.0;
    if (y > 0.04 && y < 0.96) { float x = fract(an), k = abs(x * 2.0 - 1.0), up = (1.0 - floor(k * 5.0) / 5.0) * 0.92 - 0.10, w = floor(y * 5.0) / 5.0; s = step(w + 0.02, up) * (1.0 - step(w + 0.42, up)); }
    float ln = smoothstep(0.010, 0.004, abs(n.y + 0.490)) + smoothstep(0.010, 0.004, abs(n.y + 0.770));
    return -0.0055 * s - 0.0040 * ln + 0.0012 * n3(n * 26.0) + 0.0005 * sin(n.y * 210.0);
  }
  vec3 clay(vec3 p, vec3 n, vec3 rd, float ao){
    float cut = smoothstep(0.0, -0.004, carve(normalize(p))); vec3 b = mix(vec3(0.41, 0.155, 0.070), vec3(0.30, 0.100, 0.048), smoothstep(0.3, 0.7, fbm(p * 3.0))); b *= 0.86 + 0.28 * n3(p * 60.0); b = mix(b, vec3(0.085, 0.034, 0.020), cut * 0.80);
    vec3 L = normalize(vec3(-0.45, 0.80, 0.62)); float li = 0.20 + 0.80 * max(dot(n, L), 0.0); vec3 r = reflect(rd, n); float f = 0.03 + 0.5 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    return b * (vec3(1.0, 0.92, 0.78) * li * 1.55 + vec3(0.13, 0.13, 0.12)) * ao + env(r, 4.0) * f * (1.0 - cut) * ao + vec3(1.0, 0.86, 0.68) * glint(r, L, 16.0) * 0.10 * (1.0 - cut);
  }`,
};

// ───── carácter de cada vidrio: qué tanto ondula al tocarlo, su luz y el velo de copal que lo envuelve ─────
const MOOD = {
  fire: 'const float WAVE = 0.05; const vec3 TINT = vec3(0.095, 0.034, 0.014), VEIL = vec3(0.42, 0.185, 0.095), GLOW = vec3(0.050, 0.019, 0.008);',
  water: 'const float WAVE = 0.11; const vec3 TINT = vec3(0.010, 0.062, 0.066), VEIL = vec3(0.13, 0.300, 0.300), GLOW = vec3(0.003, 0.022, 0.025);',
  earth: 'const float WAVE = 0.05; const vec3 TINT = vec3(0.066, 0.038, 0.013), VEIL = vec3(0.330, 0.205, 0.085), GLOW = vec3(0.028, 0.017, 0.006);',
};

const GLOBE = /* glsl */`
  /** Hilos de humo de copal: seda que se enrosca despacio alrededor del globo. */
  float veil(vec2 q, float d){
    vec2 p = q * vec2(0.95, 0.62); p.y -= uTime * 0.035; float w = n3(vec3(p * 1.5, uTime * 0.04)) * 0.7 + n3(vec3(p * 3.1 + 5.0, uTime * 0.05)) * 0.18;
    float a = n3(vec3(p * 1.6 + w * 1.7, uTime * 0.04)), b = n3(vec3(p * 2.1 - w * 1.5 + 9.0, uTime * 0.045 + 4.0));
    return smoothstep(0.42, 0.95, a) * (0.5 + 0.8 * b) * smoothstep(0.45, 1.0, d) * smoothstep(1.22, 0.98, d) * smoothstep(1.05, -0.45, q.y);
  }
  vec3 glass(vec2 uv, vec3 P, vec3 N, vec3 rd, vec2 q, float d, float R){
    vec3 X = uCW[0].xyz, Y = uCW[1].xyz, g = rings(P); float far = 1.0 - uNear;
    { float k = distance(P, uPt); g += normalize(P - uPt + 1e-4) * cos(k * 24.0 - uTime * 5.0) * exp(-k * 4.0) * uHover * 0.9; }
    g -= N * dot(g, N); vec3 n = normalize(N - g * WAVE);
    vec2 off = ((vec2(dot(N, X), dot(N, Y)) * -0.07 * pow(d, 9.0)) - vec2(dot(g, X), dot(g, Y)) * WAVE * 0.075) * uRad * far;
    off += pond(P, rd) * far;
    vec3 c = vec3(scn(uv + off * 1.02).r, scn(uv + off).g, scn(uv + off * 0.98).b) + bloom(uv + off) * 0.75, r = reflect(rd, n);
    float f = 0.035 + 0.96 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 s = mix(c, env(r, 1.4) * 1.1 + TINT, min(f, 0.70)) + TINT * pow(d, 7.0) * 1.3;
    vec3 K = vec3(-0.60, 0.86, 0.42); vec2 w = vec2(dot(r, normalize(cross(K, vec3(0.0, 1.0, 0.0)))), dot(r, normalize(K)));
    s += vec3(1.0, 0.98, 0.94) * (smoothstep(0.80, 0.99, w.y) * smoothstep(0.42, 0.05, abs(w.x)) * smoothstep(0.62, 0.86, d) * 0.26 + glint(r, K, 40.0) * 0.05 + glint(r, vec3(0.92, 0.25, 0.30), 1400.0) * 0.40); // una ventana reflejada
    s *= 1.0 - 0.45 * smoothstep(R - 0.022, R, d); s *= 1.0 - 0.45 * smoothstep(0.07, 0.0, P.y - LIP - 0.018) * smoothstep(0.0, 0.5, N.z + 0.4);
    return mix(c, s, far);
  }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4); vec2 q = vec2(dot(c, uCW[0].xyz), dot(c, uCW[1].xyz));
    float lp = (cd.y - LIP) / 0.024, R = 1.0 + 0.016 * exp(-lp * lp), aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(R - aa * 1.8, R + aa * 0.4, d), ed = edge(uv);
    float v = veil(q, d) * (1.0 - uNear) * ed;
    vec3 glow = GLOW * ed * exp(-max(d - R, 0.0) * 10.0) * 0.8 * (1.0 - uNear) + VEIL * v * 0.16, col = vec3(0.0);
    if (a > 0.0) {
      float t = tb - sqrt(max(R * R - d * d, 0.0)); vec3 P = ro + rd * t, N = normalize(P);
      float top = LIP + 0.018, m = t > 0.0 ? smoothstep(top + aa * 1.5, top - aa * 1.5, P.y) : 0.0; vec3 G = vec3(0.0), B = vec3(0.0);
      if (m < 1.0) G = glass(uv, P, N, rd, q, d, R) + VEIL * v * 0.28;
      if (m > 0.0) {
        vec3 T = normalize(cross(vec3(0.0, 1.0, 0.02), N)), S = cross(N, T); float e = max(aa * 1.2, 0.0025), h = carve(N);
        vec3 n = normalize(N - (T * (carve(normalize(N + T * e)) - h) + S * (carve(normalize(N + S * e)) - h)) / e);
        float k = clamp((P.y - LIP + 0.006) / 0.024, -1.0, 1.0); if (k > -1.0) n = normalize(n * sqrt(1.0 - k * k * 0.96) + vec3(0.0, k, 0.0)); // el labio, redondo
        B = clay(P, n, rd, 0.30 + 0.70 * smoothstep(-1.02, -0.45, P.y)) + VEIL * v * 0.16;
      }
      col = mix(G, B, m);
    }
    return vec4(mix(glow, col, a), a);
  }
  void main(){
    vec4 v = uPI * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec4 o = shell(vUv, uCam, normalize((uCW * vec4(v.xyz / v.w, 0.0)).xyz));
    if (uSoft > 0.0) { // al entrar, el mundo se desenfoca como en un sueño
      vec3 s = vec3(0.0); float k = 0.0;
      for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + 0.5) / 14.0), t = float(i) * 2.39996; vec3 c = textureLod(uScene, clamp(vUv + vec2(cos(t) / uAspect, sin(t)) * r * uSoft * 0.030, 0.002, 0.998), uSoft * 3.2).rgb; s += c; k += 1.0; }
      o.rgb = mix(o.rgb, s / k + bloom(vUv) * 0.75, smoothstep(0.0, 0.35, uSoft) * o.a);
    }
    gl_FragColor = vec4(toScreen(o.rgb), o.a);
  }
`;
/** El espejo de agua junto a la Casa Agua, en coordenadas de la casa (a lo largo de la fachada, hacia afuera). */
export const POND = /* glsl */`float pondAt(vec2 p){ vec2 h = vec2(p.x * HC - p.y * HS, p.x * HS + p.y * HC); return min(h.y - 0.395 - 0.022 * sin(h.x * 6.0 + 1.0), h.x + 0.36 + 0.05 * sin(h.y * 9.0)); }`;
const pondFx = (hc, hs, y) => `const float HC = ${hc}, HS = ${hs}; ${POND}
  vec2 pond(vec3 P, vec3 rd){ // el reflejo se mece
    if (rd.y > -0.01) return vec2(0.0); vec3 w = P + rd * ((${y}) - P.y) / rd.y; float k = smoothstep(0.0, 0.03, pondAt(w.xz)) * step(length(w.xz), 0.9); if (k <= 0.0) return vec2(0.0);
    vec3 g = rings(vec3(w.x, w.y, w.z)) * 0.10; return (vec2(sin(w.z * 60.0 + uTime * 1.1 + sin(w.x * 21.0)) + 0.6 * sin(w.x * 47.0 - uTime * 0.9), sin(w.z * 74.0 - uTime * 1.3 + w.x * 12.0)) * 0.0030 + g.xz * 0.02) * k * uRad; }`;
/** `turn` es el giro de la casa; `level`, la altura del agua. */
export const matter = (el, turn, level) => HEAD + BOWL[el] + MOOD[el] + (el === 'water' ? pondFx(Math.cos(turn).toFixed(5), Math.sin(turn).toFixed(5), level.toFixed(3)) : 'vec2 pond(vec3 P, vec3 rd){ return vec2(0.0); }') + GLOBE;
