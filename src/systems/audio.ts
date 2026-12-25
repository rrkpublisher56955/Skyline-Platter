import { Howl, Howler } from 'howler';
import { JazzStateParams, SunsetJazzEngine } from './jazz';

export type SfxName =
  | 'plate_stack'
  | 'wind_gust'
  | 'bird_chirp'
  | 'dish_shatter'
  | 'clutch_save'
  | 'milestone'
  | 'ui_click'
  | 'thunder';

export class AudioSystem {
  private bgm: Howl | null = null;
  private rain: Howl | null = null;
  private sfx: Partial<Record<SfxName, Howl>> = {};
  private readonly jazz = new SunsetJazzEngine();
  private unlocked = false;
  private audioPreloaded = false;
  private muted = false;
  private userMuted = false;
  private systemAudioEnabled = true;
  private pausedBySystem = false;
  private rainTargetVol = 0;
  private rainCurrentVol = 0;

  // Procedural Web Audio Storm, Street Ambience & Crowd Engine
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private weatherMasterGain: GainNode | null = null;
  private rainBedGain: GainNode | null = null;
  private rainBedFilter: BiquadFilterNode | null = null;
  private windHowlGain: GainNode | null = null;
  private windHowlFilter: BiquadFilterNode | null = null;
  private windHowlPanner: StereoPannerNode | null = null;
  private windWhistleGain: GainNode | null = null;
  private windWhistleFilter: BiquadFilterNode | null = null;
  private windWhistlePanner: StereoPannerNode | null = null;
  private rainSplashTimer = 0;
  private rooftopPatterTimer = 0;
  private distantThunderTimer = 6.5;
  private windHowlCurrent = 0;
  private weatherAudioIntensity = 0;
  private lastAudioPan = 0;

  // Ambient street noise (distant traffic hum + soft city murmur)
  private streetTrafficGain: GainNode | null = null;
  private streetMurmurGain: GainNode | null = null;
  private streetCurrentVol = 0;
  private streetTargetVol = 0;

  public getLastAudioPan(): number {
    return Math.round(this.lastAudioPan * 100) / 100;
  }

  private createPanner(pan = 0): StereoPannerNode | null {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return null;
    const p = this.ctx.createStereoPanner();
    const clamped = Math.max(-1, Math.min(1, pan));
    p.pan.value = clamped;
    this.lastAudioPan = clamped;
    return p;
  }

  public init(initialMuted: boolean, systemAudioEnabled = true): void {
    this.userMuted = initialMuted;
    this.systemAudioEnabled = systemAudioEnabled;
    this.applyEffectiveMute();

    // Keep bgm_skyline loaded quietly as a subtle bed only if needed; primary soundtrack is adaptive Web Audio rooftop jazz
    this.bgm = new Howl({
      src: ['assets/audio/bgm_skyline.mp3'],
      loop: true,
      volume: 0.0,
      preload: false,
    });

    this.rain = new Howl({
      src: ['assets/audio/rain_loop.wav'],
      loop: true,
      volume: 0.0,
      preload: false,
    });

    const sfxConfig: Record<SfxName, { src: string; vol: number }> = {
      plate_stack: { src: 'assets/audio/plate_stack.wav', vol: 0.55 },
      wind_gust: { src: 'assets/audio/wind_gust.wav', vol: 0.45 },
      bird_chirp: { src: 'assets/audio/bird_chirp.wav', vol: 0.45 },
      dish_shatter: { src: 'assets/audio/dish_shatter.wav', vol: 0.76 },
      clutch_save: { src: 'assets/audio/clutch_save.wav', vol: 0.62 },
      milestone: { src: 'assets/audio/milestone.wav', vol: 0.60 },
      ui_click: { src: 'assets/audio/ui_click.wav', vol: 0.48 },
      thunder: { src: 'assets/audio/thunder.wav', vol: 0.50 },
    };

    (Object.keys(sfxConfig) as SfxName[]).forEach((name) => {
      const cfg = sfxConfig[name];
      this.sfx[name] = new Howl({
        src: [cfg.src],
        volume: cfg.vol,
        preload: false,
      });
    });
  }

  /**
   * Starts loading deferred audio assets after gameReady() or on first user gesture
   * so initial bundle/boot stays well under 5 seconds.
   */
  public preloadAll(): void {
    if (this.audioPreloaded) return;
    this.audioPreloaded = true;
    if (this.rain && this.rain.state() === 'unloaded') {
      this.rain.load();
    }
    (Object.values(this.sfx) as Array<Howl | undefined>).forEach((h) => {
      if (h && h.state() === 'unloaded') {
        h.load();
      }
    });
  }

