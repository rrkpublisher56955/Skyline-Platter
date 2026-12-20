import { GameScreen } from '../types';

export interface JazzStateParams {
  screen: GameScreen;
  plates: number;
  tiltRatio: number; // 0..1 abs(tiltAngle) / maxTiltAngle
  speed: number;
  stormMode: boolean;
  coopMode: boolean;
  dailyMode: boolean;
}

interface ChordBar {
  bass: number[]; // 4 quarter-note MIDI pitches
  calmVoicing: number[]; // lush major/minor 9th voicing
  tenseVoicing: number[]; // altered / sharp-11 / b9 voicing
  melodyScale: number[]; // MIDI scale tones for lead horn
}

// Warm rooftop sunset jazz progression in F major (Fmaj9 -> Dm9 -> Gm9 -> C13 / C7alt)
// With an 8-bar A-A' form so it never feels short or repetitive
const JAZZ_PROGRESSION: ChordBar[] = [
  // Bar 1: Fmaj9
  {
    bass: [41, 45, 48, 50], // F2, A2, C3, D3
    calmVoicing: [57, 60, 64, 67], // A3, C4, E4, G4
    tenseVoicing: [57, 60, 64, 66, 69], // Fmaj13#11
    melodyScale: [69, 72, 74, 76, 79, 81], // A4, C5, D5, E5, G5, A5
  },
  // Bar 2: Dm9
  {
    bass: [50, 48, 45, 43], // D3, C3, A2, G2
    calmVoicing: [53, 57, 60, 64], // F3, A3, C4, E4
    tenseVoicing: [53, 57, 60, 64, 67], // Dm11
    melodyScale: [69, 72, 74, 76, 77, 81],
  },
  // Bar 3: Gm9
  {
    bass: [43, 46, 50, 48], // G2, Bb2, D3, C3
    calmVoicing: [58, 62, 65, 69], // Bb3, D4, F4, A4
    tenseVoicing: [58, 61, 65, 69], // Gm9 / C13b9 prep
    melodyScale: [67, 70, 72, 74, 77, 79],
  },
  // Bar 4: C13 -> C7#9b13
  {
    bass: [48, 46, 45, 43], // C3, Bb2, A2, G2
    calmVoicing: [58, 62, 64, 69], // Bb3, D4, E4, A4
    tenseVoicing: [58, 61, 64, 68], // Bb3, Db4, E4, Ab4 (C7alt)
    melodyScale: [70, 73, 75, 76, 79, 82],
  },
  // Bar 5: Fmaj9 (variation)
  {
    bass: [41, 43, 45, 48], // F2, G2, A2, C3
    calmVoicing: [57, 62, 64, 67], // A3, D4, E4, G4 (F6/9)
    tenseVoicing: [57, 60, 64, 66, 71],
    melodyScale: [69, 72, 74, 76, 79, 81],
  },
  // Bar 6: A7b13 -> D7alt turnaround
  {
    bass: [45, 48, 50, 44], // A2, C3, D3, Ab2
    calmVoicing: [55, 61, 64, 69], // G3, C#4, E4, A4
    tenseVoicing: [55, 60, 61, 65], // A7#9b13
    melodyScale: [69, 70, 73, 76, 77, 81],
  },
  // Bar 7: Gm11
  {
    bass: [43, 45, 46, 47], // G2, A2, Bb2, B2 (chromatic walkup)
    calmVoicing: [58, 60, 62, 65], // Bb3, C4, D4, F4
    tenseVoicing: [58, 60, 63, 66], // tense diminished passing
    melodyScale: [67, 70, 72, 74, 77, 81],
  },
  // Bar 8: C13 -> Gb7#11 (tritone sub turnaround)
  {
    bass: [48, 43, 42, 42], // C3, G2, Gb2, Gb2 -> resolves to F2
    calmVoicing: [58, 62, 64, 67], // C9
    tenseVoicing: [58, 60, 64, 68], // C7b13 / Gb7#11
    melodyScale: [70, 72, 75, 76, 78, 82],
  },
];

