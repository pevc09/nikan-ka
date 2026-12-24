// Paisaje sonoro de Nikan Ká.
// Todo se sintetiza en el navegador con Web Audio: no hay archivos que descargar.
// Capas continuas (agua, viento, fuego, sartén) + eventos (aves, grillos, chispas)
// + foleys puntuales (cuenco, gota, vapor, tambor, copas).
// Para cambiar una capa por una grabación real, sustituye su nodo fuente en _build().

const LAYERS = ['water', 'wind', 'fire', 'sizzle', 'birds', 'crickets'];

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.volume = 0.85;
    this.levels = Object.fromEntries(LAYERS.map((n) => [n, 0]));
    this.gains = {};
    this.next = {};
  }

  /** Debe llamarse desde un gesto del usuario (clic o tecla). */
  async enable() {
    if (!this.ctx) this._build();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.on = true;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.5);
    this._apply(1.2);
  }

  disable() {
    this.on = false;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
  }

  /** Suspende o reanuda al ocultar o mostrar la pestaña. */
  hush(hidden) {
    if (!this.ctx || !this.on) return;
    if (hidden) this.ctx.suspend(); else this.ctx.resume();
  }

  /** Mezcla de ambiente de la escena: { water: .5, birds: .3 } */
  scene(mix = {}) {
    for (const n of LAYERS) this.levels[n] = mix[n] || 0;
    if (this.ctx) this._apply(1.6);
  }

  _apply(tau) {
    const t = this.ctx.currentTime;
    for (const n of LAYERS) this.gains[n].gain.setTargetAtTime(this.levels[n], t, tau);
  }

  // ───────────── construcción del grafo ─────────────
  _build() {
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new C());

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    // Filtro general: bajo el agua o la tierra, todo lo demás se oye apagado.
    this.veil = ctx.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 20000; this.veil.Q.value = 0.4;
    this.master.connect(this.veil).connect(comp).connect(ctx.destination);

    // Reverberación generada (cola de ruido que decae): da aire de jardín.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.6, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    this.reverb.connect(wet).connect(this.master);

    this.white = this._noise('white');
    this.pink = this._noise('pink');
    this.brown = this._noise('brown');

    for (const n of LAYERS) {
      const g = (this.gains[n] = ctx.createGain());
      g.gain.value = 0;
      g.connect(this.master);
      this.next[n] = 0;
    }
    this.gains.birds.connect(this.reverb);
    this.gains.crickets.connect(this.reverb);

    // Agua: ruido rosa en banda media que respira + brillo agudo.
    {
      const src = this._loop(this.pink);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.55;
      this._lfo(0.11, 380, bp.frequency);
      const body = ctx.createGain(); body.gain.value = 0.55;
      this._lfo(0.31, 0.12, body.gain);
      src.connect(bp).connect(body).connect(this.gains.water);
      const hi = ctx.createBiquadFilter(); hi.type = 'highpass'; hi.frequency.value = 4200;
      const hiG = ctx.createGain(); hiG.gain.value = 0.09;
      this._loop(this.white).connect(hi).connect(hiG).connect(this.gains.water);
    }
    // Viento entre hojas: ruido grave con ráfagas lentas.
    {
      const src = this._loop(this.brown);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.3;
      this._lfo(0.07, 260, lp.frequency);
      const g = ctx.createGain(); g.gain.value = 0.55;
      this._lfo(0.05, 0.3, g.gain);
      src.connect(lp).connect(g).connect(this.gains.wind);
      const leaves = ctx.createBiquadFilter(); leaves.type = 'bandpass'; leaves.frequency.value = 2600; leaves.Q.value = 0.4;
      const lg = ctx.createGain(); lg.gain.value = 0.02;
      this._lfo(0.09, 0.02, lg.gain);
      this._loop(this.pink).connect(leaves).connect(lg).connect(this.gains.wind);
    }
    // Fuego: rumor grave continuo. Las chispas se programan aparte.
    {
      const src = this._loop(this.brown);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
      const g = ctx.createGain(); g.gain.value = 0.9;
      this._lfo(0.9, 0.25, g.gain);
      src.connect(lp).connect(g).connect(this.gains.fire);
    }
    // Sartén: siseo agudo que tiembla.
    {
      const src = this._loop(this.white);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200;
      const g = ctx.createGain(); g.gain.value = 0.11;
      this._lfo(7.3, 0.035, g.gain);
      this._lfo(0.4, 0.04, g.gain);
      src.connect(hp).connect(g).connect(this.gains.sizzle);
    }

    this._timer = setInterval(() => this._schedule(), 180);
  }

  _noise(kind) {
    const ctx = this.ctx, len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    return buf;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx, len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _loop(buffer) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer; s.loop = true;
    s.start(0, Math.random() * 3);
    return s;
  }

  _lfo(freq, depth, param) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth;
    o.connect(g).connect(param); o.start();
  }

  _pan(node, x) {
    if (!this.ctx.createStereoPanner) return node;
    const p = this.ctx.createStereoPanner(); p.pan.value = x;
    node.connect(p); return p;
  }

  // ───────────── eventos programados ─────────────
  _schedule() {
    if (!this.on || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, ahead = now + 0.5;
    const due = (n, min, max, fn) => {
      if (this.levels[n] < 0.02) { this.next[n] = 0; return; }
      if (this.next[n] < now) this.next[n] = now + Math.random() * max;
      while (this.next[n] < ahead) { fn(this.next[n]); this.next[n] += min + Math.random() * (max - min); }
    };
    due('birds', 0.5, 3.2, (t) => this._bird(t));
    due('crickets', 0.36, 0.52, (t) => this._cricket(t));
    due('fire', 0.04, 0.42, (t) => this._crackle(t, this.gains.fire, 900, 4200, 0.5));
    due('sizzle', 0.03, 0.2, (t) => this._crackle(t, this.gains.sizzle, 3500, 9000, 0.16));
  }

  _bird(t) {
    const ctx = this.ctx, out = ctx.createGain();
    this._pan(out, Math.random() * 1.6 - 0.8).connect(this.gains.birds);
    const vol = 0.04 + Math.random() * 0.07;
    const kind = Math.random();
    const note = (at, f0, f1, dur) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out);
      o.start(at); o.stop(at + dur + 0.02);
    };
    const base = 2400 + Math.random() * 2200;
    if (kind < 0.4) {            // trino rápido
      const n = 4 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) note(t + i * 0.07, base * 1.25, base * (0.9 + Math.random() * 0.2), 0.05);
    } else if (kind < 0.75) {    // silbido descendente, dos veces
      note(t, base * 1.3, base * 0.8, 0.18);
      note(t + 0.26, base * 1.25, base * 0.75, 0.2);
    } else {                     // llamada de dos tonos
      note(t, base, base * 1.02, 0.12);
      note(t + 0.16, base * 0.74, base * 0.72, 0.22);
      if (Math.random() < 0.5) note(t + 0.5, base, base * 1.02, 0.12);
    }
  }

  _cricket(t) {
    const ctx = this.ctx;
    const f = Math.random() < 0.5 ? 4150 : 4680;
    const g = ctx.createGain(); g.gain.value = 0;
    const o = ctx.createOscillator(); o.frequency.value = f + Math.random() * 40;
    o.connect(g);
    this._pan(g, f > 4400 ? 0.55 : -0.5).connect(this.gains.crickets);
    for (let i = 0; i < 3; i++) {
      const a = t + i * 0.032;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.035, a + 0.006);
      g.gain.linearRampToValueAtTime(0, a + 0.022);
    }
    o.start(t); o.stop(t + 0.14);
  }

  _crackle(t, dest, lo, hi, vol) {
    const ctx = this.ctx, s = ctx.createBufferSource();
    s.buffer = this.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = lo + Math.random() * (hi - lo); bp.Q.value = 1.5 + Math.random() * 4;
    const g = ctx.createGain(), dur = 0.004 + Math.random() * 0.03, v = vol * Math.pow(Math.random(), 2.2);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp).connect(g);
    this._pan(g, Math.random() * 1.2 - 0.6).connect(dest);
    s.start(t, Math.random() * 3, dur + 0.02);
  }

  // ───────────── foleys ─────────────
  _ready() { return this.on && this.ctx && this.ctx.state === 'running'; }

  _out(pan = 0, wet = 0.5) {
    const g = this.ctx.createGain();
    const p = this._pan(g, pan);
    p.connect(this.master);
    const send = this.ctx.createGain(); send.gain.value = wet;
    p.connect(send).connect(this.reverb);
    return g;
  }

  /** Cuenco tibetano: parciales inarmónicos con batido lento. */
  bowl(freq = 220, vel = 0.3, pan = 0) {
    if (!this._ready()) return;
    const ctx = this.ctx, t = ctx.currentTime, out = this._out(pan, 0.7);
    [[1, 1, 7], [1.004, 0.5, 6], [2.71, 0.42, 4.2], [5.15, 0.16, 2.4], [8.3, 0.06, 1.4]].forEach(([r, a, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq * r;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vel * a * 0.5, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.1);
    });
  }

  /** Gota en el estanque. */
  drop(pan = 0, vel = 0.22) {
    if (!this._ready()) return;
    const ctx = this.ctx, t = ctx.currentTime + Math.random() * 0.02, out = this._out(pan, 0.6);
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f = 520 + Math.random() * 380;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 2.4, t + 0.07);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
  }

  /** Chapoteo: varias gotas y un soplo de agua. */
  splash(pan = 0) {
    if (!this._ready()) return;
    for (let i = 0; i < 5; i++) setTimeout(() => this.drop(pan + (Math.random() - 0.5) * 0.5, 0.12), i * 70 + Math.random() * 40);
    this._sweep(1800, 600, 0.5, 0.12, pan);
  }

  /** Barrido de ruido filtrado (vapor, llamarada, paso de escena). */
  _sweep(f0, f1, dur, vel, pan = 0, q = 0.9) {
    const ctx = this.ctx, t = ctx.currentTime, out = this._out(pan, 0.5);
    const s = ctx.createBufferSource(); s.buffer = this.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + dur * 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp).connect(g).connect(out);
    s.start(t, Math.random() * 2, dur + 0.05);
  }

  /** Agua sobre piedras calientes y tambor del temazcal. */
  steam() {
    if (!this._ready()) return;
    this._sweep(7000, 1400, 2.2, 0.2, 0, 0.6);
    this.drum(0.35);
    setTimeout(() => this.drum(0.22), 520);
  }

  drum(vel = 0.35) {
    if (!this._ready()) return;
    const ctx = this.ctx, t = ctx.currentTime, out = this._out(0, 0.4);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.28);
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.75);
  }

  /** Llamarada de la sartén. */
  flare() {
    if (!this._ready()) return;
    this._sweep(300, 2600, 0.9, 0.22, 0, 0.5);
  }

  /** Copas y loza en la mesa. */
  clink(pan = 0.2) {
    if (!this._ready()) return;
    const ctx = this.ctx, out = this._out(pan, 0.6);
    [0, 0.13].forEach((d, i) => {
      const t = ctx.currentTime + d;
      [[2637, 0.1], [3951, 0.05], [5274, 0.025]].forEach(([f, a]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f * (i ? 1.06 : 1);
        g.gain.setValueAtTime(a, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.6);
      });
    });
  }

  /** Golpe seco de madera para la interfaz. */
  knock(vel = 0.12) {
    if (!this._ready()) return;
    const ctx = this.ctx, t = ctx.currentTime, out = this._out(0, 0.25);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(420, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.05);
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.1);
  }

  /** Filtro general: cuánto dejan pasar el agua o la tierra. */
  _muffle(freq, tau) { this.veil.frequency.cancelScheduledValues(this.ctx.currentTime); this.veil.frequency.setTargetAtTime(freq, this.ctx.currentTime, tau); }

  /** Entrar a una esfera: zambullida, llamarada o hundirse en la tierra. */
  enter(kind) {
    if (!this._ready()) return;
    const at = (ms, fn) => setTimeout(() => this._ready() && fn(), ms);
    if (kind === 'water') {
      this._sweep(500, 2600, 0.7, 0.1, 0, 0.5);
      at(620, () => { this.splash(); this._sweep(2600, 180, 1.5, 0.34, 0, 0.5); this.drum(0.5); this._muffle(850, 0.25); });
      for (let i = 0; i < 16; i++) at(850 + i * 85 + Math.random() * 60, () => this.drop(Math.random() * 1.4 - 0.7, 0.2));
    } else if (kind === 'fire') {
      this._sweep(180, 900, 1.1, 0.24, 0, 0.35);
      at(600, () => { this._sweep(260, 3400, 1.3, 0.42, 0, 0.35); this.drum(0.45); this._muffle(9000, 0.3); });
      at(500, () => { const t = this.ctx.currentTime, out = this._out(0, 0.35); for (let i = 0; i < 46; i++) this._crackle(t + Math.random() * 1.9, out, 700, 5200, 0.85); });
    } else {
      this.drum(0.3); at(330, () => this.drum(0.42)); at(700, () => { this.drum(0.62); this._sweep(700, 90, 1.7, 0.5, 0, 0.4); this._muffle(2600, 0.35); });
      at(420, () => { const t = this.ctx.currentTime, out = this._out(0, 0.25); for (let i = 0; i < 60; i++) this._crackle(t + Math.pow(Math.random(), 0.8) * 1.7, out, 250, 1500, 0.8); });
    }
  }

  /** Tocar una esfera: gota, chisporroteo o tierra que cruje. */
  touch(kind, vel = 1) {
    if (!this._ready()) return;
    if (kind === 'water') { this.drop(Math.random() * 0.8 - 0.4, 0.2 * vel); if (vel === 1) setTimeout(() => this.drop(0.2, 0.1), 110); return; }
    const t = this.ctx.currentTime, out = this._out(0, 0.3), fire = kind === 'fire';
    if (vel === 1) fire ? this._sweep(240, 1500, 0.55, 0.13, 0, 0.4) : this._sweep(420, 160, 0.4, 0.10, 0, 0.5);
    for (let i = 0; i < 14 * vel; i++) this._crackle(t + Math.random() * 0.5, out, fire ? 900 : 260, fire ? 5200 : 1300, 0.6 * vel);
  }

  /** Volver a la superficie. */
  leave() {
    if (!this.ctx) return;
    this._muffle(20000, 0.3);
    if (this._ready()) this._sweep(300, 1900, 0.9, 0.14, 0, 0.4);
  }

  /** Paso de una escena a otra. */
  whoosh() {
    if (!this._ready()) return;
    this._sweep(260, 1500, 0.8, 0.05, 0, 0.4);
  }

  /** Dispara un foley por nombre (lo usan los atributos data-foley). */
  play(name) {
    const map = {
      drop: () => this.drop(-0.2), splash: () => this.splash(0.1), steam: () => this.steam(),
      clink: () => this.clink(), bowl: () => this.bowl(146.83, 0.4), flare: () => this.flare(),
      knock: () => this.knock(), drum: () => this.drum(),
    };
    if (map[name]) map[name]();
  }
}
