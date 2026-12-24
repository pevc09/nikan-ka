// La materia de cada esfera: agua, fuego y tierra.
// Un solo cuadro a pantalla completa resuelve la esfera por rayos: vista desde fuera, al atravesarla y desde dentro.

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
  /** Color de una llama según su temperatura: rojo profundo, naranja, amarillo casi blanco. */
  vec3 ember(float h){ h = max(h, 0.0); return vec3(1.5 * h, 0.72 * pow(h, 2.3), 0.24 * pow(h, 4.5)); }
`;

export const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const HEAD = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uScene, uSoil;
  uniform mat4 uPI, uCW;
  uniform vec3 uCam, uPt, uTap;
  uniform vec4 uTch[8], uLast; // toques: punto y hora
  uniform vec2 uRad;
  uniform float uTime, uIn, uVeil, uHover, uAspect;
  ${NOISE}
  vec3 scn(vec2 uv){ return texture2D(uScene, clamp(uv, 0.002, 0.998)).rgb; }
  /** En la tarjeta el resplandor se apaga antes del borde del lienzo. */
  float edge(vec2 uv){ vec2 q = abs(uv - 0.5) * 2.0; return uVeil > 0.0 || uRad.y > 0.42 || uAspect != 1.0 ? 1.0 : smoothstep(1.0, 0.84, max(q.x, q.y)); }
  vec3 bloom(vec2 uv){
    vec3 s = textureLod(uScene, uv, 4.0).rgb * 2.0;
    vec2 o = uRad * 0.11;
    s += textureLod(uScene, uv + vec2(o.x, 0.0), 4.0).rgb + textureLod(uScene, uv - vec2(o.x, 0.0), 4.0).rgb;
    s += textureLod(uScene, uv + vec2(0.0, o.y), 4.0).rgb + textureLod(uScene, uv - vec2(0.0, o.y), 4.0).rgb;
    s /= 6.0; float m = max(s.r, max(s.g, s.b)); return s * max(m - 0.32, 0.0) / max(m, 1e-3); // se recorta la fuerza, no el color
  }
`;

