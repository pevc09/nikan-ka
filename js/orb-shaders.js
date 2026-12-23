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
  vec3 ember(float h){ return vec3(1.0, 0.0, 0.0) * smoothstep(0.0, 0.45, h) * 0.9 + vec3(0.55, 0.3, 0.02) * smoothstep(0.22, 0.75, h) + vec3(0.5, 0.45, 0.25) * smoothstep(0.7, 1.1, h); }
`;

export const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const HEAD = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uScene, uSoil;
  uniform mat4 uPI, uCW;
  uniform vec3 uCam, uPt;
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
    return max(s / 6.0 - 0.32, 0.0);
  }
`;

// Agua: superficie viva, refracción con un leve arcoíris, brillo de cielo y ondas donde se toca.
const WATER = /* glsl */`
  vec3 env(vec3 r){
    vec3 c = mix(vec3(0.004, 0.03, 0.04), vec3(0.16, 0.52, 0.56), smoothstep(-0.3, 1.0, r.y));
    c += vec3(0.75, 1.0, 0.98) * 0.7 * smoothstep(0.7, 1.0, dot(r, normalize(vec3(-0.5, 0.85, 0.1))));
    return c + vec3(0.7, 0.45, 0.25) * 0.3 * smoothstep(0.5, 1.0, dot(r, normalize(vec3(0.8, -0.25, 0.45))));
  }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4);
    float R = 1.0 + 0.03 * (n3(cd * 2.3 + vec3(0.0, uTime * 0.55, uTime * 0.2)) - 0.5) * smoothstep(0.4, 1.0, d) * (1.0 + uHover);
    float aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(R - aa, R + aa * 0.4, d);
    vec3 glow = vec3(0.006, 0.05, 0.056) * edge(uv) * exp(-max(d - R, 0.0) * 12.0);
    if (a <= 0.0) return vec4(glow, 0.0);
    float h = sqrt(max(R * R - d * d, 0.0)); vec3 P = ro + rd * (tb - h), N = normalize(P);
    vec3 q = P * 3.1 + vec3(0.0, uTime * 0.35, uTime * 0.22);
    vec3 g = vec3(n3(q), n3(q + 17.3), n3(q + 31.7)) - 0.5;
    q = P * 8.0 - vec3(uTime * 0.6, 0.0, uTime * 0.4);
    g += (vec3(n3(q), n3(q + 9.3), n3(q + 21.7)) - 0.5) * 0.35;
    float dp = distance(P, uPt);
    g += normalize(P - uPt + 1e-4) * sin(dp * 34.0 - uTime * 8.0) * exp(-dp * 3.6) * uHover * 0.55;
    vec3 n = normalize(N + g * 0.42), X = uCW[0].xyz, Y = uCW[1].xyz;
    vec2 off = (vec2(dot(N, X), dot(N, Y)) * -0.16 * pow(d, 4.0) + vec2(dot(g, X), dot(g, Y)) * 0.075) * uRad;
    vec3 col = vec3(scn(uv + off * 1.05).r, scn(uv + off).g, scn(uv + off * 0.95).b) + bloom(uv + off) * 0.7;
    float f = pow(1.0 - max(dot(n, -rd), 0.0), 3.2);
    col = mix(col, env(reflect(rd, n)), 0.03 + 0.82 * f);
    col += env(reflect(rd, n)) * 0.045;
    col += vec3(0.02, 0.1, 0.105) * pow(d / R, 9.0);
    return vec4(mix(glow, col, a), a);
  }
  vec3 inside(vec2 uv, vec3 rd){
    vec2 w = vec2(sin(uv.y * 17.0 + uTime * 1.1) + sin(uv.y * 41.0 - uTime * 1.6) * 0.4, cos(uv.x * 14.0 + uTime * 0.9)) * 0.0022;
    vec3 col = scn(uv + w) + bloom(uv + w) * 0.8;
    vec2 q = vec2((uv.x - 0.5) * uAspect, 1.3 - uv.y); float an = q.x / q.y;
    float ray = n3(vec3(an * 8.0 + 20.0, uTime * 0.22, 1.0)) * n3(vec3(an * 21.0 + 50.0, uTime * 0.3, 5.0));
    col += vec3(0.2, 0.56, 0.56) * pow(ray, 1.6) * smoothstep(0.1, 1.05, uv.y) * 0.6;
    return col * (1.0 - 0.42 * smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.1, 1.2))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.05);
    float s = fbm(vec3(cos(an) * 3.0, sin(an) * 3.0, z * 3.2 - uTime * 4.2));
    vec3 c = mix(vec3(0.005, 0.07, 0.09), vec3(0.09, 0.42, 0.46), s);
    for (int i = 0; i < 3; i++) { // tres cortinas de burbujas que pasan hacia quien entra
      float ph = fract(uTime * 0.55 + float(i) / 3.0), an2 = float(i) * 1.7;
      vec2 g = mat2(cos(an2), sin(an2), -sin(an2), cos(an2)) * q * mix(17.0, 2.6, sqrt(ph)) + float(i) * 13.7, id = floor(g), f = fract(g) - 0.5;
      vec2 k = fract(sin(vec2(dot(id, vec2(12.98, 78.2)), dot(id, vec2(39.3, 11.1)))) * 43758.5);
      float rr = 0.05 + 0.2 * k.x * k.x; vec2 l = f - (k - 0.5) * (0.9 - 2.0 * rr); float e = length(l) / rr;
      float on = step(0.35, fract(k.x * 7.3 + k.y)) * smoothstep(0.0, 0.25, ph) * smoothstep(1.0, 0.7, ph);
      c += on * (vec3(0.4, 0.75, 0.75) * smoothstep(0.55, 0.96, e) * smoothstep(1.06, 0.98, e) * 0.7 + vec3(0.9, 1.0, 0.97) * smoothstep(0.24, 0.1, length(l / rr - vec2(-0.35, 0.4))) * 0.9);
    }
    return c + vec3(0.8, 0.95, 0.92) * smoothstep(0.6, 0.86, s) * 0.8;
  }
`;

