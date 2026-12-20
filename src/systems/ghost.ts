import * as THREE from 'three';
import {
  DailyChallengeConfig,
  GhostFrame,
  GhostModeId,
  GhostRecording,
} from '../types';

export interface GhostSampleState {
  active: boolean;
  name: string;
  meters: number;
  tilt: number;
  slip: number;
  jumpY: number;
  oneFoot: number;
  plates: number;
  flip: number;
  deltaMeters: number; // playerMeters - ghostMeters (+ ahead, - behind)
  finished: boolean;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic, realistic community/pro ghost recordings so players can race
 * iconic skyline runners right away or race today's Daily Ace.
 */
export function buildCommunityGhost(
  mode: Exclude<GhostModeId, 'off' | 'personal_best'>,
  dailyConfig?: DailyChallengeConfig | null
): GhostRecording {
  const isMarco = mode === 'chef_marco';
  const isPro = mode === 'skyline_pro';
  const seed = isMarco
    ? 2501337
    : isPro
      ? 5009973
      : (dailyConfig?.seed ?? 777421) ^ 0x51a9c3;
  const rand = createSeededRng(seed);

  const name = isMarco
    ? 'Chef Marco'
    : isPro
      ? 'Skyline Pro'
      : `Daily Ace`;
  const targetMeters = isMarco ? 250 : isPro ? 500 : 180 + Math.floor(rand() * 90);
  const baseSpeed = isMarco ? 5.25 : isPro ? 6.45 : 5.65;
  const dt = 0.12;

  const frames: GhostFrame[] = [];
  let t = 0;
  let m = 0;
  let plates = 3;
  let nextPlateAt = 12;
  let jumpTimer = 0;
  let jumpDur = 0.78;
  let flipThisJump = false;
  let nextJumpAt = 5.0 + rand() * 3.5;
  let oneFootTimer = 0;
  let nextOneFootAt = 8.5 + rand() * 4.0;

  while (m < targetMeters && frames.length < 1100) {
    const speedRamp = Math.min(1.6, m * 0.0045);
    const swayWave = Math.sin(t * 1.45 + 0.4) * 0.22 + Math.cos(t * 2.7) * 0.11;
    const tilt = Math.max(-0.58, Math.min(0.58, swayWave * (isPro ? 0.75 : 1.05)));
    const stability = Math.max(0.45, 1 - Math.abs(tilt));
    const speed = (baseSpeed + speedRamp) * (0.72 + stability * 0.28);

    // Periodic acrobatic jumps & flips
    let jumpY = 0;
    let flip = 0;
    if (jumpTimer > 0) {
      jumpTimer = Math.max(0, jumpTimer - dt);
      const u = 1 - jumpTimer / jumpDur;
      jumpY = Math.sin(u * Math.PI) * (flipThisJump ? 1.72 : 1.35);
      if (flipThisJump && u > 0.14 && u < 0.86) {
        flip = (u - 0.14) / 0.72;
      }
    } else if (t >= nextJumpAt) {
      jumpDur = 0.76;
      jumpTimer = jumpDur;
      flipThisJump = isPro ? rand() < 0.75 : rand() < 0.4;
      nextJumpAt = t + (isPro ? 4.2 : 6.2) + rand() * 3.8;
    }

    // Periodic one-foot poses
    let oneFoot = 0;
    if (jumpY <= 0.02) {
      if (oneFootTimer > 0) {
        oneFootTimer = Math.max(0, oneFootTimer - dt);
        oneFoot = Math.min(1, oneFootTimer * 2.5);
      } else if (t >= nextOneFootAt) {
        oneFootTimer = 1.6 + rand() * 1.4;
        nextOneFootAt = t + (isPro ? 7.0 : 10.5) + rand() * 5.0;
      }
    }

    if (m >= nextPlateAt) {
      plates = Math.min(20, plates + 1);
      nextPlateAt += 14 + rand() * 5;
    }

    frames.push({
      t: Math.round(t * 100) / 100,
      m: Math.round(m * 100) / 100,
      tilt: Math.round(tilt * 1000) / 1000,
      slip: Math.round(Math.sin(t * 1.9) * 0.03 * 1000) / 1000,
      jumpY: Math.round(jumpY * 100) / 100,
      oneFoot: Math.round(oneFoot * 100) / 100,
      plates,
      flip: Math.round(flip * 100) / 100,
    });

    t += dt;
    m += speed * dt;
  }

  return {
    name,
    targetMeters,
    score: Math.round(targetMeters * (isPro ? 32 : 24)),
    variant: isPro ? 'neon' : isMarco ? 'bistro' : 'royal_cape',
    hat: isPro ? 'neon_visor' : isMarco ? 'golden_crown' : 'propeller_cap',
    frames,
  };
}

export class GhostReplaySystem {
  public readonly root = new THREE.Group();