// Agua: una gota enorme. Oleaje con normales verdaderas, refracción por los dos lados, y el jardín del santuario reflejado.
const WATER = /* glsl */`
  uniform sampler2D uGarden;
  vec3 garden(vec3 d, float lod){ return min(textureLod(uGarden, vec2(abs(atan(d.x, -d.z)) / 3.14159, asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5), lod).rgb, 0.34) * vec3(0.85, 1.05, 1.1) * 1.9; }
  /** Cada toque deja un anillo que se abre sobre la gota. */
  vec3 rings(vec3 p){
    vec3 g = vec3(0.0);
    for (int i = 0; i < 8; i++) { float a = uTime - uTch[i].w; if (a < 0.0 || a > 2.8) continue; vec3 v = p - uTch[i].xyz; float d = length(v), f = d - a * 0.95, e = f * 5.0; g += v / max(d, 0.02) * cos(f * 30.0) * exp(-e * e - a * 1.3) * 3.4; }
    return g;
  }
  /** Pendiente del oleaje: ondas suaves en varias direcciones que se cruzan, más las que nacen donde se toca. */
  vec3 swell(vec3 p){
    float t = uTime; vec3 q = p + 0.16 * sin(p.yzx * 2.7 + vec3(t * 0.31, t * 0.23, -t * 0.27)), g = vec3(0.0), k;
    k = vec3(1.9, 2.6, 0.7); g += k * cos(dot(q, k) + t * 0.9) * 0.085;
    k = vec3(-2.8, 1.7, 2.4); g += k * cos(dot(q, k) - t * 1.1) * 0.060;
    k = vec3(3.9, -3.1, 2.9); g += k * cos(dot(q, k) + t * 1.5) * 0.030;
    k = vec3(-5.7, -4.6, 3.3); g += k * cos(dot(q, k) - t * 1.9) * 0.015;
    k = vec3(6.1, 8.4, -5.2); g += k * cos(dot(q, k) + t * 2.6) * 0.0065;
    float d = distance(p, uPt); return g + normalize(p - uPt + 1e-4) * cos(d * 36.0 - t * 9.0) * exp(-d * 4.2) * uHover * 1.5 + rings(p);
  }
  float glint(vec3 r, vec3 l, float k){ return pow(max(dot(r, normalize(l)), 0.0), k); }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4);
    float R = 1.0 + 0.016 * (sin(cd.x * 3.1 + uTime * 0.7) + sin(cd.y * 4.3 - uTime * 0.9 + cd.x * 2.0) + 0.5 * sin(cd.y * 8.0 + cd.x * 5.0 + uTime * 1.4)) * smoothstep(0.4, 1.0, d) * (1.0 + uHover * 0.6);
    { float a = uTime - uLast.w; if (a > 0.0 && a < 3.0) R += 0.035 * sin(a * 11.0 - 3.0 * dot(cd, uLast.xyz)) * exp(-a * 1.8) * smoothstep(0.4, 1.0, d); } // la gota entera tiembla
    float aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(R - aa * 1.8, R + aa * 0.4, d);
    vec3 glow = vec3(0.0015, 0.014, 0.017) * edge(uv) * exp(-max(d - R, 0.0) * 9.0);
    vec4 res = vec4(glow, 0.0);
    if (a > 0.0) {
    float h = sqrt(max(R * R - d * d, 0.0)); vec3 P = ro + rd * (tb - h), N = normalize(P);
    vec3 g = swell(P); g -= N * dot(g, N);
    vec3 n = normalize(N - g * 0.21), X = uCW[0].xyz, Y = uCW[1].xyz;
    vec3 rr = refract(rd, n, 0.752); float len = max(-2.0 * dot(P, rr), 0.05); vec3 P2 = P + rr * len, n2 = -normalize(P2 + (n - N) * 0.35), ex = refract(rr, n2, 1.33); if (dot(ex, ex) < 0.1) ex = reflect(rr, n2);
    // Lo de dentro, visto a través del agua: casi intacto al centro y muy torcido hacia el borde, con un leve arcoíris.
    vec2 off = (vec2(dot(N, X), dot(N, Y)) * -0.30 * pow(d, 5.0) - vec2(dot(g, X), dot(g, Y)) * 0.016) * uRad;
    vec3 col = vec3(scn(uv + off * 1.025).r, scn(uv + off).g, scn(uv + off * 0.975).b) + bloom(uv + off) * 0.45;
    col = mix(col, garden(ex, 1.5 + 3.0 * smoothstep(0.84, 1.0, d)) * vec3(0.30, 0.78, 0.80) + vec3(0.0, 0.018, 0.022), smoothstep(0.74, 1.0, d) * 0.82);
    col *= exp(-vec3(0.34, 0.05, 0.045) * len);
    vec3 r = reflect(rd, n); float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 sky = garden(r, 2.2) + vec3(0.32, 0.5, 0.56) * smoothstep(0.25, 0.95, r.y) * 1.2;
    col = mix(col, sky, min(f * 1.15, 0.62)) + sky * 0.02;
    vec3 L1 = vec3(-0.62, 1.0, 0.30), L2 = vec3(0.90, 0.30, 0.25);
    col += vec3(0.95, 1.0, 0.98) * (glint(r, L1, 1500.0) * 5.0 + glint(r, L1, 90.0) * 0.10) + vec3(1.0, 0.72, 0.42) * (glint(r, L2, 1800.0) * 3.0 + glint(r, L2, 60.0) * 0.05);
    // La luz que entra por arriba se junta abajo, del lado contrario, y ahí dibuja las mallas brillantes.
    float foc = pow(max(dot(normalize(P2), normalize(vec3(0.42, -0.72, -0.1))), 0.0), 5.0);
    col += vec3(0.35, 0.85, 0.80) * foc * (0.10 + 0.8 * caustic(P2.xz * 0.7 + P2.y * 0.4, uTime * 0.5)) * smoothstep(0.45, 0.95, d) * 0.55;
    col *= 1.0 - 0.6 * smoothstep(R - 0.022, R, d);
    res = vec4(mix(glow, col, a), a); }
    return res;
  }
  vec3 inside(vec2 uv, vec3 rd){
    vec2 w = vec2(sin(uv.y * 17.0 + uTime * 1.1) + sin(uv.y * 41.0 - uTime * 1.6) * 0.4, cos(uv.x * 14.0 + uTime * 0.9)) * 0.0016;
    { float a = uTime - uTap.z; if (a > 0.0 && a < 2.6) { vec2 v = (uv - uTap.xy) * vec2(uAspect, 1.0); float d = length(v), f = d - a * 0.42, e = f * 9.0; w += v / max(d, 0.01) * cos(f * 62.0) * exp(-e * e - a * 1.5) * 0.013; } }
    vec3 col = scn(uv + w) + bloom(uv + w) * 0.7;
    vec2 q = vec2((uv.x - 0.42) * uAspect, 1.5 - uv.y); float an = q.x / q.y;
    float ray = n3(vec3(an * 9.0 + 20.0, uTime * 0.16, 1.0)) * n3(vec3(an * 24.0 + 50.0, uTime * 0.24, 5.0));
    col += vec3(0.20, 0.42, 0.40) * pow(ray, 1.8) * smoothstep(0.1, 1.05, uv.y) * 0.5;
    return col * (1.0 - 0.5 * smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.1, 1.2))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.05);
    float s = fbm(vec3(cos(an) * 3.0, sin(an) * 3.0, z * 3.2 - uTime * 4.2));
    vec3 c = mix(vec3(0.001, 0.020, 0.028), vec3(0.022, 0.175, 0.19), s * s * 1.5);
    for (int i = 0; i < 3; i++) { // tres cortinas de burbujas que pasan hacia quien entra
      float ph = fract(uTime * 0.55 + float(i) / 3.0), an2 = float(i) * 1.7;
      vec2 g = mat2(cos(an2), sin(an2), -sin(an2), cos(an2)) * q * mix(30.0, 4.0, sqrt(ph)) + float(i) * 13.7, id = floor(g), f = fract(g) - 0.5;
      vec2 k = fract(sin(vec2(dot(id, vec2(12.98, 78.2)), dot(id, vec2(39.3, 11.1)))) * 43758.5);
      float rr = 0.03 + 0.22 * k.x * k.x * k.x; vec2 l = f - (k - 0.5) * (0.9 - 2.0 * rr); float e = length(l) / rr;
      float on = step(0.35, fract(k.x * 7.3 + k.y)) * smoothstep(0.0, 0.25, ph) * smoothstep(1.0, 0.7, ph);
      c += on * (vec3(0.16, 0.46, 0.48) * pow(min(e, 1.0), 5.0) * smoothstep(1.05, 0.96, e) * (0.45 + 0.75 * smoothstep(-0.6, 0.9, l.y / rr)) + vec3(0.8, 1.0, 0.97) * smoothstep(0.16, 0.04, length(l / rr - vec2(-0.38, 0.45))) + vec3(0.10, 0.30, 0.30) * smoothstep(0.5, 0.1, length(l / rr - vec2(0.3, -0.45))) * 0.5);
    }
    return c + vec3(0.25, 0.60, 0.58) * smoothstep(0.58, 0.9, s) * 0.35;
  }

`;