  public unlockAndStartMusic(): void {
    this.preloadAll();
    if (this.unlocked) {
      if (!this.pausedBySystem && this.systemAudioEnabled && this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    this.unlocked = true;
    try {
      if (!this.pausedBySystem && this.systemAudioEnabled && Howler.ctx && Howler.ctx.state === 'suspended') {
        void Howler.ctx.resume();
      }
      this.initProceduralStormEngine();
      if (this.ctx) {
        this.jazz.start(this.ctx, this.noiseBuffer, this.muted);
        if (this.pausedBySystem || !this.systemAudioEnabled) {
          void this.ctx.suspend();
        }
      }
      if (this.rain && !this.rain.playing()) {
        this.rain.play();
      }
    } catch {
      // Ignore autoplay errors
    }
  }

  private initProceduralStormEngine(): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.ctx = (Howler.ctx as AudioContext | null) || (AudioCtx ? new AudioCtx() : null);
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      // Generate a 3-second pink-ish noise buffer for thunder rumbles, splashing rain, wind howling, street ambience & crowds
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      this.noiseBuffer = buffer;

      // Dedicated weather sub-bus with gentle compression so storms stay lush without clipping or drowning out sunset jazz
      const weatherComp = this.ctx.createDynamicsCompressor();
      weatherComp.threshold.value = -16;
      weatherComp.knee.value = 18;
      weatherComp.ratio.value = 4;
      weatherComp.attack.value = 0.02;
      weatherComp.release.value = 0.25;

      const weatherMaster = this.ctx.createGain();
      weatherMaster.gain.value = this.muted ? 0.0001 : 0.86;
      weatherMaster.connect(weatherComp);
      weatherComp.connect(this.ctx.destination);
      this.weatherMasterGain = weatherMaster;

      // 1) Continuous procedural rain squall bed layered cleanly with rain_loop.wav
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.65;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(weatherMaster);
      src.start();

      this.rainBedFilter = filter;
      this.rainBedGain = gain;

      // 2) Continuous dynamic wind howling bed (low-mid rushing air + high-altitude resonant whistle)
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      windSrc.playbackRate.value = 0.88;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 2.1;

      const windLfo = this.ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.23;
      const windLfoDepth = this.ctx.createGain();
      windLfoDepth.gain.value = 85;
      windLfo.connect(windLfoDepth);
      windLfoDepth.connect(windFilter.frequency);
      windLfo.start();

      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.0001;

      const windPanner = this.createPanner(0);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      if (windPanner) {
        windGain.connect(windPanner);
        windPanner.connect(weatherMaster);
      } else {
        windGain.connect(weatherMaster);
      }
      windSrc.start(0, 0.7);
      this.windHowlFilter = windFilter;
      this.windHowlGain = windGain;
      this.windHowlPanner = windPanner;

      // Secondary high-altitude wire whistle layer during gusts & storm squalls
      const whistleSrc = this.ctx.createBufferSource();
      whistleSrc.buffer = this.noiseBuffer;
      whistleSrc.loop = true;
      whistleSrc.playbackRate.value = 1.24;

      const whistleFilter = this.ctx.createBiquadFilter();
      whistleFilter.type = 'bandpass';
      whistleFilter.frequency.value = 720;
      whistleFilter.Q.value = 6.5;

      const whistleGain = this.ctx.createGain();
      whistleGain.gain.value = 0.0001;

      const whistlePanner = this.createPanner(0);
      whistleSrc.connect(whistleFilter);
      whistleFilter.connect(whistleGain);
      if (whistlePanner) {
        whistleGain.connect(whistlePanner);
        whistlePanner.connect(weatherMaster);
      } else {
        whistleGain.connect(weatherMaster);
      }
      whistleSrc.start(0, 1.9);
      this.windWhistleFilter = whistleFilter;
      this.windWhistleGain = whistleGain;
      this.windWhistlePanner = whistlePanner;

      // Ambient distant street noise layer 1: warm low-pass traffic hum far below the skyline
      const trafficSrc = this.ctx.createBufferSource();
      trafficSrc.buffer = this.noiseBuffer;
      trafficSrc.loop = true;
      trafficSrc.playbackRate.value = 0.72;

      const trafficLp = this.ctx.createBiquadFilter();
      trafficLp.type = 'lowpass';
      trafficLp.frequency.value = 210;
      trafficLp.Q.value = 0.8;

      const trafficLfo = this.ctx.createOscillator();
      trafficLfo.type = 'sine';
      trafficLfo.frequency.value = 0.16;
      const trafficLfoDepth = this.ctx.createGain();
      trafficLfoDepth.gain.value = 45;
      trafficLfo.connect(trafficLfoDepth);
      trafficLfoDepth.connect(trafficLp.frequency);
      trafficLfo.start();

      const trafficGain = this.ctx.createGain();
      trafficGain.gain.value = 0.0001;

      trafficSrc.connect(trafficLp);
      trafficLp.connect(trafficGain);
      trafficGain.connect(this.ctx.destination);
      trafficSrc.start(0, 0.3);
      this.streetTrafficGain = trafficGain;

      // Ambient distant street noise layer 2: gentle rooftop city murmur
      const murmurSrc = this.ctx.createBufferSource();
      murmurSrc.buffer = this.noiseBuffer;
      murmurSrc.loop = true;
      murmurSrc.playbackRate.value = 0.95;

      const murmurBp = this.ctx.createBiquadFilter();
      murmurBp.type = 'bandpass';
      murmurBp.frequency.value = 780;
      murmurBp.Q.value = 1.1;

      const murmurGain = this.ctx.createGain();
      murmurGain.gain.value = 0.0001;

      murmurSrc.connect(murmurBp);
      murmurBp.connect(murmurGain);
      murmurGain.connect(this.ctx.destination);
      murmurSrc.start(0, 1.4);
      this.streetMurmurGain = murmurGain;
    } catch {
      this.ctx = null;
    }
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.applyEffectiveMute();
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = enabled;
    this.applyEffectiveMute();
  }

  public suspendForPause(): void {
    this.pausedBySystem = true;
    this.applyEffectiveMute();
    try {
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
      if (Howler.ctx && Howler.ctx !== this.ctx && Howler.ctx.state === 'running') {
        void Howler.ctx.suspend();
      }
    } catch {
      // Ignore WebAudio suspend errors
    }
  }

  public resumeFromPause(): void {
    this.pausedBySystem = false;
    this.applyEffectiveMute();
    if (!this.muted) {
      try {
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        if (Howler.ctx && Howler.ctx !== this.ctx && Howler.ctx.state === 'suspended') {
          void Howler.ctx.resume();
        }
      } catch {
        // Ignore WebAudio resume errors
      }
    }
  }