// Melodic motifs (scale indices, -1 = rest) for expressive muted trumpet / sax
const LEAD_MOTIFS: number[][] = [
  [0, -1, 2, 3, -1, 4, 3, 2],
  [4, -1, 3, 2, 1, -1, 2, -1],
  [-1, 2, 4, 5, -1, 4, 2, 1],
  [5, 4, -1, 3, 4, 2, -1, 0],
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Adaptive Web Audio Rooftop Sunset Jazz Engine.
 * Smoothly layers walking upright bass + warm Rhodes electric piano (Layer 1),
 * brushed snare & ride cymbal groove (Layer 2), and expressive muted trumpet / sax
 * with tenser altered harmonic voicings (Layer 3) as the player's plate stack
 * grows taller or wobbles toward the balance limit.
 */
export class SunsetJazzEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private warmBus: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private running = false;
  private muted = false;

  // Musical clock state (8th-note grid with jazz swing)
  private nextStepTime = 0;
  private stepIndex = 0; // 0..63 (8 bars x 8 eighth-notes)
  private motifIndex = 0;
  private schedulerAcc = 0;

  // Smoothed musical intensity & tension state
  private targetIntensity = 0.15;
  private currentIntensity = 0.15; // 0..1 overall layer progression
  private currentTension = 0; // 0..1 wobble/stack danger tension
  private activeLayer = 1; // 1, 2, or 3
  private currentBpm = 96;
  private inMenu = true;

  public start(ctx: AudioContext, noiseBuffer: AudioBuffer | null, muted: boolean): void {
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;
    this.muted = muted;

    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = muted ? 0.0001 : 0.42;

      // Gentle rooftop warmth tone-shaper
      this.warmBus = ctx.createBiquadFilter();
      this.warmBus.type = 'lowpass';
      this.warmBus.frequency.value = 5400;
      this.warmBus.Q.value = 0.55;

      // Subtle rooftop sunset ambience slap/echo
      this.delayNode = ctx.createDelay(0.6);
      this.delayNode.delayTime.value = 0.28;
      this.delayFeedback = ctx.createGain();
      this.delayFeedback.gain.value = 0.24;
      this.delayWet = ctx.createGain();
      this.delayWet.gain.value = 0.18;

      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2200;

      this.warmBus.connect(this.masterGain);
      this.warmBus.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayWet);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayWet.connect(this.masterGain);

      this.masterGain.connect(ctx.destination);
    }

    if (!this.running) {
      this.running = true;
      this.nextStepTime = ctx.currentTime + 0.08;
      this.stepIndex = 0;
    }
    this.setMuted(muted);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const target = muted ? 0.0001 : this.inMenu ? 0.32 : 0.44;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  public getLayer(): number {
    return this.activeLayer;
  }

  public getTension(): number {
    return Math.round(this.currentTension * 100) / 100;
  }

  /**
   * Returns the current bar's jazz pentatonic / major 9th chord tones (MIDI pitches)
   * so tightrope musical chimes and bells always harmonize with the sunset jazz soundtrack.
   */
  public getCurrentChimeScale(): number[] {
    const barIndex = Math.floor(this.stepIndex / 8);
    const chord = JAZZ_PROGRESSION[barIndex % JAZZ_PROGRESSION.length];
    return chord.melodyScale;
  }

  public update(dt: number, params: JazzStateParams): void {
    if (!this.running || !this.ctx || !this.warmBus) return;
    if (this.ctx.state === 'suspended') return;

    this.inMenu = params.screen !== 'playing';

    // Map plate stack height + wobble tension into smooth musical intensity
    // Stack 3..5 = Layer 1 (warm lounge bass + Rhodes)
    // Stack 6..9 = Layer 2 (+ brushed snare & ride cymbal groove)
    // Stack 10+ or high wobble = Layer 3 (+ expressive muted trumpet/sax + tenser voicings)
    const stackFactor = Math.max(0, Math.min(1, (params.plates - 3) / 11));
    const wobbleFactor = Math.max(0, Math.min(1, (params.tiltRatio - 0.35) / 0.58));

    if (params.screen === 'title') {
      this.targetIntensity = 0.16;
    } else if (params.screen === 'gameover') {
      this.targetIntensity = 0.12;
    } else {
      const modeLift = (params.stormMode ? 0.12 : 0) + (params.dailyMode ? 0.08 : 0) + (params.coopMode ? 0.06 : 0);
      this.targetIntensity = Math.min(1, 0.14 + stackFactor * 0.68 + wobbleFactor * 0.28 + modeLift);
    }

    const smooth = Math.min(1, dt * 1.8);
    this.currentIntensity += (this.targetIntensity - this.currentIntensity) * smooth;

    const targetTension =
      params.screen === 'playing'
        ? Math.min(1, stackFactor * 0.45 + wobbleFactor * 0.65 + (params.stormMode ? 0.12 : 0))
        : 0.05;
    this.currentTension += (targetTension - this.currentTension) * Math.min(1, dt * 2.6);

    // Determine active musical layer (1, 2, or 3)
    if (params.screen !== 'playing') {
      this.activeLayer = 1;
    } else if (params.plates >= 10 || this.currentIntensity >= 0.62 || this.currentTension >= 0.58) {
      this.activeLayer = 3;
    } else if (params.plates >= 6 || this.currentIntensity >= 0.34) {
      this.activeLayer = 2;
    } else {
      this.activeLayer = 1;
    }

    // Smooth tempo breathing: 94 BPM in menu -> up to 118 BPM on tall tense runs
    const targetBpm =
      params.screen !== 'playing'
        ? 92
        : 98 + stackFactor * 12 + this.currentTension * 9;
    this.currentBpm += (targetBpm - this.currentBpm) * Math.min(1, dt * 1.4);

    // Master volume and warmth filter subtly open up as energy rises
    if (this.masterGain && !this.muted) {
      const targetVol = params.screen === 'playing' ? 0.38 + this.currentIntensity * 0.1 : 0.28;
      this.masterGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.18);
    }
    this.warmBus.frequency.setTargetAtTime(
      4200 + this.currentIntensity * 2600 + this.currentTension * 900,
      this.ctx.currentTime,
      0.2
    );

    // Lookahead scheduler (runs smoothly without setInterval drift)
    this.schedulerAcc += dt;
    if (this.schedulerAcc < 0.025) return;
    this.schedulerAcc = 0;

    const now = this.ctx.currentTime;
    // Catch up cleanly if tab was backgrounded
    if (this.nextStepTime < now - 0.3) {
      this.nextStepTime = now + 0.05;
    }

    const lookahead = 0.14;
    while (this.nextStepTime < now + lookahead) {
      this.scheduleEighthStep(this.stepIndex, this.nextStepTime);

      const quarterDur = 60 / this.currentBpm;
      const isDownbeatEighth = this.stepIndex % 2 === 0;
      // Classic jazz swing feel (~60% on beat, ~40% on upbeat)
      const swingRatio = 0.59;
      const stepDur = quarterDur * (isDownbeatEighth ? swingRatio : 1 - swingRatio);
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
      if (this.stepIndex === 0) {
        this.motifIndex = (this.motifIndex + 1) % LEAD_MOTIFS.length;
      }
    }
  }

  private scheduleEighthStep(step: number, time: number): void {
    if (!this.ctx || !this.warmBus || this.muted) return;

    const barIndex = Math.floor(step / 8);
    const stepInBar = step % 8; // 0..7 (0,2,4,6 are beats 1,2,3,4)
    const chord = JAZZ_PROGRESSION[barIndex % JAZZ_PROGRESSION.length];
    const quarterDur = 60 / this.currentBpm;

    // ===== LAYER 1: Walking Upright Bass & Warm Rhodes Electric Piano =====
    if (stepInBar % 2 === 0) {
      const beat = stepInBar / 2;
      const bassMidi = chord.bass[beat % chord.bass.length];
      this.triggerUprightBass(time, midiToFreq(bassMidi), quarterDur * 0.92, beat === 0 ? 0.25 : 0.2);
    }

    // Rhodes comping: lush on beat 1, syncopated "and" of 2, and extra tense comping at high intensity
    const shouldComp =
      stepInBar === 0 ||
      stepInBar === 3 ||
      (this.activeLayer >= 2 && stepInBar === 6) ||
      (this.currentTension > 0.52 && stepInBar === 5);

    if (shouldComp) {
      const useTense = this.currentTension > 0.48 || (this.activeLayer === 3 && barIndex % 2 === 1);
      const voicing = useTense ? chord.tenseVoicing : chord.calmVoicing;
      const dur = stepInBar === 0 ? quarterDur * 1.45 : quarterDur * 0.72;
      const vel = stepInBar === 0 ? 0.075 : 0.052;
      this.triggerRhodesChord(time, voicing, dur, vel);
    }

    // ===== LAYER 2: Brushed Snare & Ride Cymbal Groove =====
    const grooveGain = Math.max(0, Math.min(1, (this.currentIntensity - 0.26) / 0.28));
    if (grooveGain > 0.04) {
      // Classic swing ride pattern: beats 1, 2, "and" of 2, 3, 4, "and" of 4
      if (
        stepInBar === 0 ||
        stepInBar === 2 ||
        stepInBar === 3 ||
        stepInBar === 4 ||
        stepInBar === 6 ||
        stepInBar === 7
      ) {
        const accent = stepInBar === 2 || stepInBar === 6 ? 1.0 : stepInBar === 0 || stepInBar === 4 ? 0.8 : 0.58;
        this.triggerRideCymbal(time, grooveGain * accent * 0.065);
      }

      // Brushed snare swish on beats 2 & 4 + soft ghost swish on upbeat 7
      if (stepInBar === 2 || stepInBar === 6) {
        this.triggerBrushedSnare(time, grooveGain * 0.09, false);
      } else if (stepInBar === 7 && this.activeLayer >= 3) {
        this.triggerBrushedSnare(time, grooveGain * 0.045, true);
      }
    }

    // ===== LAYER 3: Expressive Muted Trumpet / Warm Sax Melody =====
    const leadGain = Math.max(0, Math.min(1, (this.currentIntensity - 0.52) / 0.34));
    if (leadGain > 0.05) {
      const motif = LEAD_MOTIFS[(this.motifIndex + barIndex) % LEAD_MOTIFS.length];
      const scaleIdx = motif[stepInBar];
      if (scaleIdx >= 0) {
        const baseMidi = chord.melodyScale[scaleIdx % chord.melodyScale.length];
        // Lift octave / intensity slightly when wobbling near the danger zone
        const tensionShift = this.currentTension > 0.68 && scaleIdx >= 4 ? 2 : 0;
        const noteDur =
          stepInBar === 0 || stepInBar === 4 ? quarterDur * 0.95 : quarterDur * 0.56;
        this.triggerMutedHorn(
          time,
          midiToFreq(baseMidi + tensionShift),
          noteDur,
          leadGain * (0.085 + this.currentTension * 0.03)
        );
      }
    }
  }

  private triggerUprightBass(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.warmBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    // Subtle plucked string pitch settle
    osc.frequency.setValueAtTime(freq * 1.015, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.035);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + dur);
    lp.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(vol * 0.45, time + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(gain);
    gain.connect(this.warmBus);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.03);
    sub.stop(time + dur + 0.03);
  }

  private triggerRhodesChord(time: number, midis: number[], dur: number, volPerNote: number): void {
    if (!this.ctx || !this.warmBus) return;
    midis.forEach((midi, idx) => {
      if (!this.ctx || !this.warmBus) return;
      const t = time + idx * 0.014; // gentle warm roll
      const freq = midiToFreq(midi);

      const fund = this.ctx.createOscillator();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, t);

      // Soft Rhodes bell tine overtone
      const tine = this.ctx.createOscillator();
      tine.type = 'triangle';
      tine.frequency.setValueAtTime(freq * 2.0, t);

      const tineGain = this.ctx.createGain();
      tineGain.gain.setValueAtTime(0.0005, t);
      tineGain.gain.linearRampToValueAtTime(volPerNote * 0.28, t + 0.008);
      tineGain.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(0.24, dur * 0.45));

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0005, t);
      env.gain.linearRampToValueAtTime(volPerNote, t + 0.018);
      env.gain.exponentialRampToValueAtTime(volPerNote * 0.45, t + dur * 0.6);
      env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      fund.connect(env);
      tine.connect(tineGain);
      tineGain.connect(env);
      env.connect(this.warmBus);

      fund.start(t);
      tine.start(t);
      fund.stop(t + dur + 0.04);
      tine.stop(t + dur + 0.04);
    });
  }

  private triggerRideCymbal(time: number, vol: number): void {
    if (!this.ctx || !this.warmBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1.65;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5800, time);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(7600, time);
    bp.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.16);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(this.warmBus);
    src.start(time, Math.random() * 1.6, 0.2);
  }

  private triggerBrushedSnare(time: number, vol: number, ghost: boolean): void {
    if (!this.ctx || !this.warmBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(ghost ? 2400 : 3100, time);
    bp.Q.value = 1.1;

    const dur = ghost ? 0.065 : 0.115;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.warmBus);
    src.start(time, Math.random() * 1.8, dur + 0.03);
  }

  private triggerMutedHorn(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.warmBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    // Expressive jazz scoop into the pitch
    osc.frequency.setValueAtTime(freq * 0.975, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);

    // Subtle warm vibrato
    const vib = this.ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.2, time);
    const vibDepth = this.ctx.createGain();
    vibDepth.gain.setValueAtTime(freq * 0.008, time);
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    // Harmon-mute resonant nasal brass formant
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1450 + this.currentTension * 450, time);
    formant.Q.value = 2.6;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.04);
    g.gain.setTargetAtTime(vol * 0.72, time + 0.09, 0.12);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    osc.connect(formant);
    formant.connect(lp);
    lp.connect(g);
    g.connect(this.warmBus);

    osc.start(time);
    vib.start(time);
    osc.stop(time + dur + 0.04);
    vib.stop(time + dur + 0.04);
  }
}