  // Recording state for current player run
  private recordingFrames: GhostFrame[] = [];
  private recordSampleTimer = 0;
  private readonly sampleInterval = 0.1; // 10 Hz
  private readonly maxFrames = 1200;

  // Active ghost playback state
  private activeGhost: GhostRecording | null = null;
  private activeMode: GhostModeId = 'off';
  private playbackCursor = 0;
  private walkCycle = 0;

  // 3D Hologram chef rig
  private ghostChefRoot: THREE.Object3D | null = null;
  private ghostHips: THREE.Object3D | null = null;
  private ghostTorso: THREE.Object3D | null = null;
  private ghostHead: THREE.Object3D | null = null;
  private ghostArmL: THREE.Object3D | null = null;
  private ghostArmR: THREE.Object3D | null = null;
  private ghostLegL: THREE.Object3D | null = null;
  private ghostLegR: THREE.Object3D | null = null;
  private ghostShinL: THREE.Object3D | null = null;
  private ghostShinR: THREE.Object3D | null = null;
  private ghostTrayPivot: THREE.Object3D | null = null;
  private ghostStackGroup = new THREE.Group();
  private ghostPlateTemplate: THREE.Object3D | null = null;
  private ghostPlateMeshes: THREE.Object3D[] = [];
  private ghostBaseY = 0;

  private holoBodyMat: THREE.MeshStandardMaterial;
  private holoPlateMat: THREE.MeshStandardMaterial;
  private holoRingMesh: THREE.Mesh;
  private holoRingMat: THREE.MeshBasicMaterial;

  // Floating name & distance tag sprite
  private labelSprite: THREE.Sprite;
  private labelCanvas: HTMLCanvasElement;
  private labelCtx: CanvasRenderingContext2D | null;
  private labelTexture: THREE.CanvasTexture;
  private lastLabelText = '';

  private readonly lastSample: GhostSampleState = {
    active: false,
    name: '',
    meters: 0,
    tilt: 0,
    slip: 0,
    jumpY: 0,
    oneFoot: 0,
    plates: 3,
    flip: 0,
    deltaMeters: 0,
    finished: false,
  };

  constructor(private readonly scene: THREE.Scene) {
    this.holoBodyMat = new THREE.MeshStandardMaterial({
      color: 0x4ef7ff,
      emissive: new THREE.Color(0x00d9ff),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.holoPlateMat = new THREE.MeshStandardMaterial({
      color: 0xc2fcff,
      emissive: new THREE.Color(0x38e8ff),
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    // Glowing holographic ground ring on the tightrope beneath the ghost
    this.holoRingMat = new THREE.MeshBasicMaterial({
      color: 0x4ef7ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.holoRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 24), this.holoRingMat);
    this.holoRingMesh.rotation.x = -Math.PI / 2;
    this.holoRingMesh.position.y = 0.03;
    this.root.add(this.holoRingMesh);

    // Floating canvas-backed sprite tag above the ghost
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 320;
    this.labelCanvas.height = 72;
    this.labelCtx = this.labelCanvas.getContext('2d');
    this.labelTexture = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTexture.colorSpace = THREE.SRGBColorSpace;
    const spriteMat = new THREE.SpriteMaterial({
      map: this.labelTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.labelSprite = new THREE.Sprite(spriteMat);
    this.labelSprite.scale.set(1.28, 0.29, 1);
    this.labelSprite.position.set(0, 2.68, 0);
    this.labelSprite.renderOrder = 25;
    this.root.add(this.labelSprite);

    this.root.visible = false;
    this.scene.add(this.root);
  }

  public initFromTemplates(chefTemplate: THREE.Object3D, plateTemplate: THREE.Object3D): void {
    if (this.ghostChefRoot) {
      this.root.remove(this.ghostChefRoot);
    }
    this.ghostPlateTemplate = plateTemplate;
    this.ghostChefRoot = chefTemplate.clone(true);
    this.ghostChefRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.material = this.holoBodyMat;
      }
    });

    const box = new THREE.Box3().setFromObject(this.ghostChefRoot);
    this.ghostBaseY = -box.min.y;
    this.ghostChefRoot.position.y = this.ghostBaseY;
    this.root.add(this.ghostChefRoot);

    this.ghostHips = this.ghostChefRoot.getObjectByName('hips') ?? null;
    this.ghostTorso = this.ghostChefRoot.getObjectByName('torso') ?? null;
    this.ghostHead = this.ghostChefRoot.getObjectByName('head') ?? null;
    this.ghostArmL = this.ghostChefRoot.getObjectByName('arm_L') ?? null;
    this.ghostArmR = this.ghostChefRoot.getObjectByName('arm_R') ?? null;
    this.ghostLegL = this.ghostChefRoot.getObjectByName('leg_L') ?? null;
    this.ghostLegR = this.ghostChefRoot.getObjectByName('leg_R') ?? null;
    this.ghostShinL = this.ghostChefRoot.getObjectByName('shin_L') ?? null;
    this.ghostShinR = this.ghostChefRoot.getObjectByName('shin_R') ?? null;
    this.ghostTrayPivot = this.ghostChefRoot.getObjectByName('tray_pivot') ?? null;

    this.ghostStackGroup = new THREE.Group();
    this.ghostStackGroup.position.set(0, 0.025, 0);
    if (this.ghostTrayPivot) {
      this.ghostTrayPivot.add(this.ghostStackGroup);
    }
    this.ghostPlateMeshes = [];
    this.syncGhostPlates(3);
  }

  private syncGhostPlates(count: number): void {
    if (!this.ghostPlateTemplate) return;
    const clamped = Math.max(1, Math.min(20, Math.round(count)));
    while (this.ghostPlateMeshes.length < clamped) {
      const idx = this.ghostPlateMeshes.length;
      const clone = this.ghostPlateTemplate.clone(true);
      clone.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          mesh.material = this.holoPlateMat;
        }
      });
      clone.position.set(0, idx * 0.052, 0);
      this.ghostStackGroup.add(clone);
      this.ghostPlateMeshes.push(clone);
    }
    while (this.ghostPlateMeshes.length > clamped) {
      const removed = this.ghostPlateMeshes.pop();
      if (removed) this.ghostStackGroup.remove(removed);
    }
  }

