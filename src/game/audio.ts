class NightTrainAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private gunBus: GainNode | null = null;
  private gunReverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private minigunOsc: OscillatorNode | null = null;
  private minigunFilter: BiquadFilterNode | null = null;
  private minigunGain: GainNode | null = null;
  private chainsawOsc: OscillatorNode | null = null;
  private chainsawSubOsc: OscillatorNode | null = null;
  private chainsawFilter: BiquadFilterNode | null = null;
  private chainsawGain: GainNode | null = null;
  private truckOsc: OscillatorNode | null = null;
  private truckLfo: OscillatorNode | null = null;
  private truckLfoGain: GainNode | null = null;
  private truckGain: GainNode | null = null;
  private truckFilter: BiquadFilterNode | null = null;
  private lastZombieStepTime = 0;
  private lastZombieGroanTime = 0;
  private lastGunshotTime = 0;
  private lastRemoteGunshotTime = 0;
  private fartGuns = false;
  private muted = false;

  public setFartGuns(enabled: boolean): void {
    this.fartGuns = enabled;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
      this.setupGunBus(this.ctx);
      this.startNightWind();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupGunBus(ctx: AudioContext): void {
    if (!this.masterGain) return;
    // Shared punch bus: gentle soft-clip saturation -> compressor/limiter
    // so shots sound big and weighty on Quest speakers without clipping.
    const bus = ctx.createGain();
    bus.gain.value = 1.0;

    const shaper = ctx.createWaveShaper();
    const curveLen = 256;
    const curve = new Float32Array(curveLen);
    for (let i = 0; i < curveLen; i++) {
      const x = (i * 2) / (curveLen - 1) - 1;
      curve[i] = Math.tanh(x * 1.95) / Math.tanh(1.95);
    }
    shaper.curve = curve;
    shaper.oversample = 'none';

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.0025;
    comp.release.value = 0.11;

    bus.connect(shaper);
    shaper.connect(comp);
    comp.connect(this.masterGain);

    // Single shared short outdoor slapback/reverb tail mimicking the night rail yard
    const revSend = ctx.createGain();
    revSend.gain.value = 0.28;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.createOutdoorImpulse(ctx, 0.44);

    const revFilter = ctx.createBiquadFilter();
    revFilter.type = 'lowpass';
    revFilter.frequency.value = 2100;

    const revOut = ctx.createGain();
    revOut.gain.value = 0.65;

    revSend.connect(convolver);
    convolver.connect(revFilter);
    revFilter.connect(revOut);
    revOut.connect(comp);

    this.gunBus = bus;
    this.gunReverbSend = revSend;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createOutdoorImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft decaying noise tail
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.7);
      data[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
    // Subtle early slapback reflections off rail-yard walls / buildings
    const taps = [
      { ms: 46, amp: 0.45 },
      { ms: 94, amp: 0.3 },
      { ms: 162, amp: 0.2 },
      { ms: 248, amp: 0.12 },
    ];
    for (const tap of taps) {
      const idx = Math.floor((tap.ms / 1000) * ctx.sampleRate);
      if (idx >= 0 && idx < length - 8) {
        for (let k = 0; k < 8; k++) {
          data[idx + k] += (Math.random() * 2 - 1) * tap.amp * (1 - k / 8);
        }
      }
    }
    return buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.72,
        this.ctx.currentTime,
        0.02,
      );
    }
    if (muted && this.minigunGain && this.ctx) {
      this.minigunGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    if (muted && this.chainsawGain && this.ctx) {
      this.chainsawGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    if (muted && this.truckGain && this.ctx) {
      this.truckGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Slight pink/brown tilt for warmer wind & gunfire
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
    }
    return buffer;
  }

  private startNightWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.windSource) {
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.windSource = src;
    this.windGain = gain;
  }

  public setWindIntensity(intensity: number): void {
    if (!this.ctx || !this.windGain) return;
    const target = 0.045 + Math.max(0, Math.min(1, intensity)) * 0.085;
    this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  private playFartGunshot(
    weaponId: string,
    now: number,
    vScale: number,
    dest: AudioNode,
    revDest: GainNode | null,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const jit = 0.86 + Math.random() * 0.3;

    let dur = 0.18;
    let f0 = 112;
    let f1 = 58;
    let flutterHz = 28;
    let flutterDepth = 26;
    let filtStart = 420;
    let filtQ = 6.2;
    let vol = 0.72;
    let revAmt = 0.65;

    if (weaponId === 'smg' || weaponId === 'minigun') {
      dur = weaponId === 'minigun' ? 0.095 : 0.11;
      f0 = weaponId === 'minigun' ? 140 : 165;
      f1 = weaponId === 'minigun' ? 78 : 96;
      flutterHz = 42;
      flutterDepth = 30;
      filtStart = 540;
      filtQ = 5.4;
      vol = weaponId === 'minigun' ? 0.56 : 0.52;
      revAmt = 0.38;
    } else if (weaponId === 'revolver' || weaponId === 'lmg') {
      dur = 0.24;
      f0 = 96;
      f1 = 44;
      flutterHz = 23;
      flutterDepth = 28;
      filtStart = 360;
      filtQ = 6.8;
      vol = 0.82;
      revAmt = 0.9;
    } else if (weaponId === 'shotgun') {
      dur = 0.3;
      f0 = 86;
      f1 = 36;
      flutterHz = 19;
      flutterDepth = 32;
      filtStart = 320;
      filtQ = 7.2;
      vol = 0.9;
      revAmt = 1.15;
    } else if (weaponId === 'sniper') {
      // Dramatic echoing marathon rip with a tiny upward squeak at the end
      dur = 0.48;
      f0 = 92;
      f1 = 48;
      flutterHz = 21;
      flutterDepth = 34;
      filtStart = 380;
      filtQ = 7.6;
      vol = 0.94;
      revAmt = 1.4;
    } else if (weaponId === 'carbine' || weaponId === 'rifle') {
      dur = 0.15;
      f0 = 126;
      f1 = 68;
      flutterHz = 32;
      flutterDepth = 24;
      filtStart = 450;
      filtQ = 5.8;
      vol = 0.66;
      revAmt = 0.58;
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1 * jit), now + dur * 0.82);
    if (weaponId === 'sniper') {
      osc.frequency.exponentialRampToValueAtTime(145 * jit, now + dur);
    }

    const lfo = this.ctx.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(flutterHz * (0.9 + Math.random() * 0.25), now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(flutterDepth, now);
    lfoGain.gain.exponentialRampToValueAtTime(4, now + dur);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(filtStart * jit, now);
    lp.frequency.exponentialRampToValueAtTime(135, now + dur);
    lp.Q.value = filtQ;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol * vScale, now + 0.012);
    g.gain.setValueAtTime(vol * vScale * 0.85, now + dur * 0.62);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.03);

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    if (revDest && revAmt > 0) {
      const rg = this.ctx.createGain();
      rg.gain.value = revAmt;
      g.connect(rg);
      rg.connect(revDest);
    }

    // Tiny puff of filtered air so it sounds extra cheeky
    const puff = this.ctx.createBufferSource();
    puff.buffer = this.noiseBuffer;
    const pbp = this.ctx.createBiquadFilter();
    pbp.type = 'bandpass';
    pbp.frequency.setValueAtTime(340 * jit, now);
    pbp.Q.value = 1.6;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(vol * 0.32 * vScale, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    puff.connect(pbp);
    pbp.connect(pg);
    pg.connect(dest);

    osc.start(now);
    osc.stop(now + dur + 0.04);
    lfo.start(now);
    lfo.stop(now + dur + 0.04);
    puff.start(now, Math.random() * 0.4, dur + 0.02);
  }

  public playGunshot(
    weaponId = 'pistol',
    fireInterval = 0.26,
    volumeScale = 1,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const isRemote = volumeScale < 0.85;
    // Light overlap protection so 4 players with miniguns stay crisp on Quest 3
    if (isRemote && now - this.lastRemoteGunshotTime < 0.032) {
      return;
    }
    let duck = 1;
    if (now - this.lastGunshotTime < 0.028) {
      duck = 0.72;
    }
    this.lastGunshotTime = now;
    if (isRemote) this.lastRemoteGunshotTime = now;

    const vScale = Math.max(0.15, Math.min(1.2, volumeScale)) * duck;
    const dest = this.gunBus ?? this.masterGain;
    const revDest = this.gunReverbSend;

    if (this.fartGuns) {
      this.playFartGunshot(weaponId, now, vScale, dest, revDest);
      return;
    }
    const pitchJit = 0.93 + Math.random() * 0.14;
    const whiteBuf = this.whiteNoiseBuffer ?? this.noiseBuffer;

    // Layer 1: crisp supersonic crack / transient bite
    const addSnap = (freq: number, dur: number, vol: number, q = 0.9) => {
      if (!this.ctx) return;
      const n = this.ctx.createBufferSource();
      n.buffer = whiteBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(freq * pitchJit, now);
      hp.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 0.32 * pitchJit), now + dur);
      hp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * vScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.015);
      n.connect(hp);
      hp.connect(g);
      g.connect(dest);
      n.start(now, Math.random() * 0.3, dur + 0.02);
    };

    // Layer 2: full powder roar / body (also feeds short outdoor rail-yard echo)
    const addCrack = (
      startFreq: number,
      endFreq: number,
      dur: number,
      vol: number,
      q = 0.75,
      reverbAmt = 0.75,
    ) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(startFreq * pitchJit, now);
      bp.frequency.exponentialRampToValueAtTime(Math.max(90, endFreq * pitchJit), now + dur);
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * vScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.035);
      noise.connect(bp);
      bp.connect(g);
      g.connect(dest);
      if (revDest && reverbAmt > 0) {
        const rg = this.ctx.createGain();
        rg.gain.value = reverbAmt;
        g.connect(rg);
        rg.connect(revDest);
      }
      noise.start(now, Math.random() * 0.4, dur + 0.05);
    };

    // Layer 3: sub-bass chest punch
    const addThump = (
      startFreq: number,
      endFreq: number,
      dur: number,
      vol: number,
      type: OscillatorType = 'triangle',
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq * (0.95 + Math.random() * 0.1), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(22, endFreq), now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * vScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.025);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    };

    // Layer 4: mechanical slide/bolt/brass foley
    const addMechClick = (offset: number, f0: number, f1: number, dur: number, vol: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * vScale, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.025);
    };

    const addScrape = (offset: number, freq: number, dur: number, vol: number) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const t = now + offset;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, t);
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * vScale, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      n.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      n.start(t, Math.random() * 0.4, dur + 0.02);
    };

    if (weaponId === 'revolver') {
      // Magnum cannon: whip-crack + booming mid roar + heavy chest slam + hammer ring
      addSnap(3600, 0.026, 0.56, 0.85);
      addCrack(1850, 260, 0.19, 0.88, 0.58, 1.0);
      addThump(165, 36, 0.16, 0.78, 'sine');
      addThump(260, 68, 0.09, 0.34, 'triangle');
      addMechClick(0.09, 1380, 760, 0.032, 0.18);
      return;
    }

    if (weaponId === 'smg') {
      addSnap(4100, 0.017, 0.34, 1.05);
      addCrack(2150, 660, 0.072, 0.46, 0.95, 0.45);
      addThump(235, 78, 0.058, 0.36, 'triangle');
      addMechClick(0.022, 1650, 920, 0.018, 0.09);
      return;
    }

    if (weaponId === 'carbine') {
      addSnap(3900, 0.02, 0.44, 0.92);
      addCrack(1950, 480, 0.095, 0.62, 0.78, 0.68);
      addThump(210, 58, 0.075, 0.48, 'triangle');
      addMechClick(0.032, 1480, 780, 0.022, 0.1);
      return;
    }

    if (weaponId === 'rifle') {
      addSnap(3700, 0.022, 0.48, 0.85);
      addCrack(1800, 400, 0.11, 0.68, 0.7, 0.78);
      addThump(195, 52, 0.088, 0.56, 'sine');
      addThump(290, 78, 0.052, 0.24, 'triangle');
      addMechClick(0.035, 1320, 690, 0.024, 0.11);
      return;
    }

    if (weaponId === 'lmg') {
      addSnap(3200, 0.024, 0.52, 0.78);
      addCrack(1380, 260, 0.145, 0.78, 0.6, 0.88);
      addThump(150, 34, 0.125, 0.68, 'sine');
      addThump(240, 62, 0.068, 0.28, 'triangle');
      return;
    }

    if (weaponId === 'minigun') {
      addSnap(3400, 0.018, 0.42, 0.88);
      addCrack(1520, 280, 0.082, 0.64, 0.68, 0.55);
      addThump(142, 38, 0.068, 0.54, 'triangle');
      return;
    }

    if (weaponId === 'sniper') {
      // Anti-material thunderclap: fierce snap + long dark booming tail + sub drop + crisp bolt cycle
      addSnap(4600, 0.034, 0.72, 0.65);
      addCrack(2650, 175, 0.36, 0.98, 0.48, 1.35);
      addThump(170, 24, 0.3, 0.92, 'sine');
      addThump(300, 56, 0.14, 0.4, 'triangle');
      const tEnd = Math.max(0.55, fireInterval);
      addMechClick(tEnd * 0.2, 720, 1180, 0.055, 0.22); // unlock & lift bolt
      addScrape(tEnd * 0.28, 1750, tEnd * 0.18, 0.18); // pull back
      addMechClick(tEnd * 0.48, 2200, 1500, 0.04, 0.15); // brass shell ping
      addScrape(tEnd * 0.58, 1520, tEnd * 0.2, 0.17); // push forward
      addMechClick(tEnd * 0.84, 980, 420, 0.07, 0.26); // bolt lock down
      return;
    }

    if (weaponId === 'shotgun') {
      // Wide heavy boom + sharp scatter snap + deep chest kick + chunky pump rack
      addSnap(3000, 0.03, 0.64, 0.6);
      addCrack(1250, 155, 0.23, 0.96, 0.46, 1.15);
      addThump(132, 28, 0.19, 0.88, 'sine');
      addThump(220, 52, 0.1, 0.38, 'triangle');
      const tEnd = Math.max(0.28, fireInterval);
      addScrape(tEnd * 0.28, 920, tEnd * 0.17, 0.24); // quick rack back
      addMechClick(tEnd * 0.47, 640, 310, 0.042, 0.22); // rear stop clack
      addScrape(tEnd * 0.6, 1180, tEnd * 0.17, 0.22); // rack forward
      addMechClick(tEnd * 0.84, 820, 360, 0.048, 0.26); // chamber lock chunk
      return;
    }

    // Default: Service Pistol (crisp snap + warm punch + light slide clack)
    addSnap(3800, 0.02, 0.46, 0.9);
    addCrack(1620, 380, 0.125, 0.68, 0.72, 0.72);
    addThump(182, 44, 0.105, 0.56, 'sine');
    addMechClick(0.036, 1520, 820, 0.022, 0.12);
  }

  public playDryFire(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.03);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const click = (offset: number, freqStart: number, freqEnd: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqStart, t);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, t + 0.045);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.06);
    };

    // Mag out click + slide rack clack
    click(0.02, 720, 320);
    click(0.32, 480, 920);
    click(0.76, 980, 560);
  }

  public playMagOut(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playMagIn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const snap = (offset: number, f0: number, f1: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.045);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.06);
    };
    snap(0, 420, 920);
    snap(0.09, 980, 580);
  }

  public playHolster(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.05);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playAmmoTick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1120, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playTruckArrive(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Subtle gravel tire roll fading in as the utility truck slows down
    if (this.noiseBuffer) {
      const tire = this.ctx.createBufferSource();
      tire.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(360, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 1.9);
      lp.Q.value = 0.7;
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.01, now);
      tg.gain.linearRampToValueAtTime(0.085, now + 0.6);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
      tire.connect(lp);
      lp.connect(tg);
      tg.connect(this.masterGain);
      tire.start(now, Math.random() * 0.4, 2.2);

      // Crisp pneumatic air-brake hiss as the truck comes to a halt
      const brk = this.ctx.createBufferSource();
      brk.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2200, now + 1.75);
      hp.Q.value = 1.4;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.001, now + 1.75);
      bg.gain.linearRampToValueAtTime(0.11, now + 1.82);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 2.25);
      brk.connect(hp);
      hp.connect(bg);
      bg.connect(this.masterGain);
      brk.start(now + 1.75, 0.25, 0.52);
    }

    // Gentle low suspension clunk on stop
    const clunk = this.ctx.createOscillator();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(88, now + 1.85);
    clunk.frequency.exponentialRampToValueAtTime(36, now + 2.02);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 1.85);
    cg.gain.linearRampToValueAtTime(0.14, now + 1.87);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 2.06);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(now + 1.85);
    clunk.stop(now + 2.08);
  }

  public setTruckEngineLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (clamped <= 0.01 || this.muted) {
      if (this.truckGain) {
        this.truckGain.gain.setTargetAtTime(0, now, 0.14);
      }
      return;
    }
    if (!this.truckOsc || !this.truckLfo || !this.truckLfoGain || !this.truckFilter || !this.truckGain) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 39;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 135;
      filter.Q.value = 1.6;

      // Subtle rhythmic diesel cylinder chug
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 6.2;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.018;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      osc.connect(filter);
      filter.connect(gain);
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      gain.connect(this.masterGain);
      osc.start();
      lfo.start();

      this.truckOsc = osc;
      this.truckLfo = lfo;
      this.truckLfoGain = lfoGain;
      this.truckFilter = filter;
      this.truckGain = gain;
    }
    const targetFreq = 37 + clamped * 16;
    const targetCutoff = 115 + clamped * 95;
    const targetChugRate = 5.4 + clamped * 3.8;
    const targetVol = 0.032 + clamped * 0.055;
    this.truckOsc.frequency.setTargetAtTime(targetFreq, now, 0.15);
    this.truckFilter.frequency.setTargetAtTime(targetCutoff, now, 0.15);
    this.truckLfo.frequency.setTargetAtTime(targetChugRate, now, 0.15);
    this.truckLfoGain.gain.setTargetAtTime(targetVol * 0.34, now, 0.15);
    this.truckGain.gain.setTargetAtTime(targetVol, now, 0.15);
  }

  public playTruckOpen(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Friendly double "meep-meep!" horn as awning pops open
    const horn = (offset: number, dur: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const h1 = this.ctx.createOscillator();
      const h2 = this.ctx.createOscillator();
      h1.type = 'square';
      h2.type = 'square';
      h1.frequency.setValueAtTime(440, t);
      h2.frequency.setValueAtTime(554.37, t);
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(0.1, t);
      hg.gain.exponentialRampToValueAtTime(0.001, t + dur);
      h1.connect(hg);
      h2.connect(hg);
      hg.connect(this.masterGain);
      h1.start(t);
      h2.start(t);
      h1.stop(t + dur + 0.01);
      h2.stop(t + dur + 0.01);
    };
    horn(0.04, 0.085);
    horn(0.17, 0.12);

    // Pneumatic awning hiss
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now + 0.22);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now + 0.22, 0.1, 0.22);
    }
  }

  public playTruckDepart(): void {
    // Awning remains open as the train pulls away from the parked trader truck
  }

  public playErrorBuzz(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const tone = (offset: number, f0: number, f1: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.linearRampToValueAtTime(f1, t + 0.085);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 640;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    };
    tone(0, 195, 165);
    tone(0.11, 155, 120);
  }

  public playScrapCrush(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const crunch = this.ctx.createOscillator();
    crunch.type = 'sawtooth';
    crunch.frequency.setValueAtTime(210, now);
    crunch.frequency.exponentialRampToValueAtTime(52, now + 0.18);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.28, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    crunch.connect(cg);
    cg.connect(this.masterGain);
    crunch.start(now);
    crunch.stop(now + 0.24);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.26, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now, 0.2, 0.18);
    }

    // Tiny refund coin chime
    const coin = this.ctx.createOscillator();
    coin.type = 'sine';
    coin.frequency.setValueAtTime(1174.66, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.15, now + 0.14);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    coin.connect(og);
    og.connect(this.masterGain);
    coin.start(now + 0.14);
    coin.stop(now + 0.3);
  }

  public playZombieHit(isHeadshot: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    // Slight offset (45ms) & lower gain keeps the gunshot punch completely audible
    const t = this.ctx.currentTime + 0.045;

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, t);
    thud.frequency.exponentialRampToValueAtTime(72, t + 0.05);

    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.095, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

    thud.connect(tGain);
    tGain.connect(this.masterGain);
    thud.start(t);
    thud.stop(t + 0.06);

    if (isHeadshot) {
      // Subtle crisp high tick instead of a loud overlapping ping
      const tick = this.ctx.createOscillator();
      tick.type = 'triangle';
      tick.frequency.setValueAtTime(1560, t + 0.01);
      tick.frequency.exponentialRampToValueAtTime(2080, t + 0.055);

      const pGain = this.ctx.createGain();
      pGain.gain.setValueAtTime(0.085, t + 0.01);
      pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      tick.connect(pGain);
      pGain.connect(this.masterGain);
      tick.start(t + 0.01);
      tick.stop(t + 0.08);
    }
  }

  public playZombiePop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime + 0.055;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.045);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.1);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playRoundClear(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + 0.08;
    // Warm celebratory brass/bell arpeggio (C5 - E5 - G5 - C6)
    const notes: Array<{ offset: number; freq: number; dur: number; vol: number }> = [
      { offset: 0, freq: 523.25, dur: 0.22, vol: 0.14 },
      { offset: 0.09, freq: 659.25, dur: 0.24, vol: 0.14 },
      { offset: 0.18, freq: 783.99, dur: 0.28, vol: 0.15 },
      { offset: 0.28, freq: 1046.5, dur: 0.55, vol: 0.18 },
    ];
    for (const n of notes) {
      const t = now + n.offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(n.vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.dur);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
    }
    // Gentle harmonic fifth shimmer on the final high C
    const bellT = now + 0.28;
    const bell = this.ctx.createOscillator();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(1567.98, bellT);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, bellT);
    bg.gain.linearRampToValueAtTime(0.07, bellT + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.001, bellT + 0.5);
    bell.connect(bg);
    bg.connect(this.masterGain);
    bell.start(bellT);
    bell.stop(bellT + 0.52);
  }

  public playBayonetHit(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now, 0.1, 0.08);
  }

  public playBarbedHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + 0.02;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCartDamage(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(140, now);
    osc1.frequency.exponentialRampToValueAtTime(58, now + 0.18);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(295, now);
    osc2.frequency.exponentialRampToValueAtTime(112, now + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.21);
    osc2.stop(now + 0.21);
  }

  public playCashDing(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const tone = (startOffset: number, freq: number, dur: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + startOffset;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };

    tone(0, 987.77, 0.1);
    tone(0.075, 1318.51, 0.18);
  }

  public playRailClack(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.15, Math.min(1, intensity));

    const clack = (offset: number, pitch: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.05);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.065);
    };

    // Classic double-axle rail joint "ka-chunk"
    clack(0, 165);
    clack(0.07, 135);
  }

  public playOverdrive(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Loud pressurized steam/turbine surge
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.9);
    bp.frequency.exponentialRampToValueAtTime(420, now + 2.1);
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.01, now);
    ng.gain.linearRampToValueAtTime(0.32, now + 0.25);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now, 0, 2.25);

    // Heavy engine rev-up drone
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(92, now + 1.9);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.26, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    osc.connect(lp);
    lp.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.05);
  }

  public playEnemyShot(isBurst: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isBurst ? 1150 : 900, now);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isBurst ? 0.16 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isBurst ? 0.08 : 0.1));
    n.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0, 0.11);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBurst ? 190 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.07);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playGrenadeThrow(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0.05, 0.18);
  }

  public playExplosion(large = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = large ? 0.62 : 0.28;
    const vol = large ? 0.52 : 0.28;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(large ? 950 : 1200, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + dur);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now, 0, dur + 0.04);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(large ? 115 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + dur * 0.85);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(vol * 0.9, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playShockZap(large = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = large ? 0.26 : 0.11;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(large ? 1280 : 1650, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(large ? 0.26 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playFreezeBurst(large = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = large ? [1320, 1760, 2349] : [1880, 2480];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.028;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + (large ? 0.28 : 0.14));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(large ? 0.14 : 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (large ? 0.3 : 0.16));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + (large ? 0.32 : 0.18));
    });
  }

  public playToxicHiss(large = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = large ? 0.65 : 0.2;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(large ? 1600 : 2100, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + dur);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(large ? 0.24 : 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0.2, dur + 0.04);
  }

  public playFlareIgnite(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    n.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0.1, 0.75);
  }

  public setMinigunSpinLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (clamped <= 0.01 || this.muted) {
      if (this.minigunGain) {
        this.minigunGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }
    if (!this.minigunOsc || !this.minigunFilter || !this.minigunGain) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 65;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 240;
      filter.Q.value = 2.4;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();

      this.minigunOsc = osc;
      this.minigunFilter = filter;
      this.minigunGain = gain;
    }
    // Electric rotary barrel whine rising with spinCharge
    const targetFreq = 58 + clamped * 168;
    const targetCutoff = 190 + clamped * 680;
    const targetVol = 0.03 + clamped * 0.11;
    this.minigunOsc.frequency.setTargetAtTime(targetFreq, now, 0.04);
    this.minigunFilter.frequency.setTargetAtTime(targetCutoff, now, 0.04);
    this.minigunGain.gain.setTargetAtTime(targetVol, now, 0.04);
  }

  public setChainsawSpinLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (clamped <= 0.01 || this.muted) {
      if (this.chainsawGain) {
        this.chainsawGain.gain.setTargetAtTime(0, now, 0.055);
      }
      return;
    }
    if (!this.chainsawOsc || !this.chainsawSubOsc || !this.chainsawFilter || !this.chainsawGain) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 34;

      const sub = this.ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 17;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      sub.start();

      this.chainsawOsc = osc;
      this.chainsawSubOsc = sub;
      this.chainsawFilter = filter;
      this.chainsawGain = gain;
    }
    // Two-stroke chainsaw sputter-to-roar rising with spinCharge
    const targetFreq = 32 + clamped * 96;
    const targetCutoff = 220 + clamped * 880;
    const targetVol = 0.032 + clamped * 0.125;
    this.chainsawOsc.frequency.setTargetAtTime(targetFreq, now, 0.045);
    this.chainsawSubOsc.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.045);
    this.chainsawFilter.frequency.setTargetAtTime(targetCutoff, now, 0.045);
    this.chainsawGain.gain.setTargetAtTime(targetVol, now, 0.045);
  }

  public playZombieStep(pan = 0, distFactor = 1): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastZombieStepTime < 0.24) return;
    this.lastZombieStepTime = now;

    const vol = Math.max(0.008, Math.min(1, distFactor)) * 0.048;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(250 + Math.random() * 190, now);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    n.connect(bp);
    bp.connect(g);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(panner);
      panner.connect(this.masterGain);
    } else {
      g.connect(this.masterGain);
    }
    n.start(now, Math.random() * 0.8, 0.11);
  }

  public playZombieGroan(
    pan = 0,
    distFactor = 1,
    kind: 'normal' | 'runner' | 'giant' = 'normal',
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastZombieGroanTime < 1.9) return;
    this.lastZombieGroanTime = now;

    const dur = kind === 'giant' ? 1.18 : kind === 'runner' ? 0.58 : 0.88;
    const startFreq =
      kind === 'giant'
        ? 82 + Math.random() * 14
        : kind === 'runner'
          ? 172 + Math.random() * 34
          : 124 + Math.random() * 24;
    const endFreq = startFreq * (0.64 + Math.random() * 0.1);
    const vol = Math.max(0.01, Math.min(1, distFactor)) * (kind === 'giant' ? 0.088 : 0.062);

    const out =
      typeof this.ctx.createStereoPanner === 'function'
        ? this.ctx.createStereoPanner()
        : null;
    if (out) {
      out.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      out.connect(this.masterGain);
    }
    const dest = out ?? this.masterGain;

    // Soft vocal formant groan
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(kind === 'giant' ? 280 : 410 + Math.random() * 90, now);
    formant.frequency.exponentialRampToValueAtTime(kind === 'giant' ? 190 : 280, now + dur);
    formant.Q.value = 3.1;

    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(vol, now + 0.12);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant);
    formant.connect(og);
    og.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    // Subtle breathy sigh layer
    if (this.noiseBuffer) {
      const br = this.ctx.createBufferSource();
      br.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(kind === 'giant' ? 360 : 540, now);
      bp.Q.value = 1.8;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(vol * 0.55, now + 0.1);
      bg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
      br.connect(bp);
      bp.connect(bg);
      bg.connect(dest);
      br.start(now, Math.random() * 0.6, dur + 0.02);
    }
  }

  public playLeverSwitch(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 210 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 420 : 140, now + 0.065);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playTeslaDischarge(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Electric coil hum-snap descending sweep
    const sweep = this.ctx.createOscillator();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(980, now);
    sweep.frequency.exponentialRampToValueAtTime(140, now + 0.52);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, now);
    bp.Q.value = 2.4;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    sweep.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    sweep.start(now);
    sweep.stop(now + 0.58);

    // Multi-burst crackle arcs
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.085 + Math.random() * 0.025;
      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(2200 + Math.random() * 1400, t);
        hp.Q.value = 1.6;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.28 - i * 0.04, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        n.connect(hp);
        hp.connect(ng);
        ng.connect(this.masterGain);
        n.start(t, Math.random() * 0.5, 0.11);
      }
      const zap = this.ctx.createOscillator();
      zap.type = 'square';
      zap.frequency.setValueAtTime(1600 - i * 180 + Math.random() * 300, t);
      zap.frequency.exponentialRampToValueAtTime(190, t + 0.075);
      const zg = this.ctx.createGain();
      zg.gain.setValueAtTime(0.11, t);
      zg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      zap.connect(zg);
      zg.connect(this.masterGain);
      zap.start(t);
      zap.stop(t + 0.09);
    }
  }

  public playArtilleryFire(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Deep hollow mortar "THOOMP"
    const body = this.ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(168, now);
    body.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.46, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    body.connect(bg);
    bg.connect(this.masterGain);
    body.start(now);
    body.stop(now + 0.44);

    // Metallic tube ring
    const tube = this.ctx.createOscillator();
    tube.type = 'triangle';
    tube.frequency.setValueAtTime(320, now);
    tube.frequency.exponentialRampToValueAtTime(112, now + 0.16);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.18, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    tube.connect(tg);
    tg.connect(this.masterGain);
    tube.start(now);
    tube.stop(now + 0.24);

    // Air burst pop
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now);
      lp.frequency.exponentialRampToValueAtTime(190, now + 0.32);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now, 0.05, 0.38);
    }
  }

  public playShieldPling(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1920 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.14);
    const over = this.ctx.createOscillator();
    over.type = 'sine';
    over.frequency.setValueAtTime(3480, now);
    over.frequency.exponentialRampToValueAtTime(2950, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    over.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    over.start(now);
    osc.stop(now + 0.17);
    over.stop(now + 0.17);
  }

  public playHelmetPop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 2.2;
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playMedicHeal(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523, now);
    osc.frequency.exponentialRampToValueAtTime(784, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playHazmatBurst(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.45);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0.05, 0.5);
  }

  public playFirefighterAxeHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp metallic axe blade bite
    const clang = this.ctx.createOscillator();
    clang.type = 'sawtooth';
    clang.frequency.setValueAtTime(520, now);
    clang.frequency.exponentialRampToValueAtTime(145, now + 0.11);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.value = 3.2;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.24, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    clang.connect(bp);
    bp.connect(cg);
    cg.connect(this.masterGain);
    clang.start(now);
    clang.stop(now + 0.15);

    // Heavy wood-cleaving thud
    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(160, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.32, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.21);

    // Crisp splinter crack
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1450, now);
      hp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.26, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now, 0.02, 0.18);
    }
  }

  public playGraveDig(pan = 0, distFactor = 1): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.04, Math.min(1, distFactor)) * 0.22;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.19);
    lp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      n.connect(lp);
      lp.connect(g);
      g.connect(panner);
      panner.connect(this.masterGain);
    } else {
      n.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
    }
    n.start(now, Math.random() * 0.3, 0.26);
  }

  public playMachineDispense(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp pneumatic clunk
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);

    // High vending confirmation beep
    const beep = this.ctx.createOscillator();
    beep.type = 'sine';
    beep.frequency.setValueAtTime(660, now + 0.07);
    beep.frequency.setValueAtTime(880, now + 0.12);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, now + 0.07);
    bg.gain.linearRampToValueAtTime(0.09, now + 0.085);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    beep.connect(bg);
    bg.connect(this.masterGain);
    beep.start(now + 0.07);
    beep.stop(now + 0.21);
  }

  public playBlastDoor(closing: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(closing ? 240 : 180, now);
    lp.frequency.exponentialRampToValueAtTime(closing ? 95 : 280, now + 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    n.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0.05, 0.88);

    // Heavy lock thud when closing
    if (closing) {
      const thud = this.ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(92, now + 0.62);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.86);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.001, now + 0.62);
      tg.gain.linearRampToValueAtTime(0.32, now + 0.635);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      thud.connect(tg);
      tg.connect(this.masterGain);
      thud.start(now + 0.62);
      thud.stop(now + 0.92);
    }
  }
}

export const audio = new NightTrainAudio();