  private applyEffectiveMute(): void {
    const muted = this.userMuted || !this.systemAudioEnabled || this.pausedBySystem;
    this.muted = muted;
    Howler.mute(muted);
    this.jazz.setMuted(muted);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.weatherMasterGain) {
        this.weatherMasterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.86, now, 0.08);
      }
      if (this.rainBedGain) {
        this.rainBedGain.gain.setTargetAtTime(muted ? 0.0001 : this.rainCurrentVol * 0.45, now, 0.08);
      }
      if (this.windHowlGain) {
        this.windHowlGain.gain.setTargetAtTime(muted ? 0.0001 : this.windHowlCurrent * 0.16, now, 0.1);
      }
      if (this.windWhistleGain) {
        this.windWhistleGain.gain.setTargetAtTime(muted ? 0.0001 : this.windHowlCurrent * 0.055, now, 0.1);
      }
      if (this.streetTrafficGain) {
        this.streetTrafficGain.gain.setTargetAtTime(muted ? 0.0001 : this.streetCurrentVol * 0.13, now, 0.12);
      }
      if (this.streetMurmurGain) {
        this.streetMurmurGain.gain.setTargetAtTime(muted ? 0.0001 : this.streetCurrentVol * 0.045, now, 0.12);
      }
    }
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public isSystemAudioEnabled(): boolean {
    return this.systemAudioEnabled;
  }

  public updateJazz(dt: number, params: JazzStateParams): void {
    if (!this.unlocked) return;
    this.jazz.update(dt, params);
  }

  public getJazzLayer(): number {
    return this.jazz.getLayer();
  }

  public getJazzTension(): number {
    return this.jazz.getTension();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public play(name: SfxName, rate = 1.0, pan = 0): void {
    if (!this.unlocked || this.muted) return;
    const sound = this.sfx[name];
    if (!sound) return;
    const id = sound.play();
    if (rate !== 1.0) {
      sound.rate(rate, id);
    }
    if (pan !== 0) {
      const clampedPan = Math.max(-1, Math.min(1, pan));
      this.lastAudioPan = clampedPan;
      if (typeof sound.stereo === 'function') {
        sound.stereo(clampedPan, id);
      }
    }
  }

  /**
   * Spatialized perched/flushed bird chirp panned by 3D X offset and attenuated by Z distance.
   */
  public playBirdChirpSpatial(xOffset = 0, distZ = 6, rate = 1.0): void {
    const pan = Math.max(-0.92, Math.min(0.92, xOffset / 7.5));
    const distAtten = Math.max(0.45, Math.min(1.0, 1.0 - Math.max(0, distZ - 4) / 34));
    if (!this.unlocked || this.muted) return;
    const sound = this.sfx.bird_chirp;
    if (!sound) return;
    const id = sound.play();
    sound.rate(rate, id);
    sound.volume(0.45 * distAtten, id);
    this.lastAudioPan = pan;
    if (typeof sound.stereo === 'function') {
      sound.stereo(pan, id);
    }
  }

  /**
   * Procedural 3D spatialized thunder crash: sharp electric lightning crackle followed by
   * a deep distant-to-close rolling multi-peak sub-bass rumble panned to the strike side.
   */
  public playDynamicThunder(intensity = 1.0, boltSide = 0, distanceRatio = 0.35): void {
    if (!this.unlocked || this.muted) return;
    const dist = Math.max(0, Math.min(1, distanceRatio));
    const side = boltSide === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(boltSide);
    const startPan = Math.max(-0.92, Math.min(0.92, side * (0.42 + dist * 0.44)));
    this.lastAudioPan = startPan;

    // Speed-of-sound delay: close strikes crack almost immediately; distant strikes roll in slightly later
    const onsetDelay = dist * 0.24;
    const distVol = 1.08 - dist * 0.36;

    // Softly layer the base wav thunder panned to the strike side
    if (onsetDelay > 0.04) {
      window.setTimeout(() => {
        this.play('thunder', 0.84 + (1 - dist) * 0.22 + Math.random() * 0.08, startPan);
      }, Math.round(onsetDelay * 1000));
    } else {
      this.play('thunder', 0.92 + Math.random() * 0.18, startPan);
    }

    if (!this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime + onsetDelay;
      const vol = Math.max(0.35, Math.min(1.25, intensity * distVol));

      const panner = this.createPanner(startPan);
      const outNode: AudioNode = panner ?? this.ctx.destination;
      if (panner) {
        panner.connect(this.ctx.destination);
        // Rolling canyon echo drifts slightly toward center-opposite over the 3.4s decay
        panner.pan.setValueAtTime(startPan, now);
        panner.pan.linearRampToValueAtTime(startPan * 0.25, now + 1.8);
        panner.pan.linearRampToValueAtTime(-startPan * 0.18, now + 3.3);
      }

      // 1) Sharp electric crackle bursts (brighter & closer when dist is small)
      const crackleCount = dist < 0.45 ? 3 : 2;
      const crackleFreqBase = 3200 - dist * 1300;
      for (let i = 0; i < crackleCount; i++) {
        const t0 = now + i * (0.042 + Math.random() * 0.055);
        const crackSrc = this.ctx.createBufferSource();
        crackSrc.buffer = this.noiseBuffer;
        crackSrc.playbackRate.value = 1.55 + (1 - dist) * 0.55 + Math.random() * 0.5;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(crackleFreqBase + Math.random() * 1400, t0);
        hp.frequency.exponentialRampToValueAtTime(360, t0 + 0.17);
        hp.Q.value = 1.4;

        const crackGain = this.ctx.createGain();
        const crackPeak = (0.46 - dist * 0.18) * vol;
        crackGain.gain.setValueAtTime(0.001, t0);
        crackGain.gain.linearRampToValueAtTime(crackPeak, t0 + 0.007);
        crackGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19 + Math.random() * 0.09);

        crackSrc.connect(hp);
        hp.connect(crackGain);
        crackGain.connect(outNode);
        crackSrc.start(t0, Math.random() * 1.5, 0.34);
      }

      // 2) Deep rolling thunder rumble (lowpass air absorption scales with distance)
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.noiseBuffer;
      rumbleSrc.loop = true;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260 - dist * 90, now + 0.04);
      lp.frequency.exponentialRampToValueAtTime(48, now + 3.1);
      lp.Q.value = 1.25;

      const rumbleGain = this.ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.001, now);
      rumbleGain.gain.linearRampToValueAtTime(0.64 * vol, now + 0.08 + dist * 0.12);
      rumbleGain.gain.exponentialRampToValueAtTime(0.24 * vol, now + 0.72);
      rumbleGain.gain.linearRampToValueAtTime(0.40 * vol, now + 1.18); // secondary rolling canyon echo
      rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 3.35);

      rumbleSrc.connect(lp);
      lp.connect(rumbleGain);
      rumbleGain.connect(outNode);
      rumbleSrc.start(now, Math.random() * 1.2, 3.5);

      // 3) Sub-bass shockwave thump
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(68 - dist * 12, now + 0.03);
      subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.95);
      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.32 * vol, now + 0.055);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      subOsc.connect(subGain);
      subGain.connect(outNode);
      subOsc.start(now);
      subOsc.stop(now + 1.05);
    } catch {
      // Safe fallback
    }
  }

  /**
   * Procedural high-frequency droplet splash ping during rainy / stormy squalls.
   */
  private playRainSplashDrop(intensity: number): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const baseFreq = 1900 + Math.random() * 3400;
      bp.frequency.setValueAtTime(baseFreq, now);
      bp.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.035);
      bp.Q.value = 3.8;

      const g = this.ctx.createGain();
      const peak = (0.045 + Math.random() * 0.055) * intensity;
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.042);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start(now, Math.random() * 2.2, 0.06);
    } catch {
      // Ignore audio scheduling hiccups
    }
  }

  public playLanternHit(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // Resonant metallic lantern gong + clatter
      const freqs = [310, 482, 745];
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.86, now + 0.36);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
      }
    } catch {
      // Ignore
    }
  }

  public playLanternDodge(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore
    }
  }

  public playNarrowRailCue(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.18);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Ignore
    }
  }

  public playLevelUp(): void {
    if (!this.unlocked || this.muted) return;
    this.play('milestone', 1.08);
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.065;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } catch {
      // Ignore
    }
  }

  public playFireworkPop(celebratory = false): void {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(celebratory ? 780 : 520, now);
      lp.frequency.exponentialRampToValueAtTime(110, now + 0.34);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(celebratory ? 0.135 : 0.085, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + (celebratory ? 0.42 : 0.32));
      src.connect(lp);
      lp.connect(g);
      g.connect(this.ctx.destination);
      src.start(now, Math.random() * 1.5, 0.45);

      if (celebratory) {
        // Shimmering high-frequency firework crackle sparks
        for (let i = 0; i < 4; i++) {
          const t0 = now + 0.05 + i * 0.055 + Math.random() * 0.04;
          const cSrc = this.ctx.createBufferSource();
          cSrc.buffer = this.noiseBuffer;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2800 + Math.random() * 2400, t0);
          bp.Q.value = 3.5;
          const cg = this.ctx.createGain();
          cg.gain.setValueAtTime(0.0005, t0);
          cg.gain.linearRampToValueAtTime(0.045, t0 + 0.004);
          cg.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.06);
          cSrc.connect(bp);
          bp.connect(cg);
          cg.connect(this.ctx.destination);
          cSrc.start(t0, Math.random() * 2.0, 0.08);
        }
      }
    } catch {
      // Ignore
    }
  }

  public playJump(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      // Soft upward air whoosh
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(600, now);
        bp.frequency.exponentialRampToValueAtTime(1800, now + 0.14);
        bp.Q.value = 1.6;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.08, now + 0.03);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.2, 0.2);
      }
    } catch {
      // Ignore
    }
  }

  public playFlip(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // Sparkling acrobatic arpeggio glissando
      const notes = [523.25, 659.25, 880, 1174.66];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.12);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });

      // Spin air whoosh
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(900, now);
        bp.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
        bp.frequency.exponentialRampToValueAtTime(700, now + 0.34);
        bp.Q.value = 2.0;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.12, now + 0.08);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.2, 0.38);
      }
    } catch {
      // Ignore
    }
  }

  public playSpin(onUnicycle = false): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // Crisp 360° rotational air-whip sweeping stereo left->right
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1100, now);
        bp.frequency.exponentialRampToValueAtTime(2900, now + 0.14);
        bp.frequency.exponentialRampToValueAtTime(820, now + 0.34);
        bp.Q.value = 2.4;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(onUnicycle ? 0.14 : 0.11, now + 0.07);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

        const panner = this.createPanner(-0.7);
        src.connect(bp);
        bp.connect(ng);
        if (panner) {
          panner.pan.setValueAtTime(-0.7, now);
          panner.pan.linearRampToValueAtTime(0.7, now + 0.32);
          ng.connect(panner);
          panner.connect(this.ctx.destination);
        } else {
          ng.connect(this.ctx.destination);
        }
        src.start(now, Math.random() * 1.2, 0.38);
      }

      // Bright ascending crystalline spin chord
      const notes = onUnicycle ? [659.25, 880, 1174.66, 1567.98] : [587.33, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.038;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.09, t + 0.14);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.095, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Celebratory ascending harmonic chime chord + crystalline shimmer when soaring through a Trick Challenge Ring Gate.
   */
  public playTrickGateClear(matchedChallenge = true, onUnicycle = false): void {
    if (!this.unlocked || this.muted) return;
    if (matchedChallenge) {
      this.play('milestone', onUnicycle ? 1.24 : 1.15);
    }
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // Sparkling major-9th harmonic chime arpeggio (higher octave sheen for matched trick or unicycle!)
      const notes = matchedChallenge
        ? onUnicycle
          ? [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0]
          : [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [440.0, 554.37, 659.25, 880.0];

      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.042;
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t + 0.34);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(matchedChallenge ? 0.13 : 0.1, t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

        const pan = (idx / Math.max(1, notes.length - 1) - 0.5) * 0.7;
        const panner = this.createPanner(pan);
        osc.connect(g);
        if (panner) {
          g.connect(panner);
          panner.connect(this.ctx.destination);
        } else {
          g.connect(this.ctx.destination);
        }
        osc.start(t);
        osc.stop(t + 0.5);
      });

      // Ethereal energy portal whoosh shimmer
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1200, now);
        bp.frequency.exponentialRampToValueAtTime(3800, now + 0.24);
        bp.Q.value = 3.2;

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.11, now + 0.04);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.2, 0.38);
      }
    } catch {
      // Ignore
    }
  }

  public playLanding(didFlip: boolean): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // Tightrope cable thump
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);

      if (didFlip) {
        // Celebratory bright major triad chime on flip landing
        const chord = [659.25, 830.61, 987.77, 1318.51];
        chord.forEach((f, idx) => {
          if (!this.ctx) return;
          const t = now + idx * 0.03;
          const cOsc = this.ctx.createOscillator();
          cOsc.type = 'triangle';
          cOsc.frequency.setValueAtTime(f, t);
          const cg = this.ctx.createGain();
          cg.gain.setValueAtTime(0.001, t);
          cg.gain.linearRampToValueAtTime(0.095, t + 0.012);
          cg.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
          cOsc.connect(cg);
          cg.connect(this.ctx.destination);
          cOsc.start(t);
          cOsc.stop(t + 0.35);
        });
      }
    } catch {
      // Ignore
    }
  }

  public playWindTelegraph(strength = 1.0, direction = 1, isHeavyGale = false): void {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const dir = direction < 0 ? -1 : 1;
      // Wind pushing RIGHT (+1) originates from the LEFT (-0.88) and sweeps inward!
      const startPan = -dir * 0.88;
      const endPan = -dir * 0.18;
      const vol = Math.min(isHeavyGale ? 0.30 : 0.22, (isHeavyGale ? 0.14 : 0.09) + strength * 0.055);
      const dur = isHeavyGale ? 0.86 : 0.56;

      const panner = this.createPanner(startPan);
      const outNode: AudioNode = panner ?? this.ctx.destination;
      if (panner) {
        panner.pan.setValueAtTime(startPan, now);
        panner.pan.linearRampToValueAtTime(endPan, now + dur);
        panner.connect(this.ctx.destination);
      }

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isHeavyGale ? 320 : 420, now);
      bp.frequency.exponentialRampToValueAtTime(isHeavyGale ? 2100 : 1550, now + dur * 0.85);
      bp.Q.value = isHeavyGale ? 2.6 : 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + dur * 0.68);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(now, Math.random() * 1.2, dur + 0.06);

      // Extra ominous rising squall sub-swell for sudden Heavy Storm Gust ("SUPER GALE!")
      if (isHeavyGale) {
        const sub = this.ctx.createOscillator();
        sub.type = 'sawtooth';
        sub.frequency.setValueAtTime(68, now);
        sub.frequency.exponentialRampToValueAtTime(145, now + dur * 0.85);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 260;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.001, now);
        sg.gain.linearRampToValueAtTime(0.11, now + dur * 0.65);
        sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
        sub.connect(lp);
        lp.connect(sg);
        sg.connect(outNode);
        sub.start(now);
        sub.stop(now + dur + 0.05);
      }
    } catch {
      // Ignore
    }
  }

  public playWindImpact(strength = 1.0, direction = 1, isHeavyGale = false): void {
    if (!this.unlocked || this.muted) return;
    const dir = direction < 0 ? -1 : 1;
    // Start wind_gust sample on the windward side
    this.play('wind_gust', 0.94 + Math.min(0.38, strength * 0.12), -dir * 0.65);
    if (!this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const sweepDur = isHeavyGale ? 0.68 : 0.44;
      const vol = Math.min(isHeavyGale ? 0.44 : 0.34, (isHeavyGale ? 0.22 : 0.14) + strength * 0.085);

      // Sweeping stereo panner: rushes across the tightrope from windward -> leeward!
      const startPan = -dir * 0.85;
      const endPan = dir * 0.82;
      const panner = this.createPanner(startPan);
      const outNode: AudioNode = panner ?? this.ctx.destination;
      if (panner) {
        panner.pan.setValueAtTime(startPan, now);
        panner.pan.linearRampToValueAtTime(endPan, now + sweepDur);
        panner.connect(this.ctx.destination);
      }

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isHeavyGale ? 1580 : 1250, now);
      bp.frequency.exponentialRampToValueAtTime(isHeavyGale ? 240 : 320, now + sweepDur * 0.85);
      bp.Q.value = isHeavyGale ? 0.95 : 1.1;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + sweepDur);

      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(now, Math.random() * 1.2, sweepDur + 0.06);

      if (isHeavyGale) {
        // Deep low-frequency gale pressure thump
        const thump = this.ctx.createOscillator();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(98, now);
        thump.frequency.exponentialRampToValueAtTime(34, now + 0.42);
        const tg = this.ctx.createGain();
        tg.gain.setValueAtTime(0.001, now);
        tg.gain.linearRampToValueAtTime(0.24, now + 0.025);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        thump.connect(tg);
        tg.connect(outNode);
        thump.start(now);
        thump.stop(now + 0.48);
      }
    } catch {
      // Ignore
    }
  }

  public playDishRattle(intensity = 0.5): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const vol = 0.035 + Math.min(0.065, intensity * 0.06);
      const freqs = [2450 + Math.random() * 350, 3680 + Math.random() * 480];
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.065);
      }
    } catch {
      // Ignore
    }
  }

  public playSlowMoCue(kind: 'clutch' | 'combo' = 'clutch'): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      // 1) Deep cinematic sub-bass time-dilation drop
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(kind === 'clutch' ? 118 : 138, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.52);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.28, now + 0.04);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      sub.connect(subGain);
      subGain.connect(this.ctx.destination);
      sub.start(now);
      sub.stop(now + 0.75);

      // 2) Resonant downward whoosh filter sweep
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1900, now);
        lp.frequency.exponentialRampToValueAtTime(190, now + 0.56);
        lp.Q.value = 3.2;

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.18, now + 0.05);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
        src.connect(lp);
        lp.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.4, 0.72);
      }

      // 3) Subtle harmonic shimmer for combo slow-mo
      if (kind === 'combo') {
        const chime = this.ctx.createOscillator();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(587.33, now + 0.03);
        chime.frequency.exponentialRampToValueAtTime(440, now + 0.45);
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.001, now + 0.03);
        cg.gain.linearRampToValueAtTime(0.08, now + 0.07);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        chime.connect(cg);
        cg.connect(this.ctx.destination);
        chime.start(now + 0.03);
        chime.stop(now + 0.55);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public getWeatherAudioIntensity(): number {
    return Math.round(this.weatherAudioIntensity * 100) / 100;
  }

  /**
   * Procedural rooftop rain pitter-patter: crisp ceramic/tin-roof micro-taps that
   * intensify in density and shimmer during rain showers and stormy weather.
   */
  private playRooftopRainPatter(intensity: number, stormMode: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.weatherMasterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const tapCount = stormMode ? 2 + Math.floor(Math.random() * 2) : 1 + (Math.random() < intensity ? 1 : 0);
      for (let i = 0; i < tapCount; i++) {
        const t0 = now + i * (0.018 + Math.random() * 0.032);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        const freq = 2200 + Math.random() * 2800;
        bp.frequency.setValueAtTime(freq, t0);
        bp.frequency.exponentialRampToValueAtTime(freq * 0.52, t0 + 0.022);
        bp.Q.value = 5.2;

        const g = this.ctx.createGain();
        const peak = (0.028 + Math.random() * 0.034) * intensity * (stormMode ? 1.18 : 0.9);
        g.gain.setValueAtTime(0.0004, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 0.0025);
        g.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.026 + Math.random() * 0.014);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.weatherMasterGain);
        src.start(t0, Math.random() * 2.2, 0.045);
      }
    } catch {
      // Ignore audio scheduling hiccups
    }
  }

  /**
   * Atmospheric distant rolling thunder rumble (low-passed rolling sub-bass & sky echo
   * without sharp crackle) that swells naturally during stormy weather.
   */
  public playDistantThunderRumble(intensity = 0.7, panX?: number): void {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuffer || !this.weatherMasterGain) return;
    try {
      const now = this.ctx.currentTime;
      const vol = Math.max(0.25, Math.min(1.0, intensity));
      const dur = 2.8 + Math.random() * 1.4;
      const pan = panX !== undefined ? Math.max(-0.9, Math.min(0.9, panX)) : (Math.random() * 2 - 1) * 0.78;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 0.62 + Math.random() * 0.16;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(145 + Math.random() * 55, now);
      lp.frequency.exponentialRampToValueAtTime(48, now + dur);
      lp.Q.value = 1.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.24 * vol, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.11 * vol, now + 1.25);
      g.gain.linearRampToValueAtTime(0.19 * vol, now + 1.85);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur);

      const panner = this.createPanner(pan);
      src.connect(lp);
      lp.connect(g);
      if (panner) {
        panner.pan.setValueAtTime(pan, now);
        panner.pan.linearRampToValueAtTime(pan * 0.35, now + dur);
        g.connect(panner);
        panner.connect(this.weatherMasterGain);
      } else {
        g.connect(this.weatherMasterGain);
      }
      src.start(now, Math.random() * 1.4, dur + 0.12);
    } catch {
      // Ignore
    }
  }

  /**
   * Dynamic weather soundscape updater: smoothly crossfades rooftop rain pitter-patter,
   * 3D stereo-panned wind howling/wire whistle, and distant rolling thunder based on weather & gusts
   * while keeping headroom balanced with the adaptive sunset jazz.
   */
  public updateWeatherSoundscape(
    dt: number,
    params: {
      rainIntensity: number;
      windForce: number;
      windTelegraph: number;
      stormMode: boolean;
      nightBlend: number;
      playing: boolean;
    }
  ): void {
    const clampedRain = Math.max(0, Math.min(1, params.rainIntensity));
    const absWind = Math.abs(params.windForce);
    const absTele = Math.abs(params.windTelegraph);
    const windEnergy = Math.min(1, absWind / 2.2 + absTele * 0.55);
    const playScale = params.playing ? 1.0 : 0.28;

    this.weatherAudioIntensity = Math.min(
      1,
      clampedRain * 0.62 + windEnergy * 0.38 + (params.stormMode ? 0.15 : 0)
    );

    this.rainTargetVol = clampedRain * 0.34 * playScale;
    const windTarget =
      (params.playing ? 0.09 : 0.03) +
      windEnergy * (params.stormMode ? 0.72 : 0.48) * playScale +
      (params.stormMode ? 0.22 * playScale : 0);

    if (!this.unlocked) return;

    this.rainCurrentVol += (this.rainTargetVol - this.rainCurrentVol) * Math.min(1, dt * 2.6);
    this.windHowlCurrent += (Math.min(1, windTarget) - this.windHowlCurrent) * Math.min(1, dt * 3.4);

    if (this.rain) {
      this.rain.volume(this.rainCurrentVol);
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.rainBedGain && this.rainBedFilter) {
        const bedGain = this.muted ? 0.0001 : Math.max(0.0001, this.rainCurrentVol * 0.50);
        this.rainBedGain.gain.setTargetAtTime(bedGain, now, 0.1);
        this.rainBedFilter.frequency.setTargetAtTime(920 + clampedRain * 1650 + windEnergy * 350, now, 0.14);
      }

      // Dynamically pan wind howling & wire whistle to match gust direction!
      // When telegraphing a rightward gust (+), sound approaches from the LEFT (-);
      // when gust is actively blowing right (+), sound sweeps across toward the RIGHT (+).
      const targetWindPan =
        absTele > 0.08
          ? -Math.sign(params.windTelegraph) * Math.min(0.82, 0.35 + absTele * 0.5)
          : absWind > 0.15
            ? Math.max(-0.78, Math.min(0.78, params.windForce * 0.38))
            : 0;

      if (this.windHowlGain && this.windHowlFilter) {
        const howlVol = this.muted ? 0.0001 : Math.max(0.0001, this.windHowlCurrent * 0.15);
        this.windHowlGain.gain.setTargetAtTime(howlVol, now, 0.12);
        const howlFreq = 240 + this.windHowlCurrent * 420 + (params.stormMode ? 90 : 0);
        this.windHowlFilter.frequency.setTargetAtTime(howlFreq, now, 0.14);
        if (this.windHowlPanner) {
          this.windHowlPanner.pan.setTargetAtTime(targetWindPan, now, 0.18);
        }
      }

      if (this.windWhistleGain && this.windWhistleFilter) {
        const whistleAmt = Math.max(0, windEnergy - 0.18);
        const whistleVol = this.muted ? 0.0001 : Math.max(0.0001, whistleAmt * 0.055 * playScale);
        this.windWhistleGain.gain.setTargetAtTime(whistleVol, now, 0.1);
        this.windWhistleFilter.frequency.setTargetAtTime(620 + windEnergy * 540 + absTele * 240, now, 0.1);
        if (this.windWhistlePanner) {
          this.windWhistlePanner.pan.setTargetAtTime(targetWindPan * 0.9, now, 0.14);
        }
      }
    }

    // Continuous procedural splashing & rooftop rain pitter-patter when rain is active
    if (!this.muted && params.playing && clampedRain > 0.08) {
      this.rainSplashTimer -= dt * (3.2 + clampedRain * 10.5);
      if (this.rainSplashTimer <= 0) {
        this.rainSplashTimer = 0.55 + Math.random() * 0.65;
        this.playRainSplashDrop(clampedRain);
      }

      this.rooftopPatterTimer -= dt * (5.5 + clampedRain * 18.0 + (params.stormMode ? 6.0 : 0));
      if (this.rooftopPatterTimer <= 0) {
        this.rooftopPatterTimer = 0.45 + Math.random() * 0.65;
        this.playRooftopRainPatter(clampedRain, params.stormMode);
      }
    }

    // Autonomous distant rolling thunder rumbles during rain & storms
    if (!this.muted && params.playing && (params.stormMode || clampedRain > 0.35)) {
      const thunderRate = params.stormMode ? 1.35 + windEnergy * 0.55 : 0.65 + clampedRain * 0.4;
      this.distantThunderTimer -= dt * thunderRate;
      if (this.distantThunderTimer <= 0) {
        this.distantThunderTimer = params.stormMode
          ? 5.2 + Math.random() * 5.5
          : 9.0 + Math.random() * 7.5;
        this.playDistantThunderRumble(0.45 + clampedRain * 0.35 + (params.stormMode ? 0.2 : 0));
      }
    }
  }

  public setRainLevel(intensity: number, dt: number): void {
    this.updateWeatherSoundscape(dt, {
      rainIntensity: intensity,
      windForce: 0,
      windTelegraph: 0,
      stormMode: false,
      nightBlend: 0,
      playing: intensity > 0.01,
    });
  }

  /**
   * Bright rising vibraphone/marimba sparkle tick while holding a One-Footed Balance trick.
   */
  public playOneFootTick(comboCount = 1): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const scale = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const freq = scale[Math.min(scale.length - 1, Math.max(0, comboCount - 1))];
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 0.14);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Ignore
    }
  }

  /**
   * Celebratory jazzy brass/chime chord when banking a chained Trick Combo cleanly.
   */
  public playComboBank(comboCount = 2): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const base = comboCount >= 4 ? [523.25, 659.25, 783.99, 987.77, 1318.51] : [523.25, 659.25, 783.99, 1046.5];
      base.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.04;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.095, t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Grand celebratory brass/shimmer fanfare when launching a Skyline Fireworks & Laser Show.
   */
  public playCelebrationFanfare(): void {
    if (!this.unlocked || this.muted) return;
    this.play('milestone', 1.14);
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.055;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Smoothly fades the distant city street noise (traffic hum + rooftop murmur) during runs.
   */
  public setStreetAmbienceLevel(level: number, dt: number): void {
    this.streetTargetVol = Math.max(0, Math.min(1, level));
    if (!this.unlocked || !this.ctx) return;
    this.streetCurrentVol += (this.streetTargetVol - this.streetCurrentVol) * Math.min(1, dt * 2.2);
    const now = this.ctx.currentTime;
    if (this.streetTrafficGain) {
      const target = this.muted ? 0.0001 : Math.max(0.0001, this.streetCurrentVol * 0.13);
      this.streetTrafficGain.gain.setTargetAtTime(target, now, 0.12);
    }
    if (this.streetMurmurGain) {
      const target = this.muted ? 0.0001 : Math.max(0.0001, this.streetCurrentVol * 0.045);
      this.streetMurmurGain.gain.setTargetAtTime(target, now, 0.12);
    }
  }

  /**
   * Responsive procedural crowd cheer & applause swell triggered when landing trick jumps / flips
   * or cleanly clearing a narrow rail section.
   */
  public playCrowdCheer(intensity = 1.0): void {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const clamped = Math.max(0.45, Math.min(1.6, intensity));
      const swellDur = 1.15 + clamped * 0.55;

      // 1) Multi-formant cheering crowd roar that swells upward in pitch & energy
      const formants = [
        { fStart: 540, fPeak: 860, q: 2.2, vol: 0.11 },
        { fStart: 1120, fPeak: 1620, q: 2.6, vol: 0.095 },
        { fStart: 2050, fPeak: 2550, q: 3.1, vol: 0.055 },
      ];
      for (const fm of formants) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(fm.fStart, now);
        bp.frequency.exponentialRampToValueAtTime(fm.fPeak, now + 0.28);
        bp.frequency.exponentialRampToValueAtTime(fm.fStart * 0.92, now + swellDur);
        bp.Q.value = fm.q;

        const g = this.ctx.createGain();
        const peak = fm.vol * clamped;
        g.gain.setValueAtTime(0.0005, now);
        g.gain.linearRampToValueAtTime(peak, now + 0.22);
        g.gain.setTargetAtTime(peak * 0.72, now + 0.35, 0.25);
        g.gain.exponentialRampToValueAtTime(0.0005, now + swellDur);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.4, swellDur + 0.08);
      }

      // 2) Staggered rooftop applause clap flurry
      const clapCount = Math.round(12 + clamped * 10);
      for (let i = 0; i < clapCount; i++) {
        const offset = 0.06 + (i / clapCount) * (swellDur * 0.72) + Math.random() * 0.09;
        const t0 = now + offset;
        const envPos = Math.sin((offset / swellDur) * Math.PI);

        const clapSrc = this.ctx.createBufferSource();
        clapSrc.buffer = this.noiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1650 + Math.random() * 1950, t0);
        bp.Q.value = 1.9;

        const g = this.ctx.createGain();
        const peak = (0.045 + Math.random() * 0.04) * clamped * Math.max(0.25, envPos);
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.032 + Math.random() * 0.022);

        clapSrc.connect(bp);
        bp.connect(g);
        g.connect(this.ctx.destination);
        clapSrc.start(t0, Math.random() * 2.2, 0.07);
      }

      // 3) Excited distant crowd whoop / whistle on big stunts
      if (clamped >= 1.1) {
        const tWhoop = now + 0.14 + Math.random() * 0.12;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1280, tWhoop);
        osc.frequency.exponentialRampToValueAtTime(1920, tWhoop + 0.16);
        osc.frequency.exponentialRampToValueAtTime(1520, tWhoop + 0.36);

        const wg = this.ctx.createGain();
        wg.gain.setValueAtTime(0.0005, tWhoop);
        wg.gain.linearRampToValueAtTime(0.032 * clamped, tWhoop + 0.06);
        wg.gain.exponentialRampToValueAtTime(0.0005, tWhoop + 0.38);

        osc.connect(wg);
        wg.connect(this.ctx.destination);
        osc.start(tWhoop);
        osc.stop(tWhoop + 0.42);
      }
    } catch {
      // Ignore audio scheduling errors
    }
  }

  /**
   * Warm rooftop bistro chord when reaching a checkpoint platform and resting the stack.
   */
  public playCheckpointRest(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.055;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Sparkling reward fanfare when unlocking a new Chef Hat or Tray Design.
   */
  public playUnlockFanfare(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.06;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.46);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Shimmering golden harp/chime fanfare when collecting a rare Golden Plate.
   */
  public playGoldenPlate(): void {
    if (!this.unlocked || this.muted) return;
    this.play('plate_stack', 1.32);
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [880.0, 1108.73, 1318.51, 1760.0, 2217.46];
      notes.forEach((f, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const shimmer = this.ctx.createOscillator();
        shimmer.type = 'triangle';
        shimmer.frequency.setValueAtTime(f * 2.0, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);

        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.0005, t);
        sg.gain.linearRampToValueAtTime(0.04, t + 0.01);
        sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.28);

        osc.connect(g);
        g.connect(this.ctx.destination);
        shimmer.connect(sg);
        sg.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
        shimmer.start(t);
        shimmer.stop(t + 0.3);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Crisp mechanical camera shutter click for Photo Mode snapshots.
   */
  public playCameraShutter(): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const clicks = [0, 0.055];
      for (let i = 0; i < clicks.length; i++) {
        const t0 = now + clicks[i];
        if (this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(i === 0 ? 3200 : 2100, t0);
          hp.Q.value = 1.8;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(i === 0 ? 0.26 : 0.16, t0 + 0.004);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.038);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.ctx.destination);
          src.start(t0, Math.random() * 1.2, 0.05);
        }
      }
    } catch {
      // Ignore
    }
  }

  /**
   * Plays a resonant melodic chime or bell note in harmony with the live Sunset Jazz chord bar.
   */
  public playMusicalChime(noteIndex: number, kind: 'chime' | 'bell' = 'chime', steady = false): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const scale = this.jazz.getCurrentChimeScale();
      const idx = ((noteIndex % scale.length) + scale.length) % scale.length;
      const midi = scale[idx] + (kind === 'chime' ? 12 : 0);
      const freq = 440 * Math.pow(2, (midi - 69) / 12);

      // Fundamental singing tone
      const fund = this.ctx.createOscillator();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, now);

      // Metallic harmonic partial (tubular chime = clean 2x, bronze bell = shimmering 2.756x)
      const partial = this.ctx.createOscillator();
      partial.type = 'triangle';
      partial.frequency.setValueAtTime(freq * (kind === 'bell' ? 2.756 : 2.0), now);

      // Soft airy high sparkle overtone
      const shimmer = this.ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * (kind === 'bell' ? 4.07 : 3.0), now);

      const dur = kind === 'bell' ? 1.05 : 1.25;
      const peak = kind === 'bell' ? 0.095 : 0.085;

      const fundGain = this.ctx.createGain();
      fundGain.gain.setValueAtTime(0.0005, now);
      fundGain.gain.linearRampToValueAtTime(peak, now + 0.007);
      fundGain.gain.exponentialRampToValueAtTime(peak * 0.32, now + dur * 0.35);
      fundGain.gain.exponentialRampToValueAtTime(0.0004, now + dur);

      const partialGain = this.ctx.createGain();
      partialGain.gain.setValueAtTime(0.0004, now);
      partialGain.gain.linearRampToValueAtTime(peak * (kind === 'bell' ? 0.36 : 0.24), now + 0.005);
      partialGain.gain.exponentialRampToValueAtTime(0.0004, now + dur * 0.45);

      const shimmerGain = this.ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.0003, now);
      shimmerGain.gain.linearRampToValueAtTime(peak * 0.14, now + 0.004);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0003, now + 0.22);

      fund.connect(fundGain);
      partial.connect(partialGain);
      shimmer.connect(shimmerGain);
      fundGain.connect(this.ctx.destination);
      partialGain.connect(this.ctx.destination);
      shimmerGain.connect(this.ctx.destination);

      fund.start(now);
      partial.start(now);
      shimmer.start(now);
      fund.stop(now + dur + 0.05);
      partial.stop(now + dur * 0.5);
      shimmer.stop(now + 0.26);

      // Extra warm upper chordal grace note when chef is steadily balanced over the chime!
      if (steady) {
        const harmonyMidi = scale[(idx + 2) % scale.length] + 12;
        const hFreq = 440 * Math.pow(2, (harmonyMidi - 69) / 12);
        const t1 = now + 0.048;
        const hOsc = this.ctx.createOscillator();
        hOsc.type = 'sine';
        hOsc.frequency.setValueAtTime(hFreq, t1);
        const hGain = this.ctx.createGain();
        hGain.gain.setValueAtTime(0.0004, t1);
        hGain.gain.linearRampToValueAtTime(peak * 0.46, t1 + 0.01);
        hGain.gain.exponentialRampToValueAtTime(0.0004, t1 + 0.78);
        hOsc.connect(hGain);
        hGain.connect(this.ctx.destination);
        hOsc.start(t1);
        hOsc.stop(t1 + 0.82);
      }
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * 3D spatialized double-chirp + rapid wing-flap flutter alerting the player from the bird's side.
   */
  public playSwoopBirdWarning(startSide = 1, distZ = 10): void {
    if (!this.unlocked || this.muted) return;
    const side = startSide < 0 ? -1 : 1;
    const pan = side * 0.84;
    const distAtten = Math.max(0.55, Math.min(1.0, 1.0 - Math.max(0, distZ - 4) / 24));
    this.play('bird_chirp', 1.38, pan);
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const panner = this.createPanner(pan);
      const outNode: AudioNode = panner ?? this.ctx.destination;
      if (panner) {
        panner.pan.setValueAtTime(pan, now);
        panner.pan.linearRampToValueAtTime(pan * 0.65, now + 0.34);
        panner.connect(this.ctx.destination);
      }

      // Two crisp descending hawk-like warning chirps
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.11;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2150 - i * 180, t);
        osc.frequency.exponentialRampToValueAtTime(1180, t + 0.085);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.11 * distAtten, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.095);
        osc.connect(g);
        g.connect(outNode);
        osc.start(t);
        osc.stop(t + 0.105);
      }
      // Subtle wing-flap flutter pulses panned to the incoming side
      if (this.noiseBuffer) {
        for (let i = 0; i < 3; i++) {
          const t = now + 0.04 + i * 0.075;
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(680 + i * 90, t);
          bp.Q.value = 2.4;
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.0005, t);
          ng.gain.linearRampToValueAtTime(0.075 * distAtten, t + 0.018);
          ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.062);
          src.connect(bp);
          bp.connect(ng);
          ng.connect(outNode);
          src.start(t, Math.random() * 1.4, 0.075);
        }
      }
    } catch {
      // Ignore
    }
  }

  /**
   * Rapid 3D Doppler wing-whoosh & stereo-sweeping air-slice as a swooping bird zips past the stack.
   */
  public playSwoopBirdWhoosh(strength = 1.0, startSide = 1, distZ = 2): void {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const side = startSide < 0 ? -1 : 1;
      const distAtten = Math.max(0.55, Math.min(1.0, 1.0 - Math.max(0, Math.abs(distZ) - 2) / 16));
      const vol = Math.min(0.34, (0.15 + strength * 0.09) * distAtten);
      const sweepDur = 0.42;

      // Full left-to-right (or right-to-left) stereo fly-by pan sweep!
      const startPan = side * 0.90;
      const endPan = -side * 0.90;
      const panner = this.createPanner(startPan);
      const outNode: AudioNode = panner ?? this.ctx.destination;
      if (panner) {
        panner.pan.setValueAtTime(startPan, now);
        panner.pan.linearRampToValueAtTime(endPan, now + sweepDur);
        panner.connect(this.ctx.destination);
      }

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      // Doppler playback-rate shift as bird approaches and zooms past
      src.playbackRate.setValueAtTime(1.28, now);
      src.playbackRate.exponentialRampToValueAtTime(0.76, now + sweepDur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.frequency.exponentialRampToValueAtTime(240, now + sweepDur * 0.9);
      bp.Q.value = 1.75;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + sweepDur);

      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(now, Math.random() * 1.2, sweepDur + 0.06);

      // Punchy Doppler air-wake low thump
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(170, now + 0.02);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.2);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.001, now + 0.02);
      tg.gain.linearRampToValueAtTime(0.14 * Math.min(1.4, strength) * distAtten, now + 0.045);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thump.connect(tg);
      tg.connect(outNode);
      thump.start(now + 0.02);
      thump.stop(now + 0.24);
    } catch {
      // Ignore
    }
  }

  /**
   * Crisp tactile unicycle pedal crank stroke + subtle chain whir scaled by pedaling cadence.
   */
  public playPedalPump(cadence = 0.5): void {
    if (!this.unlocked || this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const c = Math.max(0, Math.min(1, cadence));

      // Subtle mechanical crank click
      const click = this.ctx.createOscillator();
      click.type = 'triangle';
      click.frequency.setValueAtTime(240 + c * 150, now);
      click.frequency.exponentialRampToValueAtTime(110 + c * 55, now + 0.055);

      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0008, now);
      cg.gain.linearRampToValueAtTime(0.065 + c * 0.035, now + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.0005, now + 0.065);

      click.connect(cg);
      cg.connect(this.ctx.destination);
      click.start(now);
      click.stop(now + 0.072);

      // Soft wheel/chain air-brush pulse
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(900 + c * 750, now);
        bp.Q.value = 3.2;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0004, now);
        ng.gain.linearRampToValueAtTime(0.032 + c * 0.02, now + 0.014);
        ng.gain.exponentialRampToValueAtTime(0.0004, now + 0.085);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now, Math.random() * 1.2, 0.095);
      }
    } catch {
      // Ignore audio errors
    }
  }
}