  private applyHologramPalette(mode: GhostModeId): void {
    if (mode === 'personal_best') {
      this.holoBodyMat.color.setHex(0x4ef7ff);
      this.holoBodyMat.emissive.setHex(0x00d9ff);
      this.holoPlateMat.color.setHex(0xc2fcff);
      this.holoPlateMat.emissive.setHex(0x38e8ff);
      this.holoRingMat.color.setHex(0x4ef7ff);
    } else if (mode === 'skyline_pro') {
      this.holoBodyMat.color.setHex(0xff78f0);
      this.holoBodyMat.emissive.setHex(0xe620c8);
      this.holoPlateMat.color.setHex(0xffd0fa);
      this.holoPlateMat.emissive.setHex(0xff4de0);
      this.holoRingMat.color.setHex(0xff78f0);
    } else {
      // chef_marco or daily_ace: warm golden hologram
      this.holoBodyMat.color.setHex(0xffe066);
      this.holoBodyMat.emissive.setHex(0xffaa1d);
      this.holoPlateMat.color.setHex(0xfff5c2);
      this.holoPlateMat.emissive.setHex(0xffc947);
      this.holoRingMat.color.setHex(0xffe066);
    }
  }

  private updateLabelCanvas(name: string, deltaMeters: number, accentHex: string): void {
    const sign = deltaMeters >= 0 ? '+' : '-';
    const text = `👻 ${name.toUpperCase()} • ${sign}${Math.abs(deltaMeters).toFixed(1)}m`;
    if (text === this.lastLabelText) return;
    this.lastLabelText = text;
    const ctx = this.labelCtx;
    if (!ctx) return;

    const w = this.labelCanvas.width;
    const h = this.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Pill background
    ctx.fillStyle = 'rgba(14, 10, 28, 0.82)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    const r = 24;
    ctx.beginPath();
    ctx.moveTo(r + 6, 8);
    ctx.lineTo(w - r - 6, 8);
    ctx.quadraticCurveTo(w - 6, 8, w - 6, r + 8);
    ctx.lineTo(w - 6, h - r - 8);
    ctx.quadraticCurveTo(w - 6, h - 8, w - r - 6, h - 8);
    ctx.lineTo(r + 6, h - 8);
    ctx.quadraticCurveTo(6, h - 8, 6, h - r - 8);
    ctx.lineTo(6, r + 8);
    ctx.quadraticCurveTo(6, 8, r + 6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 21px "SpaceMono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, w / 2, h / 2 + 1);

    this.labelTexture.needsUpdate = true;
  }

  public startRun(
    mode: GhostModeId,
    personalBestGhost: GhostRecording | null,
    dailyConfig: DailyChallengeConfig | null
  ): void {
    this.recordingFrames = [];
    this.recordSampleTimer = 0;
    this.playbackCursor = 0;
    this.walkCycle = 0;
    this.activeMode = mode;
    this.lastLabelText = '';

    if (mode === 'off') {
      this.activeGhost = null;
    } else if (mode === 'personal_best') {
      this.activeGhost = personalBestGhost && personalBestGhost.frames.length >= 2 ? personalBestGhost : null;
    } else {
      this.activeGhost = buildCommunityGhost(mode, dailyConfig);
    }

    if (this.activeGhost) {
      this.applyHologramPalette(mode);
      this.lastSample.active = true;
      this.lastSample.name = this.activeGhost.name;
      this.lastSample.finished = false;
    } else {
      this.lastSample.active = false;
      this.lastSample.name = '';
      this.lastSample.deltaMeters = 0;
      this.root.visible = false;
    }
  }

  public hide(): void {
    this.root.visible = false;
    this.lastSample.active = false;
  }

  public recordFrame(params: {
    dt: number;
    runTime: number;
    meters: number;
    tilt: number;
    slip: number;
    jumpY: number;
    oneFoot: number;
    plates: number;
    flip: number;
  }): void {
    if (this.recordingFrames.length >= this.maxFrames) return;
    this.recordSampleTimer -= params.dt;
    if (this.recordingFrames.length === 0 || this.recordSampleTimer <= 0) {
      this.recordSampleTimer = this.sampleInterval;
      this.recordingFrames.push({
        t: Math.round(params.runTime * 100) / 100,
        m: Math.round(params.meters * 100) / 100,
        tilt: Math.round(params.tilt * 1000) / 1000,
        slip: Math.round(params.slip * 1000) / 1000,
        jumpY: Math.round(params.jumpY * 100) / 100,
        oneFoot: Math.round(params.oneFoot * 100) / 100,
        plates: Math.max(1, Math.floor(params.plates)),
        flip: Math.round(params.flip * 100) / 100,
      });
    }
  }

  public finalizeRecording(meta: {
    name: string;
    meters: number;
    score: number;
    variant: GhostRecording['variant'];
    hat: GhostRecording['hat'];
  }): GhostRecording | null {
    if (this.recordingFrames.length < 3) return null;
    // Compact to <= 600 frames if long so storage stays lean
    let frames = this.recordingFrames;
    if (frames.length > 600) {
      const stride = Math.ceil(frames.length / 600);
      const compacted: GhostFrame[] = [];
      for (let i = 0; i < frames.length; i += stride) {
        compacted.push(frames[i]);
      }
      if (compacted[compacted.length - 1] !== frames[frames.length - 1]) {
        compacted.push(frames[frames.length - 1]);
      }
      frames = compacted;
    }
    return {
      name: meta.name,
      targetMeters: Math.round(meta.meters * 10) / 10,
      score: Math.floor(meta.score),
      variant: meta.variant,
      hat: meta.hat,
      frames,
    };
  }

  public update(params: {
    dt: number;
    time: number;
    playing: boolean;
    runTime: number;
    playerMeters: number;
  }): GhostSampleState {
    if (!params.playing || !this.activeGhost || this.activeGhost.frames.length < 2) {
      this.root.visible = false;
      this.lastSample.active = false;
      return this.lastSample;
    }

    const frames = this.activeGhost.frames;
    const t = params.runTime;

    // Advance cursor monotonically
    while (this.playbackCursor < frames.length - 2 && frames[this.playbackCursor + 1].t < t) {
      this.playbackCursor += 1;
    }
    const f0 = frames[this.playbackCursor];
    const f1 = frames[Math.min(frames.length - 1, this.playbackCursor + 1)];
    const span = Math.max(0.0001, f1.t - f0.t);
    const alpha = Math.max(0, Math.min(1, (t - f0.t) / span));
    const finished = t >= frames[frames.length - 1].t;

    const gMeters = THREE.MathUtils.lerp(f0.m, f1.m, alpha);
    const gTilt = THREE.MathUtils.lerp(f0.tilt, f1.tilt, alpha);
    const gSlip = THREE.MathUtils.lerp(f0.slip, f1.slip, alpha);
    const gJumpY = THREE.MathUtils.lerp(f0.jumpY, f1.jumpY, alpha);
    const gOneFoot = THREE.MathUtils.lerp(f0.oneFoot, f1.oneFoot, alpha);
    const gPlates = Math.round(THREE.MathUtils.lerp(f0.plates, f1.plates, alpha));
    const gFlip = THREE.MathUtils.lerp(f0.flip, f1.flip, alpha);
    const deltaMeters = params.playerMeters - gMeters;

    this.lastSample.active = true;
    this.lastSample.name = this.activeGhost.name;
    this.lastSample.meters = gMeters;
    this.lastSample.tilt = gTilt;
    this.lastSample.slip = gSlip;
    this.lastSample.jumpY = gJumpY;
    this.lastSample.oneFoot = gOneFoot;
    this.lastSample.plates = gPlates;
    this.lastSample.flip = gFlip;
    this.lastSample.deltaMeters = Math.round(deltaMeters * 10) / 10;
    this.lastSample.finished = finished;

    // Position ghost along the tightrope relative to the player (player sits at Z = 0, forward is -Z)
    const relZ = -(gMeters - params.playerMeters);
    const inViewRange = relZ > -85 && relZ < 14;
    this.root.visible = inViewRange && Boolean(this.ghostChefRoot);

    if (this.root.visible && this.ghostChefRoot) {
      this.root.position.set(gSlip, 0, relZ);
      this.ghostChefRoot.position.y = this.ghostBaseY + gJumpY;

      // Shimmering hologram pulse
      const pulse = 0.40 + Math.sin(params.time * 6.5) * 0.08;
      this.holoBodyMat.opacity = finished ? 0.24 : pulse;
      this.holoPlateMat.opacity = finished ? 0.30 : pulse + 0.1;
      this.holoRingMesh.scale.setScalar(1 + Math.sin(params.time * 5.0) * 0.08);

      // Animate ghost limbs & plate stack
      this.syncGhostPlates(gPlates);
      this.walkCycle += params.dt * (finished ? 0.5 : 8.2);
      const flipAngle = gFlip > 0.01 && gFlip < 0.99 ? gFlip * Math.PI * 2 : 0;

      if (this.ghostHips) {
        const bob = gJumpY > 0.05 ? 0.04 : Math.abs(Math.sin(this.walkCycle)) * 0.045;
        this.ghostHips.position.y = 0.86 + bob + gOneFoot * 0.04;
        this.ghostHips.rotation.z = -gTilt * 0.2;
        this.ghostHips.rotation.x = -flipAngle;
      }
      if (this.ghostLegL && this.ghostLegR && this.ghostShinL && this.ghostShinR) {
        const stride = Math.sin(this.walkCycle);
        let legLX = gJumpY > 0.1 ? 0.65 : stride * 0.45;
        let legRX = gJumpY > 0.1 ? 0.55 : -stride * 0.45;
        let shinLX = gJumpY > 0.1 ? -1.0 : Math.max(0, -stride) * -0.5;
        let shinRX = gJumpY > 0.1 ? -0.9 : Math.max(0, stride) * -0.5;
        if (gOneFoot > 0.05) {
          legLX = THREE.MathUtils.lerp(legLX, 1.2, gOneFoot);
          shinLX = THREE.MathUtils.lerp(shinLX, -1.5, gOneFoot);
        }
        this.ghostLegL.rotation.x = legLX;
        this.ghostLegR.rotation.x = legRX;
        this.ghostShinL.rotation.x = shinLX;
        this.ghostShinR.rotation.x = shinRX;
      }
      if (this.ghostTorso) {
        this.ghostTorso.rotation.z = -gTilt * 0.52;
      }
      if (this.ghostHead) {
        this.ghostHead.rotation.z = gTilt * 0.25;
      }
      if (this.ghostArmL) {
        this.ghostArmL.rotation.z = gTilt * 0.85 + gOneFoot * 0.42;
      }
      if (this.ghostArmR) {
        this.ghostArmR.rotation.z = -gTilt * 0.18;
      }
      if (this.ghostTrayPivot) {
        this.ghostTrayPivot.rotation.z = -gTilt * 0.82;
        this.ghostTrayPivot.rotation.x = flipAngle * 0.85;
      }

      // Update floating sprite tag (softly fade when right on top of player so sightline stays crystal-clear)
      const accentHex =
        this.activeMode === 'personal_best'
          ? '#4ef7ff'
          : this.activeMode === 'skyline_pro'
            ? '#ff78f0'
            : '#ffe066';
      this.labelSprite.position.y = 2.65 + gJumpY + Math.min(0.65, gPlates * 0.032);
      const spriteMat = this.labelSprite.material as THREE.SpriteMaterial;
      spriteMat.opacity = Math.max(0.28, Math.min(0.95, Math.abs(relZ) * 0.85));
      this.updateLabelCanvas(this.activeGhost.name, deltaMeters, accentHex);
    }

    return this.lastSample;
  }

  public getLastSample(): GhostSampleState {
    return this.lastSample;
  }
}