// Fuego: llamas con volumen. El rayo atraviesa la capa que arde y va sumando luz según la temperatura de cada punto.
const FIRE = /* glsl */`
  float burn(vec3 p, float clear){
    float r = length(p), up = 0.5 + 0.5 * p.y / r, dp = distance(p / r, uPt), heat = uHover * exp(-dp * dp * 13.0) * 0.66, a = uTime - uLast.w; // la llama sigue al dedo
    if (a > 0.0 && a < 2.6) { float w = (distance(p / r, uLast.xyz) - a * 1.35) * 4.2; heat += exp(-w * w - a * 1.5) * 0.85; }
    float reach = 0.05 + 0.30 * up * up + 0.05 * uHover + 0.14 * heat, e = (r - 0.95) / reach;
    if (e > 1.35) return 0.0;
    vec3 q = p * vec3(2.5, 1.05, 2.5); q.y -= uTime * 1.35;
    float w = n3(q * 0.8 + 3.0); q.xz += (w - 0.5) * 1.5; q.y += w * 0.6;
    float n = n3(q * 1.25) * 0.55 + n3(q * vec3(3.3, 2.5, 3.3) - vec3(0.0, uTime * 0.9, 0.0)) * 0.29 + n3(q * vec3(8.0, 5.5, 8.0) - vec3(0.0, uTime * 1.7, 0.0)) * 0.16;
    return clamp((n - 0.5) * 3.7 + 0.24 - max(e, 0.0) * 0.95 - clear + heat + 0.42 * smoothstep(-0.25, -1.0, p.y), 0.0, 1.0) * smoothstep(0.70, 0.90, r) * smoothstep(1.30, 1.20, r);
  }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float O = 1.30, I = 0.72;
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c);
    vec3 glow = vec3(0.055, 0.013, 0.003) * edge(uv) * exp(-max(d - 1.0, 0.0) * 7.0);
    vec4 res = vec4(glow, 0.0);
    if (d < O) {
    float a = 1.0 - smoothstep(0.90, 1.0, d + (n3(vec3(uv * 14.0, uTime * 0.8)) - 0.5) * 0.09);
    vec3 col = vec3(0.0);
    if (a > 0.0) { vec2 hz = vec2(n3(vec3(uv * 26.0, uTime * 2.2) - vec3(0.0, uTime * 3.4, 0.0)) - 0.5, 0.0) * 0.03 * uRad; col = scn(uv + hz) + bloom(uv) * 1.0; }
    float ho = sqrt(O * O - d * d), hi = d < I ? sqrt(I * I - d * d) : 0.0, t0 = max(tb - ho, 0.0), t1 = tb - hi; // sólo la mitad de enfrente: la de atrás arde detrás de la casa
    float clear = 0.75 * smoothstep(1.0, 0.45, d), T = 1.0; vec3 L = vec3(0.0);
    const int ST = 22; float dt = max(t1 - t0, 0.0) / float(ST), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uTime * 41.0); // el grano cambia en cada cuadro y el ojo lo promedia
    for (int i = 0; i < ST; i++) { float k = burn(ro + rd * (t0 + (float(i) + j) * dt), clear); if (k <= 0.0) continue; L += T * ember(k) * k * dt * 15.0; T *= exp(-k * dt * 4.0); }
    float ed = edge(uv); L *= ed;
    float al = max(a, clamp(max(L.r, L.g) * 0.8, 0.0, 1.0));
    res = vec4(col * a * mix(1.0, T, ed) + L + glow * (1.0 - a), al); }
    return res;
  }
  vec3 inside(vec2 uv, vec3 rd){
    float hz = n3(vec3(uv.x * 22.0, uv.y * 13.0 - uTime * 2.8, uTime)) - 0.5;
    vec3 col = scn(uv + vec2(hz * 0.0035, 0.0)) + bloom(uv) * 1.1;
    float sm = fbm(vec3(uv.x * uAspect * 1.6, uv.y * 2.0 - uTime * 0.10, uTime * 0.07)); // humo que cruza, teñido por el fuego
    col = mix(col, vec3(0.050, 0.024, 0.014), smoothstep(0.52, 0.85, sm) * smoothstep(0.35, 1.0, uv.y) * 0.6);
    return col * (1.0 - 0.5 * smoothstep(0.4, 0.95, length((uv - 0.5) * vec2(1.0, 1.15))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.06);
    float s = fbm(vec3(cos(an) * 2.6, sin(an) * 2.6 - uTime * 1.2, z * 2.6 - uTime * 3.6));
    s = pow(clamp(s * 1.7 - 0.42, 0.0, 1.0), 1.5);
    return ember(s) * 1.25 + vec3(0.05, 0.008, 0.002);
  }

`;