// Fuego: aire que tiembla, llamas que lamen la esfera por fuera y brasas.
const FIRE = /* glsl */`
  float tongue(vec3 p, float t){ p.y = p.y * 0.72 - t * 1.05; p.xz *= 1.55; float a = n3(p * 1.5); return fbm(p * 2.0 + vec3(a * 1.3, 0.0, a)); }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4);
    float aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    float e = max(d - 1.0, 0.0), up = 0.5 + 0.5 * cd.y;
    float reach = 0.05 + 0.2 * up * up + 0.05 * uHover;
    float hf = tongue(cd * 1.7 + vec3(0.0, -e * 1.2, 0.0), uTime * 1.15);
    float hl = clamp(hf * 1.85 - 0.36 - e / reach, 0.0, 1.0);
    hl *= edge(uv); vec3 glow = ember(hl) * 1.4 * hl + vec3(0.1, 0.022, 0.005) * edge(uv) * exp(-e * 9.0);
    float ga = clamp(hl * 0.75, 0.0, 1.0);
    if (a <= 0.0) return vec4(glow, ga);
    float h = sqrt(max(1.0 - d * d, 0.0)); vec3 P = ro + rd * (tb - h), B = ro + rd * (tb + h);
    vec2 hz = vec2(n3(vec3(uv * 26.0, uTime * 2.2) - vec3(0.0, uTime * 3.4, 0.0)) - 0.5, 0.0) * 0.035 * uRad;
    vec3 col = scn(uv + hz) + bloom(uv) * 1.25;
    float rim = pow(d, 5.0), low = smoothstep(-0.3, -1.05, P.y);
    float f1 = tongue(P * 1.25, uTime), f2 = tongue(B * 1.1 + 5.0, uTime * 0.8);
    float k = clamp(f1 * 1.9 - 1.12 + rim * 0.72 + low * 0.34 - (1.0 - d) * 0.22 + uHover * 0.1, 0.0, 1.2);
    col += ember(k) * k * 1.35 + ember(clamp(f2 * 1.6 - 0.95 + rim * 0.4, 0.0, 1.0)) * 0.22;
    col += vec3(0.6, 0.16, 0.03) * pow(d, 14.0);
    return vec4(mix(glow, col, a), max(a, ga));
  }
  vec3 inside(vec2 uv, vec3 rd){
    float hz = n3(vec3(uv.x * 22.0, uv.y * 13.0 - uTime * 2.8, uTime)) - 0.5;
    vec3 col = scn(uv + vec2(hz * 0.006, 0.0)) + bloom(uv) * 1.35;
    float side = abs(uv.x - 0.5) * 2.0;
    float f = tongue(vec3(uv.x * uAspect * 1.5, uv.y * 1.6, 2.0), uTime * 0.9);
    float k = clamp(f * 1.75 - 0.72 - uv.y * (2.3 - side * 1.35) + side * side * 0.2, 0.0, 1.0);
    col += ember(k) * k * 1.1;
    return col * (1.0 - 0.45 * smoothstep(0.4, 0.95, length((uv - 0.5) * vec2(1.0, 1.15))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.06);
    float s = fbm(vec3(cos(an) * 2.6, sin(an) * 2.6 - uTime * 1.2, z * 2.6 - uTime * 3.6));
    s = pow(clamp(s * 1.7 - 0.42, 0.0, 1.0), 1.5);
    return ember(s) * 1.25 + vec3(0.05, 0.008, 0.002);
  }
`;

// Tierra: bola de barro con grietas, musgo y piedras, abierta al frente; el corte deja ver las capas del suelo.
const EARTH = /* glsl */`
  vec3 soil(vec3 p, vec3 n){ vec3 b = pow(abs(n), vec3(5.0)); b /= b.x + b.y + b.z; p *= 0.95;
    vec3 c = texture2D(uSoil, p.zy).rgb * b.x + texture2D(uSoil, p.xz).rgb * b.y + texture2D(uSoil, p.xy).rgb * b.z; return c * c; }
  float gate(vec3 dir){ return acos(clamp(dot(dir, normalize(vec3(0.0, 0.05, 1.0))), -1.0, 1.0)) + (n3(dir * 2.6 + 4.0) - 0.5) * 0.42 + (n3(dir * 9.0) - 0.5) * 0.13; }
  vec4 shell(vec2 uv, vec3 ro, vec3 rd){
    float tb = -dot(ro, rd); vec3 c = ro + rd * tb; float d = length(c); vec3 cd = c / max(d, 1e-4);
    float R = 1.0 + 0.055 * (fbm(cd * 4.2) - 0.5);
    float aa = fwidth(d) + 1e-4, a = 1.0 - smoothstep(R - aa, R + aa, d);
    vec3 glow = vec3(0.03, 0.02, 0.008) * edge(uv) * exp(-max(d - R, 0.0) * 10.0);
    if (a <= 0.0) return vec4(glow, 0.0);
    float h = sqrt(max(R * R - d * d, 0.0)), t0 = tb - h, inn = 0.8;
    float hi = d < inn ? sqrt(inn * inn - d * d) : -1.0, t1 = hi > 0.0 ? tb - hi : tb + h;
    vec3 L = normalize(vec3(-0.45, 0.8, 0.62)); float hit = -1.0, k0 = 0.0; vec3 p = ro + rd * t0;
    const int ST = 18;
    for (int i = 0; i < ST; i++) {
      float k = float(i) / float(ST - 1); p = ro + rd * mix(t0, t1, k);
      float r = length(p);
      if (gate(p / r) > mix(0.74, 0.95, clamp((r - inn) / (1.0 - inn), 0.0, 1.0))) { hit = k; break; }
      k0 = k;
    }
    if (hit > 0.0) for (int i = 0; i < 5; i++) { // afina el corte para que las capas no salgan escalonadas
      float k = (k0 + hit) * 0.5; p = ro + rd * mix(t0, t1, k); float r = length(p);
      if (gate(p / r) > mix(0.74, 0.95, clamp((r - inn) / (1.0 - inn), 0.0, 1.0))) hit = k; else k0 = k;
    }
    vec3 col;
    if (hit < 0.0) col = scn(uv) + bloom(uv) * 0.8;
    else {
      float r = length(p); vec3 N = p / r;
      vec3 q = p * 9.0; vec3 g = vec3(n3(q), n3(q + 11.0), n3(q + 23.0)) - 0.5;
      if (hit == 0.0) {
        vec3 n = normalize(N + g * 0.75);
        vec3 s = soil(p, N) * 1.25;
        float cr = abs(n3(p * 5.0 + 3.0) - 0.5); s *= 0.35 + 0.65 * smoothstep(0.0, 0.05, cr);
        float m = smoothstep(0.42, 0.66, fbm(p * 3.4 + 9.0) + N.y * 0.24 - 0.02);
        s = mix(s, mix(vec3(0.035, 0.09, 0.02), vec3(0.17, 0.27, 0.05), n3(p * 34.0)), m);
        float li = max(dot(n, L), 0.0);
        col = s * (vec3(1.5, 1.32, 1.05) * li * 1.55 + vec3(0.15, 0.2, 0.21)) + vec3(0.05, 0.075, 0.075) * pow(d / R, 6.0) * (0.4 + 0.6 * N.y);
        float lip = gate(N); col += vec3(0.5, 0.3, 0.12) * smoothstep(1.02, 0.95, lip) * 0.22;
      } else {
        float y = p.y * 11.0 + n3(p * 4.0) * 2.4, k = fract(y), id = floor(y);
        float tn = fract(sin(id * 91.7) * 437.5);
        vec3 s = mix(vec3(0.16, 0.075, 0.035), vec3(0.42, 0.25, 0.12), tn) * (0.65 + 0.6 * n3(p * 22.0));
        s *= 0.6 + 0.4 * smoothstep(0.0, 0.16, k);
        float st = n3(p * 13.0 + 40.0); s = mix(s, vec3(0.2, 0.135, 0.085) * (0.7 + 0.9 * smoothstep(0.76, 0.95, st)), 0.8 * smoothstep(0.75, 0.78, st));
        float wall = clamp((r - inn) / (1.0 - inn), 0.0, 1.0);
        col = s * (0.32 + 1.05 * wall) * (0.62 + 0.5 * max(-N.y + 0.35, 0.0)) * vec3(1.15, 1.0, 0.82);
      }
    }
    return vec4(mix(glow, col, a), a);
  }
  vec3 inside(vec2 uv, vec3 rd){
    vec3 col = scn(uv) + bloom(uv) * 0.9;
    vec2 q = vec2((uv.x - 0.62) * uAspect, 1.35 - uv.y); float an = q.x / q.y;
    float ray = n3(vec3(an * 7.0 + 20.0, uTime * 0.1, 1.0)) * n3(vec3(an * 17.0 + 50.0, uTime * 0.13, 5.0));
    col += vec3(0.62, 0.42, 0.18) * pow(ray, 1.7) * smoothstep(0.15, 1.0, uv.y) * 0.45;
    return col * (1.0 - 0.5 * smoothstep(0.38, 0.95, length((uv - 0.5) * vec2(1.05, 1.15))));
  }
  vec3 matter(vec2 q, float r){
    float an = atan(q.y, q.x), z = log(r + 0.05) * 0.8 - uTime * 0.95;
    vec3 c = texture2D(uSoil, vec2(an / 6.2831 * 3.0, z)).rgb; c *= c;
    float la = n3(vec3(cos(an) * 1.6, sin(an) * 1.6, z * 7.0)); c *= 0.35 + 1.1 * la;
    float w = an * 2.0690 + (n3(vec3(z * 1.7, 1.0, 2.0)) - 0.5) * 1.5, id = floor(w), k = fract(sin(id * 91.3) * 437.5);
    float th = abs(fract(w) - 0.2 - 0.6 * k - (n3(vec3(z * 5.0, id, 7.0)) - 0.5) * 0.25), wd = 0.018 + 0.05 * k; // raíces que pasan de largo
    c = mix(mix(vec3(0.30, 0.18, 0.09), vec3(0.05, 0.026, 0.012), th / wd), c, smoothstep(wd * 0.8, wd, th));
    c = mix(c, c * vec3(0.5, 0.95, 0.35), smoothstep(0.55, 0.75, n3(vec3(cos(an) * 2.0, sin(an) * 2.0, z * 2.0 + 9.0))) * 0.6);
    return c * (0.3 + 1.5 * r);
  }
`;

const MAIN = /* glsl */`
  vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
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
    vec3 c = aces(max(o.rgb, 0.0) * 1.12);
    gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), o.a);
  }
`;
export const MATTER = { water: HEAD + WATER + MAIN, fire: HEAD + FIRE + MAIN, earth: HEAD + EARTH + MAIN };