// Tierra: un terrón arrancado del jardín. Musgo y tierra por fuera; el corte enseña humus, raicillas y piedras.
export const GATE = /* glsl */`
  const float RIM = 0.95;
  float jag(vec3 d){ return (n3(d * 2.6 + 4.0) - 0.5) * 0.42 + (n3(d * 9.0) - 0.5) * 0.13 + (n3(d * 27.0) - 0.5) * 0.05; }
  float gate(vec3 d){ return acos(clamp(dot(d, normalize(vec3(0.0, 0.05, 1.0))), -1.0, 1.0)) + jag(d); }
  float mossy(vec3 p){ return fbm(p * 3.4 + 9.0) + p.y * 0.22 + (n3(p * 19.0) - 0.5) * 0.16; }
`;
const EARTH = /* glsl */`
  uniform sampler2D uMoss, uRel; ${GATE}
  vec3 wt(vec3 n){ vec3 b = pow(abs(n), vec3(6.0)); return b / (b.x + b.y + b.z); }
  vec3 tri(sampler2D t, vec3 p, vec3 b, float l){ return textureLod(t, p.zy, l).rgb * b.x + textureLod(t, p.xz, l).rgb * b.y + textureLod(t, p.xy, l).rgb * b.z; }
  float mossAt(vec3 p, float mh, float s, bool skin){ return skin ? smoothstep(0.44, 0.56, mossy(p) + (mh - s) * 0.25) : 0.0; }
  float high(vec3 p, vec3 b, float l, float m){ return mix(tri(uRel, p * 1.15, b, l).r, tri(uRel, p * 1.3, b, l).g * 0.9 + 0.35, m); }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4);
    float R = 1.0 + 0.07 * (fbm(cd * 4.2) - 0.5) + 0.022 * (n3(cd * 21.0) - 0.5) + 0.010 * (n3(cd * 48.0) - 0.5);
    float aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(R - aa, R + aa, d);
    vec3 glow = vec3(0.010, 0.008, 0.004) * edge(uv) * exp(-max(d - R, 0.0) * 9.0);
    float h = sqrt(max(R * R - d * d, 0.0)), t0 = tb - h, inn = 0.8;
    float hi = d < inn ? sqrt(inn * inn - d * d) : -1.0, t1 = hi > 0.0 ? tb - hi : tb + h;
    float hit = -1.0, k0 = 0.0; vec3 p = ro + rd * t0;
    const int ST = 18;
    if (a > 0.0) for (int i = 0; i < ST; i++) {
      float k = float(i) / float(ST - 1); p = ro + rd * mix(t0, t1, k); float r = length(p);
      if (gate(p / r) > mix(0.74, RIM, clamp((r - inn) / (1.0 - inn), 0.0, 1.0))) { hit = k; break; }
      k0 = k;
    }
    if (hit > 0.0) for (int i = 0; i < 5; i++) { float k = (k0 + hit) * 0.5; p = ro + rd * mix(t0, t1, k); float r = length(p); if (gate(p / r) > mix(0.74, RIM, clamp((r - inn) / (1.0 - inn), 0.0, 1.0))) hit = k; else k0 = k; }
    vec4 res = vec4(mix(glow, scn(uv) + bloom(uv) * 0.7, a), a);
    if (hit >= 0.0 && a > 0.0) {
    float px = abs(dFdy(vUv.y)) / uRad.y, l = max(log2(1200.0 * px) - 0.4, 0.0);
    float r = length(p), wall = clamp((r - inn) / (1.0 - inn), 0.0, 1.0); vec3 N = p / r, ax = vec3(0.0, 0.05, 1.0), cutN = normalize(ax + (ax * dot(N, ax) - N) * 0.55 + (vec3(n3(p * 6.0), n3(p * 6.0 + 11.0), 0.5) - 0.5) * 0.9);
    bool skin = hit == 0.0; vec3 Ng = skin ? N : cutN, b = wt(Ng), q = p * 1.15;
    vec3 soil = tri(uSoil, q, b, l), rel = tri(uRel, q, b, l), ms = tri(uMoss, p * 1.3, b, l); float mh = tri(uRel, p * 1.3, b, l).g, m = mossAt(p, mh, rel.r, skin);
    vec3 U1 = normalize(cross(Ng, vec3(0.31, 0.95, 0.07))), V1 = cross(Ng, U1); float ep = max(px * 1.4, 0.0022), h0 = high(p, b, l, m);
    vec3 n = normalize(Ng - (U1 * (high(p + U1 * ep, b, l, m) - h0) + V1 * (high(p + V1 * ep, b, l, m) - h0)) / ep * 0.055);
    vec3 L = normalize(vec3(-0.45, 0.8, 0.62)); float li = max(dot(n, L), 0.0), shade = smoothstep(-0.15, 0.5, dot(Ng, L));
    vec3 base;
    if (skin) base = mix(soil * vec3(0.46, 0.41, 0.37), ms, m) * mix(0.55 + 0.45 * rel.b, 0.35 + 0.95 * mh, m);
    else {
      float dep = (1.0 - r) + (n3(p * 7.0) - 0.5) * 0.07;                                     // qué tan hondo: humus oscuro arriba, barro abajo
      base = soil * mix(vec3(0.24, 0.21, 0.19), vec3(0.72, 0.60, 0.50), smoothstep(0.02, 0.15, dep)) * (0.25 + 0.75 * rel.b * rel.b);
      base = mix(base, soil * vec3(0.98, 0.66, 0.42), smoothstep(0.10, 0.2, dep) * 0.55 * smoothstep(0.35, 0.65, n3(p * 3.0 + 6.0)));
    }
    float ao = skin ? 1.0 : (0.34 + 0.66 * smoothstep(0.0, 0.85, wall)) * (0.55 + 0.45 * smoothstep(0.9, 0.2, N.y));
    vec3 col = base * (vec3(1.0, 0.90, 0.72) * li * shade * 3.3 * ao + mix(vec3(0.10, 0.085, 0.06), vec3(0.20, 0.27, 0.32), 0.5 + 0.5 * n.y) * 1.25 * ao);
    if (skin) col += ms * vec3(0.55, 0.62, 0.5) * pow(1.0 - max(dot(N, -rd), 0.0), 3.0) * m * 0.6 * (0.4 + 0.6 * max(N.y, 0.0));
    else col += base * vec3(1.0, 0.55, 0.22) * (1.0 - wall) * smoothstep(0.3, -0.7, N.y) * 0.9;     // la luz de las ventanas toca el borde de adentro
    res = vec4(mix(glow, col, a), a); }
    return res;
  }
  vec3 inside(vec2 uv, vec3 rd){
    vec3 col = scn(uv) + bloom(uv) * 0.8;
    vec2 q = vec2((uv.x - 0.62) * uAspect, 1.35 - uv.y); float an = q.x / q.y;
    float ray = n3(vec3(an * 7.0 + 20.0, uTime * 0.1, 1.0)) * n3(vec3(an * 17.0 + 50.0, uTime * 0.13, 5.0));
    col += vec3(0.50, 0.42, 0.26) * pow(ray, 1.9) * smoothstep(0.15, 1.0, uv.y) * 0.36;
    return col * (1.0 - 0.5 * smoothstep(0.38, 0.95, length((uv - 0.5) * vec2(1.05, 1.15))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.05) * 0.8 - uTime * 0.95;
    vec3 c = texture2D(uSoil, vec2(an / 6.2831 * 3.0, z)).rgb; c *= c * 1.5;
    float la = n3(vec3(cos(an) * 1.6, sin(an) * 1.6, z * 7.0)); c *= 0.35 + 1.1 * la;
    float w = an * 2.0690 + (n3(vec3(z * 1.7, 1.0, 2.0)) - 0.5) * 1.5, id = floor(w), k = fract(sin(id * 91.3) * 437.5);
    float th = abs(fract(w) - 0.2 - 0.6 * k - (n3(vec3(z * 5.0, id, 7.0)) - 0.5) * 0.25), wd = 0.018 + 0.05 * k; // raíces que pasan de largo
    c = mix(mix(vec3(0.115, 0.066, 0.032), vec3(0.018, 0.009, 0.004), th / wd), c, smoothstep(wd * 0.8, wd, th));
    c = mix(c, c * vec3(0.42, 0.62, 0.22), smoothstep(0.55, 0.75, n3(vec3(cos(an) * 2.0, sin(an) * 2.0, z * 2.0 + 9.0))) * 0.6);
    return c * (0.3 + 1.5 * r);
  }

`;

export const TONE = /* glsl */`
  vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  vec3 toScreen(vec3 x){ vec3 c = aces(max(x, 0.0) * 1.12); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;
const MAIN = /* glsl */`
  ${TONE}
  void main(){
    vec4 v = uPI * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rd = normalize((uCW * vec4(v.xyz / v.w, 0.0)).xyz);
    vec4 o = uIn > 0.5 ? vec4(inside(vUv, rd), 1.0) : shell(vUv, uCam, rd);
    if (uVeil > 0.0 && uVeil < 2.0) {
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0); float r = length(q) / (0.5 * length(vec2(uAspect, 1.0)));
      float n = fbm(vec3(q * 5.0, uTime * 0.8));
      float cov = uVeil < 1.0 ? smoothstep(0.0, 0.28, uVeil * 1.75 - r - n * 0.4) : smoothstep(0.0, 0.3, r + n * 0.4 + 0.3 - (uVeil - 1.0) * 2.0);
      o = mix(o, vec4(matter(q, r), 1.0), cov);
    }
    gl_FragColor = vec4(toScreen(o.rgb), o.a);
  }
`;
export const MATTER = { water: HEAD + WATER + MAIN, fire: HEAD + FIRE + MAIN, earth: HEAD + EARTH + MAIN };
