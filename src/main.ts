import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const CinematicPolishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uNight: { value: 0.0 },
    uVignette: { value: 0.20 },
    uChromatic: { value: 0.00055 },
    uSharpness: { value: 0.28 },
    uSlowMo: { value: 0.0 },
    uSlowMoKind: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uNight;
    uniform float uVignette;
    uniform float uChromatic;
    uniform float uSharpness;
    uniform float uSlowMo;
    uniform float uSlowMoKind;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist2 = dot(centered, centered);

      // Edge-only subtle chromatic polish (amplifies gracefully during slow-mo without blurring center)
      vec2 caOffset = centered * dist2 * (uChromatic * (1.0 + uNight * 0.35 + uSlowMo * 4.2));
      vec3 base;
      base.r = texture2D(tDiffuse, vUv + caOffset).r;
      base.g = texture2D(tDiffuse, vUv).g;
      base.b = texture2D(tDiffuse, vUv - caOffset).b;

      // Contrast-Adaptive Sharpening (CAS-inspired) for crisp 8K-style micro-detail without edge halos
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

      vec3 minC = min(base, min(min(n, s), min(e, w)));
      vec3 maxC = max(base, max(max(n, s), max(e, w)));
      vec3 amp = clamp(min(minC, 1.0 - maxC) / max(maxC, vec3(0.001)), 0.0, 1.0);
      vec3 sharpWeight = sqrt(amp) * (uSharpness + uSlowMo * 0.14);
      vec3 blur = (n + s + e + w) * 0.25;
      vec3 col = clamp(base + (base - blur) * sharpWeight * 2.2, 0.0, 1.0);

      // Subtle filmic micro-contrast & shadow/highlight harmony
      vec3 sCurve = col * col * (3.0 - 2.0 * col);
      col = mix(col, sCurve, 0.13 + uSlowMo * 0.18);

      // Cinematic radial vignette framing the tightrope corridor (keeps center unobstructed during slow-mo)
      float radialDist = length(centered * vec2(1.16, 1.04));
      float edgeMask = smoothstep(0.40 - uSlowMo * 0.04, 0.95 - uSlowMo * 0.08, radialDist);
      float vig = 1.0 - edgeMask * (uVignette + uNight * 0.05 + uSlowMo * 0.26);
      col *= vig;

      // Subtle peripheral color grade during slow-mo: tense crimson-gold (0.0) for clutch, warm gold/amber (1.0) for combos
      vec3 slowTint = mix(vec3(1.0, 0.38, 0.24), vec3(1.0, 0.78, 0.32), uSlowMoKind);
      col = mix(col, col * (0.72 + slowTint * 0.52) + slowTint * 0.06, edgeMask * uSlowMo * 0.32);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

import {
  AvatarVariantId,
  ChefHatId,
  CustomPlateConfig,
  DEFAULT_CUSTOM_PLATE,
  DailyChallengeConfig,
  DailyLeaderboardEntry,
  GameScreen,
  GameStateSnapshot,
  GhostModeId,
  PhotoAnglePreset,
  ProgressionPhase,
  SkyTheme,
  TrayDesignId,
  TrickGateChallengeType,
  UnlockNotification,
  VrSpectatorVantage,
} from './types';
import { PlatformStorage } from './platform';
import { AudioSystem } from './systems/audio';
import { InputSystem } from './systems/input';
import { BalanceSimulation } from './systems/physics';
import { HudSystem } from './systems/hud';
import { SkylineWorld } from './systems/world';
import { AvatarAndPropsSystem } from './systems/avatar';
import { buildDailyLeaderboard, getDailyChallengeConfig } from './systems/daily';
import { VrSpectatorSystem } from './systems/vrSpectator';
import { GhostReplaySystem } from './systems/ghost';
import { REWARD_IDS, ytPlayables } from './ytPlayables';
import { getUiStrings, setActiveLocale } from './systems/i18n';

const GHOST_MODE_ORDER: GhostModeId[] = [
  'chef_marco',
  'skyline_pro',
  'personal_best',
  'daily_ace',
  'off',
];

class SkylinePlatterGame {
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cameraP2: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly polishPass: ShaderPass;
  private readonly timer = new THREE.Timer();

  private readonly storage = new PlatformStorage();
  private readonly audio = new AudioSystem();
  private readonly input: InputSystem;
  private readonly world: SkylineWorld;
  private readonly avatar: AvatarAndPropsSystem;
  private readonly ghost: GhostReplaySystem;
  private readonly sim: BalanceSimulation;
  private readonly hud: HudSystem;
  private readonly vrSpectator: VrSpectatorSystem;
  private readonly vrChefFocus = new THREE.Vector3(0, 1.4, 0);

  private screen: GameScreen = 'title';
  private selectedVariant: AvatarVariantId = 'classic';
  private selectedHat: ChefHatId = 'classic_toque';
  private selectedTray: TrayDesignId = 'porcelain_classic';
  private customPlate: CustomPlateConfig = { ...DEFAULT_CUSTOM_PLATE };
  private ghostMode: GhostModeId = 'chef_marco';
  private runUnlocks: UnlockNotification[] = [];
  private stormMode = false;
  private unicycleStart = false;
  private coopMode = false;
  private dailyMode = false;
  private readonly dailyConfig: DailyChallengeConfig = getDailyChallengeConfig();
  private skyTheme: SkyTheme = 'sunset';
  private userToggledMode = false;
  private paused = false;
  private systemPaused = false;
  private adInProgress = false;
  private firstFrameRendered = false;
  private bootFinished = false;
  private revivedThisRun = false;
  private doubledScoreThisRun = false;
  private completedRunsCount = 0;
  private pauseMenuOpen = false;
  private plateDesignerOpen = false;
  private plateDesignerOpenedFromPause = false;
  private elapsed = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;

  // Dramatic cinematic slow-motion camera state (3-phase Attack -> Hold -> C² Release for Clutch & Combo)
  private slowMoTimer = 0;
  private slowMoDuration = 0.845;
  private slowMoAttackDur = 0.065;
  private slowMoHoldDur = 0.26;
  private slowMoReleaseDur = 0.52;
  private slowMoCooldown = 0;
  private slowMoStrength = 0;
  private slowMoEntryStrength = 0;
  private slowMoCamStrength = 0;
  private slowMoIntensity = 1.0;
  private slowMoMaxDip = 0.68;
  private slowMoKind: 'clutch' | 'combo' = 'clutch';
  private slowMoOrbitDir = 1;
  private timeScale = 1;

  // Photo Mode free-orbit camera state
  private photoMode = false;
  private photoYaw = 0;
  private photoTargetYaw = 0;
  private photoPitch = 0.24;
  private photoTargetPitch = 0.24;
  private photoDist = 4.6;
  private photoTargetDist = 4.6;
  private photoHeightOffset = 0.15;
  private photoTargetHeightOffset = 0.15;
  private photoFov = 54;
  private photoTargetFov = 54;
  private readonly photoFocus = new THREE.Vector3(0, 1.4, 0);
  private readonly photoPointers = new Map<number, { x: number; y: number }>();
  private photoPinchStartDist = 0;
  private photoPinchBaseZoom = 4.6;

  // Dynamic camera juice state (trauma-based procedural shake + directional gust kick)
  private camShake = 0;
  private camKickX = 0;
  private camKickY = 0;
  private camRoll = 0;
  private camFovOffset = 0;
  private gameOverDelayTimer = 0;
  private pendingGameOver = false;

  // Milestone & high-score celebration tracking
  private runStartBestScore = 0;
  private runStartBestMeters = 0;
  private highScoreCelebrated = false;
  private lastCelebrated50m = 0;
  private lastCelebrated100m = 0;

  private readonly stateSnapshot: GameStateSnapshot;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      precision: 'highp',
      powerPreference: 'high-performance',
    });
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.5 : 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(
      56,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      420
    );
    this.camera.position.set(0, 2.9, 4.4);
    this.camera.lookAt(0, 1.5, -8);

    this.cameraP2 = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      420
    );
    this.cameraP2.position.set(2.8, 2.6, -4.2);
    this.cameraP2.lookAt(0, 1.4, 0.2);

    // Multisampled HDR render target so EffectComposer preserves razor-sharp MSAA edges
    // and selective bloom only catches HDR emissives/highlights without washing out white porcelain.
    const rtWidth = Math.max(1, Math.floor(window.innerWidth * pixelRatio));
    const rtHeight = Math.max(1, Math.floor(window.innerHeight * pixelRatio));
    const renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples: 4,
    });

    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloomScale = isCoarsePointer ? 0.5 : 1.0;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(window.innerWidth * bloomScale)),
        Math.max(1, Math.floor(window.innerHeight * bloomScale))
      ),
      0.18,
      0.44,
      1.55
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.polishPass = new ShaderPass(CinematicPolishShader);
    this.polishPass.uniforms.uResolution.value.set(rtWidth, rtHeight);
    this.composer.addPass(this.polishPass);

    this.input = new InputSystem(this.canvas);
    this.world = new SkylineWorld(this.scene, this.renderer, {
      onFireworkBurst: (celebratory = false) => {
        if (celebratory || this.screen === 'playing' || this.skyTheme === 'night') {
          this.audio.playFireworkPop(celebratory);
        }
      },
    });
    this.avatar = new AvatarAndPropsSystem(this.scene, this.renderer);
    this.ghost = new GhostReplaySystem(this.scene);

    this.sim = new BalanceSimulation({
      onPlateCollected: (total, isGolden, bonus, goldenMult) => {
        if (isGolden) {
          this.audio.playGoldenPlate();
          this.avatar.spawnGoldenCollectBurst();
          this.camFovOffset = -3.4;
          this.hud.showCallout(`GOLDEN PLATE! ${goldenMult}x SCORE!`, '#ffe066', 1600);
          this.hud.spawnScorePopup(`+${bonus} • ${goldenMult}x GOLD!`, '#ffe066');
        } else {
          this.audio.play('plate_stack', 0.94 + Math.min(0.45, total * 0.03));
          this.camFovOffset = Math.min(3, this.camFovOffset + 1.2);
        }
      },
      onChimeRing: (chime, _totalChimes, isSteady) => {
        this.audio.playMusicalChime(chime.noteIndex, chime.kind, isSteady);
        this.world.spawnChimeNoteBurst(chime, this.sim.nightBlend > 0.5, isSteady);
      },
      onTrickGateCleared: (gate, bonus, multBoost, matchedChallenge, onUnicycle) => {
        this.audio.playTrickGateClear(matchedChallenge, onUnicycle);
        this.audio.playCrowdCheer(matchedChallenge ? 1.25 : 0.95);
        this.world.spawnTrickGateBurst(this.sim.lateralSlip, gate.centerY, matchedChallenge ? 1.25 : 0.95);
        this.avatar.spawnClutchSparkles();
        this.camFovOffset = -3.8;
        this.addCameraShake(0.16, 0, -0.04);

        const multTag = `+${multBoost}x MULT`;
        if (onUnicycle && matchedChallenge) {
          this.hud.showCallout(`UNICYCLE RING GATE! ${multTag}!`, '#7ef9ff', 1750);
          this.hud.spawnScorePopup(`+${bonus} • ${multTag}!`, '#ffe066');
        } else if (matchedChallenge) {
          const typeTag = gate.challenge === 'flip' ? 'FLIP' : gate.challenge === 'spin' ? 'SPIN' : 'TRICK';
          this.hud.showCallout(`${typeTag} RING GATE! ${multTag}!`, '#5effb8', 1650);
          this.hud.spawnScorePopup(`+${bonus} • ${multTag}!`, '#5effb8');
        } else {
          this.hud.showCallout(`RING GATE CLEARED! ${multTag}`, '#ffe066', 1450);
          this.hud.spawnScorePopup(`+${bonus} • ${multTag}`, '#ffe066');
        }

        // Run general score/combo milestones first, then highlight Trick Gate plate pattern unlocks on top!
        this.checkRunUnlocks();
        const patternUnlocks = this.storage.recordTrickGateClear();
        if (patternUnlocks.length > 0) {
          for (const item of patternUnlocks) {
            if (!this.runUnlocks.some((x) => x.category === item.category && x.id === item.id)) {
              this.runUnlocks.push(item);
            }
            this.hud.showUnlockToast(item);
          }
          this.audio.playUnlockFanfare();
        }
        this.syncCustomizationHud();
      },
      onWindTelegraph: (dir, strength, _isSquall, isHeavyGale) => {
        this.audio.playWindTelegraph(strength, dir, Boolean(isHeavyGale));
        if (isHeavyGale) {
          this.hud.showCallout('⚡ SUPER GALE! BRACE!', '#ff6b81', 1200);
        }
      },
      onWindGustStart: () => {
        // Sound layered via onWindGustImpact for sharper punch
      },
      onWindGustImpact: (dir, strength, isReversal, isHeavyGale) => {
        this.audio.playWindImpact(strength, dir, Boolean(isHeavyGale));
        this.avatar.spawnWindImpactBurst(dir, strength * (isHeavyGale ? 1.35 : 1), this.sim.stormMode || this.sim.rainIntensity > 0.5);
        const shakeAmt = Math.min(isHeavyGale ? 0.56 : 0.44, (isHeavyGale ? 0.24 : 0.14) + strength * (this.sim.stormMode ? 0.11 : 0.075));
        this.addCameraShake(shakeAmt, dir * Math.min(0.22, (isHeavyGale ? 0.09 : 0.05) + strength * 0.04), isHeavyGale ? -0.05 : 0);
        if (isHeavyGale) {
          this.hud.showCallout('⚡ SUPER GALE!', '#ff6b81', 1250);
        } else if (isReversal) {
          this.hud.showCallout('SQUALL SHIFT!', '#8ce0ff', 1000);
        }
      },
      onHeavyStormGustSurvived: (bonus) => {
        this.audio.play('clutch_save', 1.12);
        this.avatar.spawnClutchSparkles();
        this.hud.spawnScorePopup(`SUPER GALE SURVIVED! +${bonus}`, '#7effbe');
      },
      onBirdLand: (xOffset, distZ) => {
        this.audio.playBirdChirpSpatial(xOffset, distZ, 0.95 + Math.random() * 0.15);
      },
      onBirdJostle: (impulse, xOffset) => {
        this.audio.playBirdChirpSpatial(xOffset, 1.5, 1.25);
        this.addCameraShake(0.20, Math.sign(impulse) * 0.06, 0);
      },
      onSwoopBirdWarn: (startSide, _gustDir, distZ) => {
        this.audio.playSwoopBirdWarning(startSide, distZ);
      },
      onSwoopBirdGust: (gustDir, strength, mitigated, jumpedOver, startSide, distZ) => {
        this.audio.playSwoopBirdWhoosh(strength, startSide, distZ);
        this.avatar.spawnSwoopGustBurst(gustDir, strength, this.sim.nightBlend > 0.5);
        if (!mitigated) {
          this.addCameraShake(0.28, gustDir * 0.11, -0.03);
          this.hud.showCallout('SWOOP GUST!', '#ffb347', 1000);
        } else if (!jumpedOver) {
          this.addCameraShake(0.14, gustDir * 0.04, 0);
        }
      },
      onSwoopBirdDodge: (bonus, method, comboCount) => {
        this.audio.playLanternDodge();
        const tag = comboCount >= 2 ? ` • ${comboCount}x CHAIN!` : '';
        this.hud.spawnScorePopup(
          method === 'jump' ? `SWOOP VAULT! +${bonus}${tag}` : `GUST BRACE! +${bonus}${tag}`,
          method === 'jump' ? '#7effbe' : '#ffe066'
        );
      },
      onBirdVault: (bonus, comboCount) => {
        this.audio.playLanternDodge();
        const tag = comboCount >= 2 ? ` • ${comboCount}x CHAIN!` : '';
        this.hud.spawnScorePopup(`BIRD VAULT! +${bonus}${tag}`, '#7effbe');
      },
      onOneFootTick: (bonus, comboCount, mult) => {
        this.audio.playOneFootTick(comboCount);
        const multStr = mult.toFixed(1).replace(/\.0$/, '');
        this.hud.spawnScorePopup(`ONE-FOOT POSE! +${bonus} (${multStr}x)`, '#ff88e8');
      },
      onTrickChained: (_trickName, _bonus, comboCount) => {
        if (comboCount >= 3) {
          const intensity = Math.min(1.22, 0.90 + (comboCount - 3) * 0.11);
          this.triggerSlowMo('combo', false, intensity);
          if (comboCount === 3 || comboCount % 2 === 1) {
            this.world.triggerConfettiAndFireworks(
              this.sim.lateralSlip,
              2.05 + this.sim.jumpY,
              Math.min(1.25, 0.95 + (comboCount - 3) * 0.1),
              3.8
            );
          }
        }
      },
      onTrickComboBanked: (totalBonus, comboCount, maxMult) => {
        this.audio.playComboBank(comboCount);
        this.audio.playCrowdCheer(Math.min(1.5, 0.8 + comboCount * 0.14));
        this.avatar.spawnClutchSparkles();
        const multStr = maxMult.toFixed(1).replace(/\.0$/, '');
        this.hud.showCallout(`${comboCount}-TRICK COMBO (${multStr}x)! +${totalBonus}`, '#ff9ef0', 1650);
        if (comboCount >= 3) {
          this.world.triggerConfettiAndFireworks(
            this.sim.lateralSlip,
            2.1 + this.sim.jumpY,
            Math.min(1.35, 1.0 + (comboCount - 3) * 0.12),
            5.2
          );
          this.audio.playCelebrationFanfare();
          this.triggerSlowMo('combo', false, Math.min(1.18, 0.88 + (comboCount - 3) * 0.08));
        }
        this.checkRunUnlocks();
      },
      onJump: () => {
        this.audio.playJump();
        this.camFovOffset = Math.min(3.5, this.camFovOffset + 1.6);
      },
      onCoopSyncJump: (bonus) => {
        this.audio.play('clutch_save', 1.15);
        this.avatar.spawnClutchSparkles();
        this.hud.spawnScorePopup(`SYNCED JUMP! +${bonus}`, '#4effb8');
      },
      onFlipStart: (flipCount, onUnicycle) => {
        this.audio.playFlip();
        if (onUnicycle) {
          // Dramatic mid-air zoom-in and slow-motion framing for Unicycle Aerial Flips!
          this.camFovOffset = -6.2;
          this.triggerSlowMo('combo', true, 1.08);
          this.hud.spawnScorePopup(flipCount > 1 ? 'UNICYCLE DOUBLE FLIP!' : 'UNICYCLE 360° FLIP!', '#7ef9ff');
        } else {
          this.camFovOffset = Math.min(4.5, this.camFovOffset + 2.2);
          this.hud.spawnScorePopup(flipCount > 1 ? 'DOUBLE FLIP!' : '360° FLIP!', '#7ef9ff');
        }
      },
      onSpinStart: (spinCount, _spinDir, onUnicycle) => {
        this.audio.playSpin(onUnicycle);
        if (onUnicycle) {
          // Dramatic mid-air zoom-in and slow-motion framing for Unicycle Aerial Spins!
          this.camFovOffset = -6.8;
          this.triggerSlowMo('combo', true, 1.12);
          this.hud.spawnScorePopup(spinCount > 1 ? 'UNICYCLE 720° SPIN!' : 'UNICYCLE 360° SPIN!', '#ff88e8');
        } else {
          this.camFovOffset = -4.2;
          this.hud.spawnScorePopup(spinCount > 1 ? '720° DOUBLE SPIN!' : '360° SPIN!', '#ff88e8');
        }
      },
      onLanternJump: (bonus, withFlip) => {
        this.audio.playLanternDodge();
        this.hud.spawnScorePopup(
          withFlip ? `FLIP VAULT! +${bonus}` : `LANTERN VAULT! +${bonus}`,
          '#ffe066'
        );
      },
      onJumpLand: (
        didFlip,
        impactSpeed,
        clearedLantern,
        flipBonus,
        flipCombo,
        landedOneFoot,
        didSpin = false,
        _spinCount = 0,
        onUnicycle = false,
        obstacleCleared = false,
        trickMultBoost = 0
      ) => {
        const didAerialTrick = didFlip || didSpin;
        this.audio.playLanding(didAerialTrick);
        this.avatar.spawnTrickLandingBurst(didAerialTrick, this.sim.nightBlend > 0.5);
        const landShake = Math.min(0.28, (impactSpeed / 10) * 0.16 + (didAerialTrick ? 0.08 : 0));
        this.addCameraShake(landShake, 0, -0.09);
        if (didAerialTrick || clearedLantern || obstacleCleared) {
          const cheerIntensity = Math.min(1.55, 0.85 + flipCombo * 0.16 + (obstacleCleared ? 0.3 : 0));
          this.audio.playCrowdCheer(cheerIntensity);
        }
        if (didAerialTrick && (landedOneFoot || flipCombo >= 2 || clearedLantern || (onUnicycle && obstacleCleared))) {
          const intensity = Math.min(1.18, 0.9 + Math.max(0, flipCombo - 1) * 0.1 + (obstacleCleared ? 0.12 : 0));
          if (!onUnicycle) {
            this.triggerSlowMo('combo', false, intensity);
          }
          this.world.triggerConfettiAndFireworks(
            this.sim.lateralSlip,
            2.0,
            Math.min(1.25, 0.95 + Math.max(0, flipCombo - 1) * 0.12),
            4.2
          );
        }
        if (didAerialTrick && flipBonus > 0) {
          this.camFovOffset = -2.8;
          const multStr = this.sim.trickComboMultiplier.toFixed(1).replace(/\.0$/, '');
          const multTag = trickMultBoost > 0 ? ` • x${multStr}!` : flipCombo >= 2 ? ` • ${flipCombo}x COMBO!` : '';
          if (onUnicycle && didFlip && didSpin) {
            this.hud.showCallout(`UNICYCLE FLIP + SPIN x${multStr}! +${flipBonus}`, '#ff9ef0', 1650);
            this.hud.spawnScorePopup(`FLIP + SPIN +${flipBonus}!`, '#ffe066');
          } else if (onUnicycle && didSpin) {
            this.hud.showCallout(`360° SPIN x${multStr}! +${flipBonus}`, '#ff88e8', 1500);
            this.hud.spawnScorePopup(`UNICYCLE SPIN +${flipBonus}!`, '#ff88e8');
          } else if (onUnicycle && didFlip) {
            this.hud.showCallout(`UNICYCLE FLIP +${flipBonus}!`, '#7ef9ff', 1500);
            this.hud.spawnScorePopup(`UNICYCLE FLIP +${flipBonus}${multTag}`, '#7ef9ff');
          } else if (didSpin) {
            this.hud.spawnScorePopup(`360° SPIN! +${flipBonus}${multTag}`, '#ff88e8');
          } else {
            this.hud.spawnScorePopup(
              clearedLantern
                ? `ACROBATIC VAULT! +${flipBonus}${multTag}`
                : `ACROBATIC FLIP! +${flipBonus}${multTag}`,
              '#7ef9ff'
            );
            if (clearedLantern) {
              this.hud.showCallout('SKYLINE STUNT!', '#7ef9ff', 1250);
            }
          }
        } else if (flipBonus > 0 && this.sim.trickComboCount >= 2) {
          this.hud.spawnScorePopup(`${this.sim.trickComboLastName}! +${flipBonus}`, '#ffe066');
        }
        this.checkRunUnlocks();
      },
      onDangerRattle: (tiltDir, intensity) => {
        this.audio.playDishRattle(intensity);
        this.avatar.spawnDangerRattleParticles(tiltDir, intensity);
      },
      onLanternHit: (impulse, knockedPlate) => {
        this.audio.playLanternHit();
        if (knockedPlate) {
          this.audio.play('dish_shatter', 1.25);
          this.avatar.knockTopPlate(impulse);
          this.hud.showCallout('LANTERN CLIP! -1 PLATE', '#ff7b7b', 1200);
        } else {
          this.hud.showCallout('LANTERN JOLT!', '#ffb347', 1100);
        }
        this.addCameraShake(0.36, Math.sign(impulse) * 0.12, -0.05);
      },
      onLanternDodge: (bonus) => {
        this.audio.playLanternDodge();
        this.camFovOffset = Math.max(-2.2, this.camFovOffset - 1.4);
        this.hud.showCallout(`STUNT DODGE! +${bonus}`, '#7ef9ff', 1000);
        this.checkRunUnlocks();
      },
      onNarrowRailEnter: () => {
        this.audio.playNarrowRailCue();
        this.hud.showCallout('NARROW RAIL! +20% SCORE', '#ffcf56', 1350);
      },
      onNarrowRailClear: (bonus, trickStreak) => {
        const cheerIntensity = Math.min(1.5, 0.9 + trickStreak * 0.1);
        this.audio.playCrowdCheer(cheerIntensity);
        this.avatar.spawnClutchSparkles();
        this.hud.spawnScorePopup(`RAIL CLEARED! +${bonus}`, '#ffe066');
        this.checkRunUnlocks();
      },
      onCheckpointReached: (cp, bonus, bankedScore) => {
        this.audio.playCheckpointRest();
        this.audio.playCelebrationFanfare();
        this.audio.playCrowdCheer(1.05);
        this.world.triggerCelebrationShow(6.5, 1.15, this.sim.lateralSlip, 2.05);
        this.avatar.spawnLevelUpBurst(this.sim.nightBlend > 0.5);
        this.hud.spawnScorePopup(`SCORE BANKED! +${bonus}`, '#7effbe');
        this.hud.setCheckpointBanner(true, 1, cp.index, bankedScore, bonus);
        this.checkRunUnlocks();
      },
      onCheckpointResumed: () => {
        this.audio.play('ui_click', 1.15);
        this.hud.setCheckpointBanner(false);
        this.hud.showCallout('BACK ON THE WIRE!', '#ffe066', 1100);
      },
      onLevelUp: (levelDef) => {
        this.audio.playLevelUp();
        this.avatar.spawnLevelUpBurst(this.sim.nightBlend > 0.5);
        this.camFovOffset = -3.2;
        if (levelDef.level % 5 === 0) {
          this.audio.playCelebrationFanfare();
          this.world.triggerCelebrationShow(7.5, 1.25);
        }
        this.hud.showCallout(`LEVEL ${levelDef.level} • ${levelDef.name.toUpperCase()}`, '#ffe66d', 1800);
        this.checkRunUnlocks();
      },
      onClutchSave: (bonus, peakRatio) => {
        this.audio.play('clutch_save');
        this.avatar.spawnClutchSparkles();
        this.camFovOffset = -4.6;
        if (peakRatio >= 0.72) {
          const intensity = Math.min(1.22, 0.88 + (peakRatio - 0.72) * 1.4);
          this.triggerSlowMo('clutch', false, intensity);
          this.hud.showCallout(`CLUTCH SAVE! +${bonus}`, '#ffe66d', 1650);
        } else {
          this.hud.showCallout(`WILD RECOVERY! +${bonus}`, '#ffe66d', 1500);
        }
        this.checkRunUnlocks();
      },
      onLightningFlash: (intensity, boltSide, distanceRatio) => {
        this.world.triggerLightningBolt(boltSide, intensity);
        this.audio.playDynamicThunder(intensity, boltSide, distanceRatio);
        this.addCameraShake(0.24 * intensity, boltSide * 0.04, -0.05 * intensity);
      },
      onPhaseChange: (phase: ProgressionPhase) => {
        if (phase === 'unicycle') {
          this.audio.play('milestone');
          this.hud.showCallout('UNICYCLE MODE! TAP W / ⬆ TO PEDAL!', '#ff9f43', 2100);
          this.avatar.spawnClutchSparkles();
        }
      },
      onPedalPump: (cadence) => {
        this.audio.playPedalPump(cadence);
      },
      onFail: (tiltDir) => {
        this.handleFail(tiltDir);
      },
    });

    this.hud = new HudSystem({
      onStart: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.startRun();
      },
      onRetry: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        void this.handleRetryFromUi();
      },
      onReturnTitle: () => {
        this.audio.play('ui_click');
        void this.handleReturnTitleFromUi();
      },
      onReviveWithAd: () => {
        void this.handleReviveWithAd();
      },
      onDoubleScoreWithAd: () => {
        void this.handleDoubleScoreWithAd();
      },
      onSelectVariant: (id) => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setVariant(id);
      },
      onSelectHat: (id) => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setHat(id);
      },
      onSelectTray: (id) => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setTray(id);
      },
      onUpdateCustomPlate: (cfg) => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click', 1.12);
        this.setCustomPlate(cfg);
      },
      onPlateDesignerToggle: (open) => {
        this.plateDesignerOpen = open;
        if (open) {
          if (this.screen === 'playing' && !this.sim.failed) {
            this.input.setEnabled(false);
          }
          this.audio.unlockAndStartMusic();
          this.audio.play('ui_click', 1.08);
        } else {
          if (this.plateDesignerOpenedFromPause && this.screen === 'playing' && !this.sim.failed) {
            this.plateDesignerOpenedFromPause = false;
            this.openPauseMenu();
          } else if (this.screen === 'playing' && !this.sim.failed && !this.pauseMenuOpen && !this.photoMode) {
            this.input.setEnabled(true);
          }
        }
        this.syncSnapshot();
      },
      onToggleStorm: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setStormMode(!this.stormMode);
      },
      onToggleUnicycle: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setUnicycleMode(!this.unicycleStart);
      },
      onToggleNight: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setSkyTheme(this.skyTheme === 'night' ? 'sunset' : 'night');
      },
      onToggleCoop: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setCoopMode(!this.coopMode);
      },
      onToggleDaily: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.setDailyMode(!this.dailyMode);
      },
      onCycleGhostMode: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.cycleGhostMode();
      },
      onOpenDailyLeaderboard: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        const best = this.storage.getDailyRecord(this.dailyConfig.dateKey);
        const board = buildDailyLeaderboard(this.dailyConfig.dateKey, best);
        this.hud.showDailyLeaderboardModal(this.dailyConfig, board);
      },
      onToggleMute: () => {
        const nextUserMuted = !this.audio.isUserMuted();
        this.audio.setMuted(nextUserMuted);
        this.hud.setMuted(this.audio.isMuted());
        this.storage.save({ muted: nextUserMuted });
      },
      onJumpPress: () => {
        this.audio.unlockAndStartMusic();
        if (this.sim.checkpointResting) {
          this.sim.continueFromCheckpoint(true);
        } else {
          this.input.queueJump();
        }
      },
      onSpinPress: () => {
        this.audio.unlockAndStartMusic();
        this.input.queueSpin(1);
      },
      onPedalPress: () => {
        this.audio.unlockAndStartMusic();
        this.input.queuePedalPump();
        this.input.setPedalTouchHeld(true);
      },
      onPedalHoldEnd: () => {
        this.input.setPedalTouchHeld(false);
      },
      onOneFootHoldStart: () => {
        this.audio.unlockAndStartMusic();
        this.input.setOneFootTouchHeld(true);
      },
      onOneFootHoldEnd: () => {
        this.input.setOneFootTouchHeld(false);
      },
      onContinueCheckpoint: () => {
        this.audio.unlockAndStartMusic();
        this.sim.continueFromCheckpoint(true);
      },
      onOpenPauseMenu: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click');
        this.openPauseMenu();
      },
      onResumeFromPause: () => {
        this.audio.play('ui_click', 1.06);
        this.closePauseMenu();
      },
      onPauseOpenPlateDesigner: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click', 1.1);
        this.plateDesignerOpenedFromPause = true;
        this.pauseMenuOpen = false;
        this.hud.setPauseMenuVisible(false);
        this.hud.setPlateDesignerVisible(true);
      },
      onEnterPhotoMode: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click', 1.1);
        this.enterPhotoMode();
      },
      onExitPhotoMode: () => {
        this.audio.play('ui_click', 0.95);
        this.exitPhotoMode();
      },
      onSnapPhoto: () => {
        this.snapPhoto();
      },
      onSelectPhotoPreset: (preset) => {
        this.audio.play('ui_click', 1.18);
        this.applyPhotoPreset(preset);
      },
      onPhotoHeightChange: (height) => {
        this.photoTargetHeightOffset = Math.max(-0.8, Math.min(2.2, height));
      },
      onPhotoZoomChange: (distance) => {
        this.photoTargetDist = Math.max(1.8, Math.min(13.5, distance));
      },
      onEnterVrSpectator: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click', 1.12);
        this.enterVrSpectator(true);
      },
      onExitVrSpectator: () => {
        this.audio.play('ui_click', 0.95);
        this.exitVrSpectator();
      },
      onSelectVrVantage: (vantage) => {
        this.audio.play('ui_click', 1.15);
        this.vrSpectator.setVantage(vantage);
        this.hud.setVrVantage(vantage);
        this.syncSnapshot();
      },
      onToggleVrAutoBalance: () => {
        this.audio.play('ui_click', 1.05);
        const next = !this.vrSpectator.isAutoBalanceEnabled();
        this.vrSpectator.setAutoBalance(next);
        this.hud.setVrAutoBalance(next);
        this.syncSnapshot();
      },
      onToggleVrGyro: () => {
        this.audio.play('ui_click', 1.08);
        void this.vrSpectator.toggleGyro().then(() => this.syncSnapshot());
      },
      onRequestWebXr: () => {
        this.audio.unlockAndStartMusic();
        this.audio.play('ui_click', 1.15);
        if (this.vrSpectator.isXrPresenting()) {
          void this.vrSpectator.endWebXrSession();
        } else {
          void this.vrSpectator.requestWebXrSession();
        }
      },
      onRecenterVrLook: () => {
        this.audio.play('ui_click', 1.05);
        this.vrSpectator.recenterLook();
        this.syncSnapshot();
      },
      onTriggerVrShow: () => {
        this.audio.unlockAndStartMusic();
        this.world.triggerCelebrationShow(8.5, 1.35);
        this.audio.playCelebrationFanfare();
        this.syncSnapshot();
      },
    });

    this.vrSpectator = new VrSpectatorSystem(
      this.scene,
      this.renderer,
      this.camera,
      this.hud.getVrDragLayer(),
      {
        onXrSupportChange: (supported) => {
          const presenting = this.vrSpectator ? this.vrSpectator.isXrPresenting() : false;
          this.hud.setVrXrState(supported, presenting);
        },
        onXrPresentingChange: (presenting) => {
          this.hud.setVrXrState(this.vrSpectator.isXrSupported(), presenting);
          if (this.stateSnapshot) this.syncSnapshot();
        },
        onGyroChange: (supported, enabled) => {
          this.hud.setVrGyroState(supported, enabled);
          if (this.stateSnapshot) this.syncSnapshot();
        },
      }
    );
    this.hud.setVrGyroState(this.vrSpectator.isGyroSupported(), this.vrSpectator.isGyroEnabled());
    this.hud.setVrXrState(this.vrSpectator.isXrSupported(), this.vrSpectator.isXrPresenting());

    this.stateSnapshot = this.buildSnapshot();
    this.timer.connect(document);
    ytPlayables.installHealthHooks();
    this.bindPlayablesLifecycle();
    this.registerWindowHandle();
    this.bindEvents();
    void this.boot();
  }

  private bindPlayablesLifecycle(): void {
    ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
      this.audio.setSystemAudioEnabled(isAudioEnabled);
      this.hud.setMuted(this.audio.isMuted());
    });

    ytPlayables.onPause(() => {
      this.systemPaused = true;
      this.paused = true;
      this.audio.suspendForPause();
      if (this.screen === 'playing' && !this.sim.failed && !this.pauseMenuOpen) {
        this.openPauseMenu();
      }
      void this.storage.flush();
    });

    ytPlayables.onResume(() => {
      this.systemPaused = false;
      if (!this.adInProgress) {
        this.paused = false;
      }
      this.timer.reset();
      this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
      this.audio.resumeFromPause();
      this.hud.setMuted(this.audio.isMuted());
    });
  }

  private async showInterstitialAdSafe(): Promise<void> {
    if (this.adInProgress) return;
    this.adInProgress = true;
    this.paused = true;
    this.audio.suspendForPause();
    this.input.setEnabled(false);
    try {
      await ytPlayables.requestInterstitialAd();
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      if (!this.systemPaused) {
        this.paused = false;
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMuted(this.audio.isMuted());
      }
    }
  }

  private async handleRetryFromUi(): Promise<void> {
    if (this.adInProgress) return;
    if (this.screen === 'gameover' && this.sim.runTime >= 10) {
      await this.showInterstitialAdSafe();
    }
    this.startRun();
  }

  private async handleReturnTitleFromUi(): Promise<void> {
    if (this.adInProgress) return;
    if (this.screen === 'gameover' && this.sim.runTime >= 10) {
      await this.showInterstitialAdSafe();
    }
    this.returnToTitle();
  }

  private async handleReviveWithAd(): Promise<void> {
    if (this.adInProgress || this.revivedThisRun || this.screen !== 'gameover' || this.coopMode) {
      return;
    }
    this.adInProgress = true;
    this.hud.setAdButtonsBusy(true);
    this.paused = true;
    this.audio.suspendForPause();
    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.REVIVE_RUN);
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      if (!this.systemPaused) {
        this.paused = false;
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMuted(this.audio.isMuted());
      }
      this.hud.setAdButtonsBusy(false);
    }

    if (earned) {
      this.revivedThisRun = true;
      this.screen = 'playing';
      this.pendingGameOver = false;
      this.gameOverDelayTimer = 0;
      this.sim.reviveFromFail();
      this.avatar.reviveForRun(this.sim.plates);
      this.hud.setScreen('playing');
      this.input.setUnicycleMode(this.sim.unicycleMode && !this.coopMode);
      this.input.setEnabled(true);
      this.audio.unlockAndStartMusic();
      this.audio.play('clutch_save', 1.1);
      this.hud.showCallout(getUiStrings().reviveCallout, '#7effbe', 1800);
      this.syncSnapshot();
    } else {
      this.hud.showGameOverAdStatus(getUiStrings().adUnavailable);
      this.hud.showCallout(getUiStrings().adUnavailable, '#ffb347', 1600);
    }
  }

  private async handleDoubleScoreWithAd(): Promise<void> {
    if (this.adInProgress || this.doubledScoreThisRun || this.screen !== 'gameover') {
      return;
    }
    const oldScore = Math.floor(this.sim.score);
    if (oldScore <= 0) return;

    this.adInProgress = true;
    this.hud.setAdButtonsBusy(true);
    this.paused = true;
    this.audio.suspendForPause();
    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.DOUBLE_SCORE);
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      if (!this.systemPaused) {
        this.paused = false;
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMuted(this.audio.isMuted());
      }
      this.hud.setAdButtonsBusy(false);
    }

    if (earned) {
      this.doubledScoreThisRun = true;
      const newScore = oldScore * 2;
      this.sim.score = newScore;
      const unlocks = this.storage.applyDoubleScoreBonus(
        this.sim.meters,
        oldScore,
        newScore,
        this.dailyMode ? this.dailyConfig.dateKey : undefined
      );
      void ytPlayables.sendScore(newScore);
      const data = this.storage.getData();
      this.hud.updateGameOverScoreDisplay(newScore, data.bestScore, data.bestLevel, data.bestMeters);
      this.hud.hideDoubleScoreAdButton();
      if (unlocks.length > 0) {
        for (const u of unlocks) {
          this.hud.showUnlockToast(u);
        }
        this.syncCustomizationHud();
      }
      this.audio.playCelebrationFanfare();
      this.hud.showGameOverAdStatus(getUiStrings().doubleScoreCallout);
      this.hud.showCallout(getUiStrings().doubleScoreCallout, '#ffe066', 1800);
      this.syncSnapshot();
    } else {
      this.hud.showGameOverAdStatus(getUiStrings().adUnavailable);
      this.hud.showCallout(getUiStrings().adUnavailable, '#ffb347', 1600);
    }
  }

  private addCameraShake(trauma: number, kickX = 0, kickY = 0): void {
    this.camShake = Math.min(0.85, Math.max(this.camShake, trauma));
    this.camKickX = Math.max(-0.24, Math.min(0.24, this.camKickX + kickX));
    this.camKickY = Math.max(-0.20, Math.min(0.20, this.camKickY + kickY));
  }

  public triggerSlowMo(kind: 'clutch' | 'combo' = 'clutch', force = false, intensity = 1.0): void {
    const canOverrideComboWithClutch =
      kind === 'clutch' && this.slowMoKind === 'combo' && this.slowMoTimer > 0 && !this.sim.failed;
    if (
      !force &&
      !canOverrideComboWithClutch &&
      (this.slowMoCooldown > 0 || this.sim.failed || this.screen !== 'playing')
    ) {
      return;
    }
    const clampedIntensity = Math.max(0.78, Math.min(1.22, intensity));
    if (kind === 'clutch') {
      // Clutch Save: snappy 65ms dip into ~0.28x-0.34x, punchy 260ms peak hold, smooth 520ms C² ease-out (0.845s total)
      this.slowMoAttackDur = 0.065;
      this.slowMoHoldDur = 0.26;
      this.slowMoReleaseDur = 0.52;
      this.slowMoDuration = this.slowMoAttackDur + this.slowMoHoldDur + this.slowMoReleaseDur;
      this.slowMoCooldown = 2.0;
      this.slowMoMaxDip = 0.68;
    } else {
      // Trick Combo: crisp 60ms dip into ~0.39x-0.43x, 190ms hold, smooth 440ms C² ease-out (0.69s total)
      this.slowMoAttackDur = 0.06;
      this.slowMoHoldDur = 0.19;
      this.slowMoReleaseDur = 0.44;
      this.slowMoDuration = this.slowMoAttackDur + this.slowMoHoldDur + this.slowMoReleaseDur;
      this.slowMoCooldown = 1.75;
      this.slowMoMaxDip = 0.58;
    }
    this.slowMoEntryStrength = canOverrideComboWithClutch ? this.slowMoStrength : 0;
    this.slowMoTimer = this.slowMoDuration;
    this.slowMoKind = kind;
    this.slowMoIntensity = clampedIntensity;
    this.slowMoOrbitDir = Math.sign(this.sim.tiltAngle) || (kind === 'clutch' ? 1 : -1);
    this.audio.playSlowMoCue(kind);
    this.syncSnapshot();
  }

  private cycleGhostMode(): void {
    const idx = GHOST_MODE_ORDER.indexOf(this.ghostMode);
    const next = GHOST_MODE_ORDER[(idx + 1) % GHOST_MODE_ORDER.length];
    this.setGhostMode(next);
  }

  public setGhostMode(mode: GhostModeId): void {
    this.ghostMode = mode;
    const saved = this.storage.getData();
    this.storage.save({ ghostMode: mode });
    this.hud.setGhostModeToggle(
      mode,
      Boolean(saved.personalBestGhost),
      saved.personalBestGhost?.targetMeters ?? saved.bestMeters
    );
    this.syncSnapshot();
  }

  private checkRunUnlocks(): void {
    const newly = this.storage.checkMilestones(
      this.sim.meters,
      this.sim.score,
      this.sim.maxFlipCombo,
      this.sim.maxTrickStreak
    );
    if (newly.length > 0) {
      for (const item of newly) {
        if (!this.runUnlocks.some((x) => x.category === item.category && x.id === item.id)) {
          this.runUnlocks.push(item);
        }
        this.hud.showUnlockToast(item);
      }
      this.audio.playUnlockFanfare();
      this.syncCustomizationHud();
    }
  }

  private syncCustomizationHud(): void {
    const saved = this.storage.getData();
    this.hud.setCustomizationState({
      variant: this.selectedVariant,
      hat: this.selectedHat,
      tray: this.selectedTray,
      unlockedVariants: saved.unlockedVariants,
      unlockedHats: saved.unlockedHats,
      unlockedTrays: saved.unlockedTrays,
      unlockedPlatePatterns: saved.unlockedPlatePatterns,
      bestMeters: saved.bestMeters,
      bestScore: saved.bestScore,
      bestFlipCombo: saved.bestFlipCombo,
      bestTrickStreak: saved.bestTrickStreak,
      totalTrickGatesCleared: saved.totalTrickGatesCleared,
      dailyChallengesCompleted: saved.dailyChallengesCompleted,
    });
    this.hud.setCustomPlateConfig(this.customPlate);
    this.hud.setGhostModeToggle(
      this.ghostMode,
      Boolean(saved.personalBestGhost),
      saved.personalBestGhost?.targetMeters ?? saved.bestMeters
    );
  }

  private syncModeHud(): void {
    this.hud.setModeToggles(
      this.stormMode,
      this.unicycleStart,
      this.skyTheme,
      this.coopMode,
      this.dailyMode,
      this.dailyConfig
    );
  }

  private async boot(): Promise<void> {
    this.hud.setScreen('title');
    this.syncModeHud();
    this.syncCustomizationHud();
    this.sim.reset({
      stormMode: this.stormMode,
      unicycleStart: this.unicycleStart,
      skyTheme: this.skyTheme,
      coopMode: this.coopMode,
      dailyChallenge: this.dailyMode ? this.dailyConfig : null,
    });

    this.renderer.setAnimationLoop(this.animate);

    const storagePromise = this.storage.load().then((saved) => {
      this.selectedVariant = saved.selectedVariant;
      this.selectedHat = saved.selectedHat;
      this.selectedTray = saved.selectedTray;
      this.customPlate = { ...saved.customPlate };
      this.ghostMode = saved.ghostMode;
      if (this.screen === 'title' && !this.userToggledMode) {
        this.stormMode = saved.stormMode;
        this.unicycleStart = saved.unicycleStart;
        this.skyTheme = saved.skyTheme;
        this.sim.reset({
          stormMode: this.stormMode,
          unicycleStart: this.unicycleStart,
          skyTheme: this.skyTheme,
          coopMode: this.coopMode,
          dailyChallenge: this.dailyMode ? this.dailyConfig : null,
        });
      }
      this.audio.init(saved.muted, ytPlayables.isAudioEnabled());
      this.hud.setMuted(this.audio.isMuted());
      this.syncCustomizationHud();
      this.syncModeHud();
      this.avatar.applyVariant(this.selectedVariant);
      this.avatar.applyHat(this.selectedHat);
      this.avatar.applyTray(this.selectedTray);
      this.avatar.applyCustomPlate(this.customPlate);
    });

    const assetsPromise = this.avatar.loadAssets().then(() => {
      const { chefTemplate, plateTemplate } = this.avatar.getGhostTemplates();
      if (chefTemplate && plateTemplate) {
        this.ghost.initFromTemplates(chefTemplate, plateTemplate);
      }
      this.avatar.applyVariant(this.selectedVariant);
      this.avatar.applyHat(this.selectedHat);
      this.avatar.applyTray(this.selectedTray);
      this.avatar.applyCustomPlate(this.customPlate);
    });

    // Do not block gameReady() on getLanguage(); apply localization as soon as it resolves
    void ytPlayables.getLanguage().then((tag) => {
      setActiveLocale(tag);
      this.hud.applyLocalization();
    });

    await Promise.all([storagePromise, assetsPromise]).catch(() => {
      ytPlayables.logWarning();
    });
    this.bootFinished = true;
    if (this.firstFrameRendered) {
      ytPlayables.notifyGameReady();
      this.audio.preloadAll();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.onResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.paused = true;
      ytPlayables.logWarning();
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (!this.systemPaused && !this.adInProgress) {
        this.paused = false;
      }
    });
    window.addEventListener('keydown', (e) => {
      if (this.adInProgress || this.systemPaused) return;
      if (this.hud.isDailyLeaderboardOpen()) {
        if (e.code === 'Escape') {
          this.hud.setDailyLeaderboardVisible(false);
        }
        return;
      }
      if (this.hud.isPlateDesignerOpen()) {
        if (e.code === 'Escape') {
          this.hud.setPlateDesignerVisible(false);
        }
        return;
      }
      if (this.pauseMenuOpen) {
        if (e.code === 'Escape') {
          this.closePauseMenu();
        }
        return;
      }
      if (this.vrSpectator.isActive()) {
        if (e.code === 'KeyV' || e.code === 'Escape') {
          if (e.code !== 'Escape') e.preventDefault();
          this.exitVrSpectator();
        }
        return;
      }
      if (this.photoMode) {
        if (e.code === 'KeyP' || e.code === 'KeyC' || e.code === 'Escape') {
          if (e.code !== 'Escape') e.preventDefault();
          this.exitPhotoMode();
        }
        return;
      }
      if (e.code === 'Escape' && this.screen === 'playing' && !this.sim.failed) {
        this.openPauseMenu();
        return;
      }
      if (e.code === 'KeyV' && (this.screen === 'title' || (this.screen === 'playing' && !this.sim.failed))) {
        e.preventDefault();
        this.audio.unlockAndStartMusic();
        this.enterVrSpectator(false);
        return;
      }
      if (this.screen === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
        this.audio.unlockAndStartMusic();
        this.startRun();
      } else if (this.screen === 'gameover' && (e.code === 'Space' || e.code === 'Enter')) {
        void this.handleRetryFromUi();
      } else if (
        this.screen === 'playing' &&
        !this.sim.failed &&
        (e.code === 'KeyP' || e.code === 'KeyC')
      ) {
        e.preventDefault();
        this.audio.unlockAndStartMusic();
        this.enterPhotoMode();
      } else if (
        this.screen === 'playing' &&
        this.sim.checkpointResting &&
        (e.code === 'Space' || e.code === 'Enter')
      ) {
        this.sim.continueFromCheckpoint(false);
      }
    });

    // Photo Mode pointer orbit, vertical pan (right/shift-drag or 2-finger pan), and wheel/pinch zoom
    const dragLayer = this.hud.getPhotoDragLayer();
    dragLayer.addEventListener('contextmenu', (e) => e.preventDefault());
    dragLayer.addEventListener('pointerdown', (e) => {
      if (!this.photoMode) return;
      dragLayer.setPointerCapture(e.pointerId);
      this.photoPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.photoPointers.size === 2) {
        const pts = Array.from(this.photoPointers.values());
        this.photoPinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.photoPinchBaseZoom = this.photoTargetDist;
      }
    });
    dragLayer.addEventListener('pointermove', (e) => {
      if (!this.photoMode) return;
      const prev = this.photoPointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.photoPointers.size === 2) {
        const pts = Array.from(this.photoPointers.values());
        const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.photoPinchStartDist > 10) {
          const scale = this.photoPinchStartDist / Math.max(10, curDist);
          this.photoTargetDist = Math.max(1.8, Math.min(13.5, this.photoPinchBaseZoom * scale));
          this.hud.syncPhotoSliders(this.photoTargetHeightOffset, this.photoTargetDist);
        }
        return;
      }

      if (e.buttons === 2 || e.shiftKey) {
        this.photoTargetHeightOffset = Math.max(
          -0.8,
          Math.min(2.2, this.photoTargetHeightOffset + dy * 0.008)
        );
        this.hud.syncPhotoSliders(this.photoTargetHeightOffset, this.photoTargetDist);
      } else {
        this.photoTargetYaw -= dx * 0.0085;
        this.photoTargetPitch = Math.max(-0.42, Math.min(1.28, this.photoTargetPitch + dy * 0.007));
      }
    });
    const endPhotoPointer = (e: PointerEvent) => {
      this.photoPointers.delete(e.pointerId);
      if (this.photoPointers.size < 2) {
        this.photoPinchStartDist = 0;
      }
    };
    dragLayer.addEventListener('pointerup', endPhotoPointer);
    dragLayer.addEventListener('pointercancel', endPhotoPointer);
    dragLayer.addEventListener(
      'wheel',
      (e) => {
        if (!this.photoMode) return;
        e.preventDefault();
        this.photoTargetDist = Math.max(1.8, Math.min(13.5, this.photoTargetDist + e.deltaY * 0.0055));
        this.hud.syncPhotoSliders(this.photoTargetHeightOffset, this.photoTargetDist);
      },
      { passive: false }
    );
  }

  public openPauseMenu(): void {
    if (this.screen !== 'playing' || this.sim.failed || this.pauseMenuOpen) return;
    if (this.photoMode) this.exitPhotoMode();
    if (this.vrSpectator.isActive()) this.exitVrSpectator();
    this.pauseMenuOpen = true;
    this.input.setEnabled(false);
    const summary = `LV ${this.sim.level} • ${this.sim.meters.toFixed(1)}m • 🍽 ${this.sim.plates} Plates`;
    this.hud.setPauseMenuVisible(true, summary);
    this.syncSnapshot();
  }

  public closePauseMenu(): void {
    if (!this.pauseMenuOpen) return;
    this.pauseMenuOpen = false;
    this.plateDesignerOpenedFromPause = false;
    this.hud.setPauseMenuVisible(false);
    if (this.screen === 'playing' && !this.sim.failed && !this.plateDesignerOpen && !this.photoMode) {
      this.input.setEnabled(true);
    }
    this.syncSnapshot();
  }

  public enterPhotoMode(): void {
    if (this.screen !== 'playing' || this.sim.failed || this.photoMode) return;
    if (this.vrSpectator.isActive()) {
      this.exitVrSpectator();
    }
    this.photoMode = true;
    this.photoPointers.clear();
    this.input.setEnabled(false);
    this.avatar.getChefFocusPosition(this.photoFocus);

    // Initialize spherical orbit from current camera so entering Photo Mode is seamless
    const dx = this.camera.position.x - this.photoFocus.x;
    const dy = this.camera.position.y - this.photoFocus.y;
    const dz = this.camera.position.z - this.photoFocus.z;
    const dist = Math.max(1.8, Math.min(13.5, Math.hypot(dx, dy, dz)));
    this.photoDist = dist;
    this.photoTargetDist = dist;
    this.photoYaw = Math.atan2(dx, dz);
    this.photoTargetYaw = this.photoYaw;
    this.photoPitch = Math.max(-0.42, Math.min(1.28, Math.asin(Math.max(-0.98, Math.min(0.98, dy / dist)))));
    this.photoTargetPitch = this.photoPitch;
    this.photoHeightOffset = 0.15;
    this.photoTargetHeightOffset = 0.15;
    this.photoFov = this.camera.fov;
    this.photoTargetFov = 52;

    this.hud.setActivePhotoPreset('default');
    this.hud.syncPhotoSliders(this.photoTargetHeightOffset, this.photoTargetDist);
    this.hud.setPhotoMode(true);
    this.syncSnapshot();
  }

  public exitPhotoMode(): void {
    if (!this.photoMode) return;
    this.photoMode = false;
    this.photoPointers.clear();
    this.hud.setPhotoMode(false);
    if (this.screen === 'playing' && !this.sim.failed) {
      this.input.setEnabled(true);
    }
    this.syncSnapshot();
  }

  public enterVrSpectator(attemptXr = false): void {
    if (this.vrSpectator.isActive()) return;
    if (this.photoMode) {
      this.exitPhotoMode();
    }

    const fromTitle = this.screen === 'title';
    if (fromTitle || this.screen === 'gameover' || this.sim.failed) {
      // Start a live tightrope run so the chef walks & balances smoothly across the sunset city
      this.startRun();
    }

    // Keep keyboard/gamepad enabled for optional manual steering while drag layer handles 360° look
    this.avatar.getChefFocusPosition(this.vrChefFocus);
    this.vrSpectator.enter(fromTitle, this.vrChefFocus);
    this.hud.setVrVantage(this.vrSpectator.getVantage());
    this.hud.setVrAutoBalance(this.vrSpectator.isAutoBalanceEnabled());
    this.hud.setVrXrState(this.vrSpectator.isXrSupported(), this.vrSpectator.isXrPresenting());
    this.hud.setVrGyroState(this.vrSpectator.isGyroSupported(), this.vrSpectator.isGyroEnabled());
    this.hud.updateVrStats(this.sim.meters, this.sim.plates, this.sim.score);
    this.hud.setVrSpectatorMode(true);

    if (attemptXr && this.vrSpectator.isXrSupported()) {
      void this.vrSpectator.requestWebXrSession();
    }
    this.syncSnapshot();
  }

  public exitVrSpectator(): void {
    if (!this.vrSpectator.isActive()) return;
    const returnTitle = this.vrSpectator.wasEnteredFromTitle();
    this.vrSpectator.exit();
    this.hud.setVrSpectatorMode(false);
    if (returnTitle) {
      this.returnToTitle();
    } else if (this.screen === 'playing' && !this.sim.failed) {
      this.input.setEnabled(true);
    }
    this.syncSnapshot();
  }

  public toggleVrSpectator(): void {
    if (this.vrSpectator.isActive()) {
      this.exitVrSpectator();
    } else {
      this.enterVrSpectator(false);
    }
  }

  /**
   * Smooth PD balance controller + obstacle-clearing auto-jump so the chef walks
   * gracefully along the tightrope while the player explores the 360° sunset skyline.
   */
  private computeAutoBalanceControl(): { lean: number; jump: boolean } {
    const manualLean = this.input.getLeanInput();
    const manualJump = this.input.consumeJumpTrigger();

    // Let manual keyboard/gamepad input take over seamlessly whenever pressed
    if (Math.abs(manualLean) > 0.05) {
      return { lean: manualLean, jump: manualJump };
    }

    const gentleSway = Math.sin(this.elapsed * 1.3) * 0.085;
    const err = this.sim.tiltAngle - gentleSway;
    const pdLean = -(err * 4.4 + this.sim.tiltVelocity * 1.42 + this.sim.windForce * 0.44);
    const lean = Math.max(-1, Math.min(1, pdLean));

    let autoJump = manualJump;
    if (!autoJump && !this.sim.isAirborne && !this.sim.checkpointResting) {
      for (const l of this.sim.lanterns) {
        const dz = l.z - this.sim.meters;
        if (!l.hit && !l.dodged && dz > 0.55 && dz < 2.15 && Math.abs(l.currentX) < 0.78) {
          autoJump = true;
          break;
        }
      }
      if (!autoJump) {
        for (const b of this.sim.birds) {
          const dz = b.z - this.sim.meters;
          if (!b.jostled && b.state === 'perched' && dz > 0.5 && dz < 1.8) {
            autoJump = true;
            break;
          }
        }
      }
    }

    return { lean, jump: autoJump };
  }

  public applyPhotoPreset(preset: PhotoAnglePreset): void {
    if (!this.photoMode) return;
    this.hud.setActivePhotoPreset(preset);
    if (preset === 'hero_low') {
      this.photoTargetYaw = 0.62;
      this.photoTargetPitch = -0.22;
      this.photoTargetDist = 3.5;
      this.photoTargetHeightOffset = 0.45;
      this.photoTargetFov = 48;
    } else if (preset === 'side_silhouette') {
      this.photoTargetYaw = Math.PI * 0.52;
      this.photoTargetPitch = 0.08;
      this.photoTargetDist = 5.4;
      this.photoTargetHeightOffset = 0.25;
      this.photoTargetFov = 46;
    } else if (preset === 'overhead') {
      this.photoTargetYaw = 0.25;
      this.photoTargetPitch = 1.18;
      this.photoTargetDist = 7.4;
      this.photoTargetHeightOffset = -0.15;
      this.photoTargetFov = 60;
    } else {
      // default classic 3/4 behind-chef angle
      this.photoTargetYaw = 0.36;
      this.photoTargetPitch = 0.24;
      this.photoTargetDist = 4.6;
      this.photoTargetHeightOffset = 0.15;
      this.photoTargetFov = 52;
    }
    this.hud.syncPhotoSliders(this.photoTargetHeightOffset, this.photoTargetDist);
  }

  private updatePhotoCamera(dt: number): void {
    const k = Math.min(1, dt * 10);
    this.photoYaw += (this.photoTargetYaw - this.photoYaw) * k;
    this.photoPitch += (this.photoTargetPitch - this.photoPitch) * k;
    this.photoDist += (this.photoTargetDist - this.photoDist) * k;
    this.photoHeightOffset += (this.photoTargetHeightOffset - this.photoHeightOffset) * k;
    this.photoFov += (this.photoTargetFov - this.photoFov) * k;

    this.camera.fov = this.photoFov;
    this.camera.updateProjectionMatrix();

    const targetX = this.photoFocus.x;
    const targetY = this.photoFocus.y + this.photoHeightOffset;
    const targetZ = this.photoFocus.z;

    const cosP = Math.cos(this.photoPitch);
    const camX = targetX + Math.sin(this.photoYaw) * cosP * this.photoDist;
    const camY = targetY + Math.sin(this.photoPitch) * this.photoDist;
    const camZ = targetZ + Math.cos(this.photoYaw) * cosP * this.photoDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(targetX, targetY, targetZ);
    this.camera.rotation.z = 0;
  }

  public snapPhoto(): void {
    if (!this.photoMode) return;
    // Render synchronously right before reading the WebGL canvas so capture is always crisp & non-blank
    this.composer.render();
    this.audio.playCameraShutter();
    this.hud.triggerPhotoFlash();
    try {
      const dataUrl = this.canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const metersTag = Math.round(this.sim.meters);
      link.download = `skyline-platter-lv${this.sim.level}-${metersTag}m.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // Ignore download restrictions in sandboxed environments
    }
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.5 : 2);
    const bloomScale = isCoarsePointer ? 0.5 : 1.0;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(
      Math.max(1, Math.floor(w * bloomScale)),
      Math.max(1, Math.floor(h * bloomScale))
    );
    this.polishPass.uniforms.uResolution.value.set(
      Math.max(1, Math.floor(w * pixelRatio)),
      Math.max(1, Math.floor(h * pixelRatio))
    );
  }

  public setVariant(id: AvatarVariantId): void {
    this.selectedVariant = id;
    this.avatar.applyVariant(id);
    const saved = this.storage.getData();
    const unlockedVariants = saved.unlockedVariants.includes(id)
      ? saved.unlockedVariants
      : [...saved.unlockedVariants, id];
    this.storage.save({ selectedVariant: id, unlockedVariants });
    this.syncCustomizationHud();
    this.syncSnapshot();
  }

  public setHat(id: ChefHatId): void {
    this.selectedHat = id;
    this.avatar.applyHat(id);
    const saved = this.storage.getData();
    const unlockedHats = saved.unlockedHats.includes(id)
      ? saved.unlockedHats
      : [...saved.unlockedHats, id];
    this.storage.save({ selectedHat: id, unlockedHats });
    this.syncCustomizationHud();
    this.syncSnapshot();
  }

  public setTray(id: TrayDesignId): void {
    this.selectedTray = id;
    this.avatar.applyTray(id);
    const saved = this.storage.getData();
    const unlockedTrays = saved.unlockedTrays.includes(id)
      ? saved.unlockedTrays
      : [...saved.unlockedTrays, id];
    this.storage.save({ selectedTray: id, unlockedTrays });
    this.syncCustomizationHud();
    this.syncSnapshot();
  }

  public setCustomPlate(partial: Partial<CustomPlateConfig>): void {
    this.customPlate = {
      ...this.customPlate,
      ...partial,
    };
    this.avatar.applyCustomPlate(this.customPlate);
    this.hud.setCustomPlateConfig(this.customPlate);
    this.storage.save({ customPlate: { ...this.customPlate } });
    this.syncSnapshot();
  }

  public setStormMode(enabled: boolean): void {
    this.userToggledMode = true;
    this.stormMode = enabled;
    this.syncModeHud();
    this.storage.save({ stormMode: enabled });
    if (this.screen === 'title') {
      this.sim.reset({
        stormMode: this.stormMode,
        unicycleStart: this.unicycleStart,
        skyTheme: this.skyTheme,
        coopMode: this.coopMode,
        dailyChallenge: this.dailyMode ? this.dailyConfig : null,
      });
    }
    this.syncSnapshot();
  }

  public setUnicycleMode(enabled: boolean): void {
    this.userToggledMode = true;
    this.unicycleStart = enabled;
    this.syncModeHud();
    this.storage.save({ unicycleStart: enabled });
    if (this.screen === 'title') {
      this.sim.reset({
        stormMode: this.stormMode,
        unicycleStart: this.unicycleStart,
        skyTheme: this.skyTheme,
        coopMode: this.coopMode,
        dailyChallenge: this.dailyMode ? this.dailyConfig : null,
      });
    }
    this.syncSnapshot();
  }

  public setSkyTheme(theme: SkyTheme): void {
    this.userToggledMode = true;
    this.skyTheme = theme;
    this.sim.skyTheme = theme;
    this.sim.nightBlend = theme === 'night' ? 1 : 0;
    this.syncModeHud();
    this.storage.save({ skyTheme: theme });
    this.syncSnapshot();
  }

  public setCoopMode(enabled: boolean): void {
    this.userToggledMode = true;
    this.coopMode = enabled;
    if (enabled) {
      this.dailyMode = false;
      this.unicycleStart = false;
    }
    this.avatar.setCoopMode(enabled);
    this.syncModeHud();
    if (this.screen === 'title') {
      this.sim.reset({
        stormMode: this.stormMode,
        unicycleStart: this.unicycleStart,
        skyTheme: this.skyTheme,
        coopMode: this.coopMode,
        dailyChallenge: null,
      });
    }
    this.syncSnapshot();
  }

  public setDailyMode(enabled: boolean): void {
    this.userToggledMode = true;
    this.dailyMode = enabled;
    if (enabled) {
      this.coopMode = false;
      this.avatar.setCoopMode(false);
    }
    this.syncModeHud();
    if (this.screen === 'title') {
      this.sim.reset({
        stormMode: this.stormMode,
        unicycleStart: this.unicycleStart,
        skyTheme: this.skyTheme,
        coopMode: false,
        dailyChallenge: this.dailyMode ? this.dailyConfig : null,
      });
    }
    this.syncSnapshot();
  }

  public startRun(): void {
    this.photoMode = false;
    this.photoPointers.clear();
    this.hud.setPhotoMode(false);
    this.pauseMenuOpen = false;
    this.plateDesignerOpenedFromPause = false;
    this.hud.setPauseMenuVisible(false);
    if (this.vrSpectator.isActive()) {
      this.vrSpectator.exit();
      this.hud.setVrSpectatorMode(false);
    }
    this.screen = 'playing';
    this.pendingGameOver = false;
    this.gameOverDelayTimer = 0;
    this.revivedThisRun = false;
    this.doubledScoreThisRun = false;
    this.runUnlocks = [];
    this.camShake = 0;
    this.camKickX = 0;
    this.camKickY = 0;
    this.camRoll = 0;
    this.camFovOffset = 0;
    this.slowMoTimer = 0;
    this.slowMoCooldown = 0;
    this.slowMoStrength = 0;
    this.slowMoEntryStrength = 0;
    this.slowMoCamStrength = 0;
    this.timeScale = 1;

    const saved = this.storage.getData();
    this.runStartBestScore = saved.bestScore;
    this.runStartBestMeters = saved.bestMeters;
    this.highScoreCelebrated = false;
    this.lastCelebrated100m = 0;

    this.sim.reset({
      stormMode: this.stormMode,
      unicycleStart: this.unicycleStart,
      skyTheme: this.skyTheme,
      coopMode: this.coopMode,
      dailyChallenge: this.dailyMode ? this.dailyConfig : null,
    });
    this.avatar.setCoopMode(this.coopMode);
    this.avatar.resetForRun();
    this.ghost.startRun(
      this.coopMode ? 'off' : this.ghostMode,
      saved.personalBestGhost,
      this.dailyConfig
    );
    this.input.setUnicycleMode(this.sim.unicycleMode && !this.coopMode);
    this.input.setEnabled(true);
    this.hud.setScreen('playing');
    this.hud.setDailyHudModifiers(this.dailyMode ? this.dailyConfig : null);

    if (this.coopMode) {
      this.hud.showCallout('2P CO-OP PLATTER!', '#4effb8', 1700);
    } else if (this.dailyMode) {
      this.hud.showCallout(`DAILY • ${this.dailyConfig.title.toUpperCase()}`, '#ffd166', 1800);
    } else if (this.stormMode && this.unicycleStart) {
      this.hud.showCallout('STORMY UNICYCLE! TAP W / ⬆ TO PEDAL!', '#8ce0ff', 1900);
    } else if (this.stormMode) {
      this.hud.showCallout('STORMY GALE!', '#8ce0ff', 1500);
    } else if (this.skyTheme === 'night') {
      this.hud.showCallout('NEON NIGHT SKYLINE!', '#7ef9ff', 1500);
    } else if (this.unicycleStart) {
      this.hud.showCallout('UNICYCLE MODE! TAP W / ⬆ TO PEDAL!', '#ffb347', 1900);
    }
    this.syncSnapshot();
  }

  private returnToTitle(): void {
    this.photoMode = false;
    this.photoPointers.clear();
    this.pauseMenuOpen = false;
    this.plateDesignerOpenedFromPause = false;
    this.hud.setPauseMenuVisible(false);
    if (this.vrSpectator.isActive()) {
      this.vrSpectator.exit();
      this.hud.setVrSpectatorMode(false);
    }
    this.screen = 'title';
    this.pendingGameOver = false;
    this.slowMoTimer = 0;
    this.slowMoStrength = 0;
    this.slowMoEntryStrength = 0;
    this.slowMoCamStrength = 0;
    this.timeScale = 1;
    this.ghost.hide();
    this.input.setUnicycleMode(false);
    this.input.setEnabled(false);
    this.sim.reset({
      stormMode: this.stormMode,
      unicycleStart: this.unicycleStart,
      skyTheme: this.skyTheme,
      coopMode: this.coopMode,
      dailyChallenge: this.dailyMode ? this.dailyConfig : null,
    });
    this.avatar.setCoopMode(this.coopMode);
    this.avatar.resetForRun();
    this.hud.setLightningFlash(0);
    this.hud.setSlowMoOverlay(0, 'clutch');
    this.syncCustomizationHud();
    this.syncModeHud();
    this.hud.setScreen('title');
    this.syncSnapshot();
  }

  private handleFail(tiltDir: number): void {
    if (this.photoMode) {
      this.exitPhotoMode();
    }
    if (this.pauseMenuOpen) {
      this.pauseMenuOpen = false;
      this.hud.setPauseMenuVisible(false);
    }
    if (this.vrSpectator.isActive()) {
      this.vrSpectator.exit();
      this.hud.setVrSpectatorMode(false);
    }
    this.slowMoTimer = 0;
    this.slowMoStrength = 0;
    this.slowMoEntryStrength = 0;
    this.slowMoCamStrength = 0;
    this.timeScale = 1;
    this.hud.setSlowMoOverlay(0, 'clutch');
    this.input.setEnabled(false);
    this.audio.play('dish_shatter');
    this.avatar.triggerDishShatter(tiltDir);
    this.addCameraShake(0.58, tiltDir * 0.16, -0.10);
    this.pendingGameOver = true;
    this.gameOverDelayTimer = 1.45;
  }

  private finalizeGameOver(): void {
    this.pendingGameOver = false;
    this.screen = 'gameover';
    this.ghost.hide();
    const prevPbGhost = this.storage.getData().personalBestGhost;

    const { isNewBest, entry, newlyUnlocked } = this.storage.recordRun(
      this.sim.meters,
      this.sim.plates,
      this.sim.score,
      this.sim.level,
      this.selectedVariant,
      this.sim.maxFlipCombo,
      this.sim.maxTrickStreak
    );

    if (!this.coopMode && (isNewBest || (!prevPbGhost && this.sim.meters >= 10))) {
      const rec = this.ghost.finalizeRecording({
        name: 'Your Best',
        meters: this.sim.meters,
        score: this.sim.score,
        variant: this.selectedVariant,
        hat: this.selectedHat,
      });
      if (rec) {
        this.storage.savePersonalBestGhost(rec);
      }
    }

    const isHighScoreRun =
      isNewBest ||
      (this.sim.score > this.runStartBestScore && this.sim.score >= 400) ||
      this.sim.score >= 1500;
    if (isHighScoreRun) {
      this.world.triggerCelebrationShow(9.0, 1.35);
      this.audio.playCelebrationFanfare();
    }

    let dailyLeaderboard: DailyLeaderboardEntry[] | undefined;
    let dailyUnlocks: UnlockNotification[] = [];
    if (this.dailyMode) {
      const dailyRes = this.storage.recordDailyRun(
        this.dailyConfig.dateKey,
        this.sim.meters,
        this.sim.plates,
        this.sim.score,
        this.sim.level
      );
      dailyLeaderboard = buildDailyLeaderboard(this.dailyConfig.dateKey, dailyRes.record);
      dailyUnlocks = dailyRes.newlyUnlocked;
    }

    const combinedUnlocks = [...newlyUnlocked, ...dailyUnlocks];
    if (combinedUnlocks.length > 0) {
      for (const u of combinedUnlocks) {
        if (!this.runUnlocks.some((x) => x.category === u.category && x.id === u.id)) {
          this.runUnlocks.push(u);
          this.hud.showUnlockToast(u);
        }
      }
      this.audio.playUnlockFanfare();
      this.syncCustomizationHud();
    }
    const data = this.storage.getData();
    this.completedRunsCount += 1;
    const finalScore = Math.floor(this.sim.score);
    void ytPlayables.sendScore(finalScore);
    this.hud.showGameOver({
      level: this.sim.level,
      meters: this.sim.meters,
      plates: this.sim.plates,
      score: finalScore,
      clutchSaves: this.sim.clutchSaves,
      bestMeters: data.bestMeters,
      bestScore: data.bestScore,
      bestLevel: data.bestLevel,
      leaderboard: data.leaderboard,
      currentEntry: entry,
      runUnlocks: this.runUnlocks,
      coopMode: this.coopMode,
      dailyConfig: this.dailyMode ? this.dailyConfig : null,
      dailyLeaderboard,
      canReviveWithAd: !this.revivedThisRun && !this.coopMode,
      canDoubleScoreWithAd: !this.doubledScoreThisRun && finalScore > 0,
    });
    this.syncSnapshot();
  }

  private stepFixed(dt: number): void {
    // Update 3-phase cinematic slow-motion envelope (Attack -> Hold -> C² Release) in unscaled real time
    if (this.slowMoCooldown > 0) {
      this.slowMoCooldown = Math.max(0, this.slowMoCooldown - dt);
    }
    if (this.slowMoTimer > 0 && this.screen === 'playing' && !this.sim.failed) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      const elapsedSlow = this.slowMoDuration - this.slowMoTimer;
      let env = 1;
      if (elapsedSlow < this.slowMoAttackDur) {
        const a = Math.max(0, Math.min(1, elapsedSlow / Math.max(0.03, this.slowMoAttackDur)));
        const smoothA = a * a * a * (a * (a * 6 - 15) + 10);
        env = this.slowMoEntryStrength + (1 - this.slowMoEntryStrength) * smoothA;
      } else if (this.slowMoTimer < this.slowMoReleaseDur) {
        const r = Math.max(0, Math.min(1, this.slowMoTimer / Math.max(0.06, this.slowMoReleaseDur)));
        env = r * r * r * (r * (r * 6 - 15) + 10);
      } else {
        env = 1;
      }
      this.slowMoStrength = Math.max(0, Math.min(1, env));
      const maxCap = this.slowMoKind === 'clutch' ? 0.72 : 0.62;
      const dip = Math.min(maxCap, this.slowMoMaxDip * (0.90 + this.slowMoIntensity * 0.10));
      this.timeScale = 1 - this.slowMoStrength * dip;
    } else {
      this.slowMoTimer = 0;
      this.slowMoEntryStrength = 0;
      this.slowMoStrength += (0 - this.slowMoStrength) * Math.min(1, dt * 11.0);
      if (this.slowMoStrength < 0.004) this.slowMoStrength = 0;
      this.timeScale = 1 - this.slowMoStrength * this.slowMoMaxDip;
    }

    // Separate critically-damped camera envelope for punchy zoom-in & silky glide-out
    const targetCamSlow = Math.min(1.18, this.slowMoStrength * this.slowMoIntensity);
    const camRate = targetCamSlow > this.slowMoCamStrength ? 15.5 : 6.0;
    this.slowMoCamStrength += (targetCamSlow - this.slowMoCamStrength) * Math.min(1, dt * camRate);
    if (this.slowMoCamStrength < 0.003) this.slowMoCamStrength = 0;

    const simDt = dt * this.timeScale;
    this.elapsed += simDt;

    if (this.screen === 'playing') {
      if (!this.sim.failed) {
        this.input.setUnicycleMode(this.sim.unicycleMode && !this.coopMode);
        this.input.setAirborne(this.sim.isAirborne);
        const prevMeterBand = Math.floor(this.sim.meters / 25);
        const prevScoreBand = Math.floor(this.sim.score / 500);
        const oneFootHeld = this.input.isOneFootHeld();
        const vrAuto = this.vrSpectator.isActive() && this.vrSpectator.isAutoBalanceEnabled();
        if (vrAuto) {
          const { lean, jump } = this.computeAutoBalanceControl();
          const autoPedal = this.sim.unicycleMode && !this.coopMode;
          if (this.coopMode) {
            this.sim.stepCoop(simDt, lean, lean, jump, jump, false, false, false);
          } else {
            this.sim.step(simDt, lean, jump, false, false, false, autoPedal, 0);
          }
        } else if (this.coopMode) {
          const coop = this.input.consumeCoopInputs();
          this.sim.stepCoop(
            simDt,
            coop.p1Lean,
            coop.p2Lean,
            coop.p1JumpTriggered,
            coop.p2JumpTriggered,
            coop.p1JumpHeld,
            coop.p2JumpHeld,
            oneFootHeld
          );
        } else {
          const lean = this.input.getLeanInput();
          const jumpTriggered = this.input.consumeJumpTrigger();
          const jumpHeld = this.input.isJumpHeld();
          const pedalPump = this.input.consumePedalPump();
          const pedalHeld = this.input.isPedalHeld();
          const spinTrigger = this.input.consumeSpinTrigger();
          this.sim.step(simDt, lean, jumpTriggered, jumpHeld, oneFootHeld, pedalPump, pedalHeld, spinTrigger);
        }

        // Record player run frame for Personal Best Ghost replay
        if (!this.coopMode && !this.sim.failed) {
          this.ghost.recordFrame({
            dt: simDt,
            runTime: this.sim.runTime,
            meters: this.sim.meters,
            tilt: this.sim.tiltAngle,
            slip: this.sim.lateralSlip,
            jumpY: this.sim.jumpY,
            oneFoot: this.sim.oneFootBlend,
            plates: this.sim.plates,
            flip: this.sim.flipActive ? this.sim.flipProgress : 0,
          });
        }

        if (Math.floor(this.sim.meters / 25) > prevMeterBand || Math.floor(this.sim.score / 500) > prevScoreBand) {
          this.checkRunUnlocks();
        }

        // Trigger Celebratory Confetti Explosion & Neon Fireworks on every 50m / 100m distance milestone!
        const milestone50 = Math.floor(this.sim.meters / 50);
        const milestone100 = Math.floor(this.sim.meters / 100);
        if (milestone100 > this.lastCelebrated100m && milestone100 > 0) {
          this.lastCelebrated100m = milestone100;
          this.lastCelebrated50m = Math.max(this.lastCelebrated50m, milestone50);
          this.world.triggerCelebrationShow(8.0, 1.35, this.sim.lateralSlip, 2.1 + this.sim.jumpY);
          this.audio.playCelebrationFanfare();
          this.audio.playCrowdCheer(1.3);
          this.hud.showCallout(`${milestone100 * 100}m MILESTONE! FIREWORKS SHOW!`, '#ffe066', 2100);
        } else if (milestone50 > this.lastCelebrated50m && milestone50 > 0) {
          this.lastCelebrated50m = milestone50;
          this.world.triggerConfettiAndFireworks(
            this.sim.lateralSlip,
            2.05 + this.sim.jumpY,
            1.15,
            5.0
          );
          this.audio.playCelebrationFanfare();
          this.audio.playCrowdCheer(1.05);
          this.hud.showCallout(`${milestone50 * 50}m MILESTONE! CONFETTI BLAST!`, '#7ef9ff', 1800);
        }

        // Trigger grand Skyline Celebration Show live when beating previous personal best!
        if (
          !this.highScoreCelebrated &&
          ((this.runStartBestScore > 0 && this.sim.score > this.runStartBestScore) ||
            (this.runStartBestMeters >= 20 && this.sim.meters > this.runStartBestMeters))
        ) {
          this.highScoreCelebrated = true;
          this.world.triggerCelebrationShow(9.0, 1.4, this.sim.lateralSlip, 2.1 + this.sim.jumpY);
          this.audio.playCelebrationFanfare();
          this.audio.playCrowdCheer(1.45);
          this.hud.showCallout('NEW HIGH SCORE! SKYLINE LASER SHOW!', '#ff88e8', 2200);
        }
      } else if (this.pendingGameOver) {
        this.gameOverDelayTimer -= dt;
        if (this.gameOverDelayTimer <= 0) {
          this.finalizeGameOver();
        }
      }
    } else {
      // Smoothly animate night blend on title screen when toggled
      const targetNight = this.dailyMode
        ? this.dailyConfig.skyTheme === 'night'
          ? 1
          : 0
        : this.skyTheme === 'night'
          ? 1
          : 0;
      this.sim.nightBlend += (targetNight - this.sim.nightBlend) * Math.min(1, dt * 4.5);
    }

    const activeRain =
      this.screen === 'playing'
        ? this.sim.rainIntensity
        : this.stormMode
          ? 0.72
          : 0;
    const activeWind =
      this.screen === 'playing'
        ? this.sim.windForce
        : this.stormMode
          ? Math.sin(this.elapsed * 0.9) * 1.15
          : 0;
    const activeTelegraph = this.screen === 'playing' ? this.sim.windTelegraph : 0;
    const activeLightning = this.screen === 'playing' ? this.sim.lightningFlash : 0;
    const activeNight = this.sim.nightBlend;

    // Dynamically tune HDR UnrealBloomPass, ACES exposure & CinematicPolishShader (including slow-mo radial emphasis)
    const celebrationBloomBoost = this.world.isCelebrationActive() ? 0.08 : 0;
    const slowMoVisual = Math.min(1, this.slowMoCamStrength);
    this.renderer.toneMappingExposure = 1.06 + activeNight * 0.06 - activeRain * 0.04;
    this.bloomPass.strength = 0.18 + activeNight * 0.15 + celebrationBloomBoost + slowMoVisual * 0.12;
    this.bloomPass.threshold = 1.55 - activeNight * 0.24;
    this.polishPass.uniforms.uNight.value = activeNight;
    this.polishPass.uniforms.uSlowMo.value = slowMoVisual;
    this.polishPass.uniforms.uSlowMoKind.value = this.slowMoKind === 'combo' ? 1.0 : 0.0;
    this.hud.setSlowMoOverlay(slowMoVisual, this.slowMoKind);

    this.audio.updateWeatherSoundscape(dt, {
      rainIntensity: activeRain,
      windForce: activeWind,
      windTelegraph: activeTelegraph,
      stormMode: this.screen === 'playing' ? this.sim.stormMode : this.stormMode,
      nightBlend: activeNight,
      playing: this.screen === 'playing' && !this.sim.failed,
    });
    this.audio.setStreetAmbienceLevel(this.screen === 'playing' ? 1.0 : 0.25, dt);
    this.audio.updateJazz(dt, {
      screen: this.screen,
      plates: this.sim.plates,
      tiltRatio: Math.min(1, Math.abs(this.sim.tiltAngle) / Math.max(0.1, this.sim.maxTiltAngle)),
      speed: this.sim.speed,
      stormMode: this.sim.stormMode,
      coopMode: this.coopMode,
      dailyMode: this.dailyMode,
    });
    this.hud.setLightningFlash(activeLightning);

    this.world.update({
      dt: simDt,
      time: this.elapsed,
      meters: this.sim.meters,
      speed: this.screen === 'playing' && !this.sim.failed ? this.sim.speed : 0,
      windForce: activeWind,
      windTelegraph: activeTelegraph,
      heavyStormGustActive: this.screen === 'playing' && this.sim.heavyStormGustActive,
      rainIntensity: activeRain,
      lightningFlash: activeLightning,
      lightningBoltSide: this.sim.lightningBoltSide,
      nightBlend: activeNight,
      narrowRailBlend: this.screen === 'playing' ? this.sim.narrowRailBlend : 0,
      lanterns: this.sim.lanterns,
      narrowRails: this.sim.narrowRails,
      checkpoints: this.sim.checkpoints,
      chimes: this.sim.chimes,
      trickGates: this.sim.trickGates,
    });

    this.avatar.update({
      dt: simDt,
      time: this.elapsed,
      playing: this.screen === 'playing',
      meters: this.sim.meters,
      speed: this.sim.speed,
      tiltAngle: this.sim.tiltAngle,
      maxTiltAngle: this.sim.maxTiltAngle,
      visualLean: this.sim.visualLean,
      lateralSlip: this.sim.lateralSlip,
      windForce: activeWind,
      rainIntensity: activeRain,
      onNarrowRail: this.screen === 'playing' && this.sim.onNarrowRail,
      jumpY: this.sim.jumpY,
      isAirborne: this.sim.isAirborne,
      flipActive: this.sim.flipActive,
      flipProgress: this.sim.flipProgress,
      spinActive: this.sim.spinActive,
      spinProgress: this.sim.spinProgress,
      spinDir: this.sim.spinDir,
      landSquash: this.sim.landSquash,
      oneFootBlend: this.screen === 'playing' ? this.sim.oneFootBlend : 0,
      plates: this.sim.plates,
      plateStackIsGolden: this.sim.plateStackIsGolden,
      goldenBoostActive: this.screen === 'playing' && this.sim.goldenBoostTimer > 0,
      unicycleMode: this.screen === 'playing' ? this.sim.unicycleMode : this.unicycleStart,
      pedalCadence: this.screen === 'playing' ? this.sim.pedalCadence : 0,
      pedalPulse: this.screen === 'playing' ? this.sim.pedalPulse : 0,
      coopMode: this.coopMode,
      p1Lean: this.sim.p1Lean,
      p2Lean: this.sim.p2Lean,
      checkpointResting: this.screen === 'playing' && this.sim.checkpointResting,
      clutchFlashTimer: this.sim.clutchFlashTimer,
      collectibles: this.sim.collectibles,
      birds: this.sim.birds,
      swoopBirds: this.sim.swoopBirds,
    });

    const ghostSample = this.ghost.update({
      dt: simDt,
      time: this.elapsed,
      playing: this.screen === 'playing' && !this.coopMode && !this.sim.failed,
      runTime: this.sim.runTime,
      playerMeters: this.sim.meters,
    });

    this.updateCamera(dt);

    if (this.screen === 'playing') {
      const restRatio =
        this.sim.checkpointRestDuration > 0
          ? this.sim.checkpointRestTimer / this.sim.checkpointRestDuration
          : 0;
      const goldenRatio =
        this.sim.goldenBoostDuration > 0
          ? this.sim.goldenBoostTimer / this.sim.goldenBoostDuration
          : 0;
      const comboRatio =
        this.sim.trickComboDuration > 0
          ? this.sim.trickComboTimer / this.sim.trickComboDuration
          : 0;
      this.hud.updateGameplay({
        meters: this.sim.meters,
        plates: this.sim.plates,
        score: this.sim.score,
        level: this.sim.level,
        levelName: this.sim.currentLevelDef.name,
        levelProgress: this.sim.getLevelProgress(),
        phase: this.sim.phase,
        stormMode: this.sim.stormMode,
        nightBlend: this.sim.nightBlend,
        unicycleMode: this.sim.unicycleMode,
        pedalMomentum: this.sim.pedalMomentum,
        pedalPulse: this.sim.pedalPulse,
        coopMode: this.coopMode,
        p1Lean: this.sim.p1Lean,
        p2Lean: this.sim.p2Lean,
        dailyMode: this.dailyMode,
        onNarrowRail: this.sim.onNarrowRail,
        isAirborne: this.sim.isAirborne,
        oneFootActive: this.sim.oneFootActive,
        trickComboCount: this.sim.trickComboCount,
        trickComboMultiplier: this.sim.trickComboMultiplier,
        trickComboBank: this.sim.trickComboBank,
        trickComboRatio: comboRatio,
        trickComboLastName: this.sim.trickComboLastName,
        checkpointResting: this.sim.checkpointResting,
        checkpointRestRatio: restRatio,
        checkpointIndex: this.sim.activeCheckpoint?.index ?? this.sim.checkpointsReached,
        bankedScore: this.sim.bankedScore,
        lastCheckpointBonus: this.sim.lastCheckpointBonus,
        tiltAngle: this.sim.tiltAngle,
        maxTiltAngle: this.sim.maxTiltAngle,
        windForce: this.sim.windForce,
        windTelegraph: this.sim.windTelegraph,
        windTelegraphSquall: this.sim.windTelegraphSquall,
        windTelegraphHeavy: this.sim.windTelegraphHeavy,
        heavyStormGustActive: this.sim.heavyStormGustActive,
        swoopTelegraph: this.sim.swoopTelegraph,
        goldenMultiplier: this.sim.goldenMultiplier,
        goldenBoostRatio: goldenRatio,
        ghostActive: ghostSample.active,
        ghostName: ghostSample.name,
        ghostDeltaMeters: ghostSample.deltaMeters,
        runTime: this.sim.runTime,
      });
      if (this.vrSpectator.isActive()) {
        this.hud.updateVrStats(this.sim.meters, this.sim.plates, this.sim.score);
      }
    }

    this.syncSnapshot();
  }

  private updateCamera(dt: number): void {
    if (this.vrSpectator.isActive()) {
      this.avatar.getChefFocusPosition(this.vrChefFocus);
      this.vrSpectator.update(dt, this.elapsed, this.vrChefFocus);
      return;
    }

    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const fullAspect = w / h;
    const isPortrait = fullAspect < 0.85;
    const baseFov = isPortrait ? 66 : 56;
    this.camFovOffset += (0 - this.camFovOffset) * Math.min(1, dt * 4.5);
    const speedFov = this.screen === 'playing' ? Math.max(0, (this.sim.speed - 4) * 1.1) : 0;
    const slowCam = this.slowMoCamStrength;
    const isClutchSlow = this.slowMoKind === 'clutch';
    const slowMoFovZoom = -slowCam * (isClutchSlow ? 10.2 : 7.4);
    this.camera.fov = baseFov + speedFov + this.camFovOffset + slowMoFovZoom;

    if (this.screen === 'title') {
      this.camera.aspect = fullAspect;
      this.camera.updateProjectionMatrix();
      const orbit = Math.sin(this.elapsed * 0.45) * 0.52;
      const dist = this.coopMode ? 4.4 : this.unicycleStart ? 3.7 : 3.25;
      const yOffset = this.unicycleStart ? 0.14 : 0;
      this.camera.position.set(
        Math.sin(orbit) * dist + (this.coopMode ? 1.1 : 0),
        2.06 + yOffset,
        Math.cos(orbit) * dist + 0.65
      );
      this.camera.lookAt(0.15, 1.3 + yOffset * 0.4, -0.5);
      this.camera.rotation.z = 0;
      return;
    }

    const extraHeight = Math.min(0.65, Math.max(0, this.sim.plates - 3) * 0.035);
    const jumpFollowY = this.sim.jumpY * 0.42;
    const slowProgress = this.slowMoDuration > 0 ? 1 - this.slowMoTimer / this.slowMoDuration : 0;
    const sweepArc = Math.sin(Math.max(0, Math.min(1, slowProgress)) * Math.PI) * 0.34 + 0.66;
    const slowMoOrbitX = this.slowMoOrbitDir * slowCam * (isClutchSlow ? 1.12 : 1.24) * sweepArc;
    const slowMoZoomZ = -slowCam * (isClutchSlow ? 1.22 : 0.88);
    const slowMoCraneY = isClutchSlow ? -slowCam * 0.28 : slowCam * 0.18;
    const targetX = this.sim.lateralSlip * 0.65 + this.sim.tiltAngle * 0.42 + slowMoOrbitX;
    const targetY = 2.62 + extraHeight + jumpFollowY + (this.sim.unicycleMode ? 0.18 : 0) + slowMoCraneY;
    const targetZ = (isPortrait ? 5.25 : 4.35) + (this.sim.unicycleMode ? 0.55 : 0) + (this.coopMode ? 1.05 : 0) + slowMoZoomZ;

    const camFollowBoost = slowCam * 2.4;
    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * (6.8 + camFollowBoost));
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * (6.4 + camFollowBoost));
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * (6.2 + camFollowBoost));

    // Crisp, readable procedural trauma shake + directional wind/landing kick + danger-wobble tremor
    this.camShake = Math.max(0, this.camShake - dt * 1.65);
    this.camKickX += (0 - this.camKickX) * Math.min(1, dt * 9.5);
    this.camKickY += (0 - this.camKickY) * Math.min(1, dt * 9.5);

    const absTiltRatio = Math.min(1, Math.abs(this.sim.tiltAngle) / Math.max(0.1, this.sim.maxTiltAngle));
    const dangerTremor =
      !this.sim.failed && absTiltRatio > 0.68
        ? ((absTiltRatio - 0.68) / 0.32) * 0.055
        : 0;

    const traumaSq = this.camShake * this.camShake;
    const t = this.elapsed;
    const oscX = Math.sin(t * 37.0) * 0.65 + Math.cos(t * 53.0) * 0.35;
    const oscY = Math.cos(t * 41.0) * 0.65 + Math.sin(t * 59.0) * 0.35;
    const tremorX = Math.sin(t * 64.0) * dangerTremor;
    const tremorY = Math.cos(t * 71.0) * dangerTremor * 0.7;

    const shakeX = oscX * traumaSq * 0.34 + this.camKickX + tremorX;
    const shakeY = oscY * traumaSq * 0.24 + this.camKickY + tremorY;

    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.lookAt(
      this.sim.tiltAngle * 0.3 + this.slowMoOrbitDir * slowCam * (isClutchSlow ? 0.16 : 0.12),
      1.32 + extraHeight * 0.5 + jumpFollowY * 0.5 + (this.sim.unicycleMode ? 0.05 : 0) + slowCam * (isClutchSlow ? 0.16 : 0.09),
      -9.5 + slowCam * (isClutchSlow ? 4.4 : 3.3)
    );

    const dutchAngle = this.slowMoOrbitDir * slowCam * (isClutchSlow ? 0.105 : 0.078);
    const targetRoll = -this.sim.tiltAngle * 0.14 + oscX * traumaSq * 0.035 + dutchAngle;
    this.camRoll += (targetRoll - this.camRoll) * Math.min(1, dt * 8.6);
    this.camera.rotation.z = this.camRoll;

    if (!this.coopMode) {
      if (Math.abs(this.camera.aspect - fullAspect) > 0.002) {
        this.camera.aspect = fullAspect;
      }
      this.camera.updateProjectionMatrix();
    } else {
      // Update Player 2 complementary partner angle (elevated 3/4 side-front view of both chefs & giant platter)
      const p2TargetX = 2.65 + this.sim.lateralSlip * 0.5 + this.sim.tiltAngle * 0.3;
      const p2TargetY = 2.55 + extraHeight * 0.85 + jumpFollowY;
      const p2TargetZ = -3.45;
      this.cameraP2.position.x += (p2TargetX - this.cameraP2.position.x) * Math.min(1, dt * 6.0);
      this.cameraP2.position.y += (p2TargetY - this.cameraP2.position.y) * Math.min(1, dt * 6.0);
      this.cameraP2.position.z += (p2TargetZ - this.cameraP2.position.z) * Math.min(1, dt * 6.0);
      this.cameraP2.position.x += shakeX * 0.7;
      this.cameraP2.position.y += shakeY * 0.7;
      this.cameraP2.fov = 52 + speedFov * 0.6;
      const p2Roll = -this.camRoll * 0.45;
      this.cameraP2.up.set(Math.sin(p2Roll), Math.cos(p2Roll), 0);
      this.cameraP2.lookAt(
        this.sim.lateralSlip * 0.4 + 0.15,
        1.55 + extraHeight * 0.45 + jumpFollowY * 0.5,
        0.1
      );
    }
  }

  private renderCoopSplitScreen(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const isPortrait = w / h < 0.85;

    this.renderer.setScissorTest(true);

    if (isPortrait) {
      const halfH = Math.floor(h / 2);
      const vpAspect = w / Math.max(1, halfH);

      // Top viewport: Player 1 rear over-the-shoulder angle
      this.camera.aspect = vpAspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setViewport(0, h - halfH, w, halfH);
      this.renderer.setScissor(0, h - halfH, w, halfH);
      this.renderer.render(this.scene, this.camera);

      // Bottom viewport: Player 2 partner 3/4 side-front angle
      this.cameraP2.aspect = vpAspect;
      this.cameraP2.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, w, halfH);
      this.renderer.setScissor(0, 0, w, halfH);
      this.renderer.render(this.scene, this.cameraP2);
    } else {
      const halfW = Math.floor(w / 2);
      const vpAspect = Math.max(1, halfW) / h;

      // Left viewport: Player 1 rear over-the-shoulder angle
      this.camera.aspect = vpAspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, halfW, h);
      this.renderer.setScissor(0, 0, halfW, h);
      this.renderer.render(this.scene, this.camera);

      // Right viewport: Player 2 partner 3/4 side-front angle
      this.cameraP2.aspect = vpAspect;
      this.cameraP2.updateProjectionMatrix();
      this.renderer.setViewport(halfW, 0, w - halfW, h);
      this.renderer.setScissor(halfW, 0, w - halfW, h);
      this.renderer.render(this.scene, this.cameraP2);
    }

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
  }

  private animate = (time: number): void => {
    this.timer.update(time);
    if (this.paused) return;

    const dt = Math.min(0.05, this.timer.getDelta());
    if (this.photoMode) {
      this.updatePhotoCamera(dt);
      this.composer.render();
      return;
    }

    // Keep live 3D dish stack rendering while paused in Pause Menu or Custom Plate Designer during a run
    if ((this.plateDesignerOpen || this.pauseMenuOpen) && this.screen === 'playing') {
      this.composer.render();
      return;
    }

    this.accumulator += dt;
    while (this.accumulator >= this.fixedDt) {
      this.stepFixed(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }

    if (this.renderer.xr.isPresenting) {
      // Stereo WebXR rendering bypasses EffectComposer
      this.renderer.render(this.scene, this.camera);
    } else if (this.screen === 'playing' && this.coopMode && !this.vrSpectator.isActive()) {
      this.renderCoopSplitScreen();
    } else {
      this.composer.render();
    }

    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      ytPlayables.notifyFirstFrameReady();
      if (this.bootFinished) {
        ytPlayables.notifyGameReady();
        this.audio.preloadAll();
      }
    }
  };

  private buildSnapshot(): GameStateSnapshot {
    const saved = this.storage.getData();
    return {
      screen: this.screen,
      score: Math.floor(this.sim.score),
      lives: this.sim.failed ? 0 : 1,
      meters: Math.round(this.sim.meters * 10) / 10,
      plates: this.sim.plates,
      chimesPlayed: this.sim.chimesPlayed,
      clutchSaves: this.sim.clutchSaves,
      level: this.sim.level,
      levelName: this.sim.currentLevelDef.name,
      levelProgress: Math.round(this.sim.getLevelProgress() * 100) / 100,
      nextLevelMeters: this.sim.currentLevelDef.targetMeters,
      phase: this.sim.phase,
      skyTheme: this.skyTheme,
      nightBlend: Math.round(this.sim.nightBlend * 100) / 100,
      stormMode: this.stormMode,
      unicycleMode: this.sim.unicycleMode,
      unicycleStart: this.unicycleStart,
      coopMode: this.coopMode,
      dailyMode: this.dailyMode,
      dailyDate: this.dailyConfig.dateKey,
      dailyModifiers: this.dailyConfig.modifiers.map((m) => m.id),
      jazzLayer: this.audio.getJazzLayer(),
      jazzTension: this.audio.getJazzTension(),
      p1Lean: this.sim.p1Lean,
      p2Lean: this.sim.p2Lean,
      onNarrowRail: this.sim.onNarrowRail,
      checkpointResting: this.sim.checkpointResting,
      checkpointIndex: this.sim.activeCheckpoint?.index ?? this.sim.checkpointsReached,
      checkpointsReached: this.sim.checkpointsReached,
      bankedScore: this.sim.bankedScore,
      lastCheckpointBonus: this.sim.lastCheckpointBonus,
      lanternsDodged: this.sim.lanternsDodged,
      lanternJumps: this.sim.lanternJumps,
      swoopBirdsDodged: this.sim.swoopBirdsDodged,
      swoopTelegraph: Math.round(this.sim.swoopTelegraph * 100) / 100,
      flipsLanded: this.sim.flipsLanded,
      flipCombo: this.sim.flipCombo,
      trickStreak: this.sim.trickStreak,
      oneFootActive: this.sim.oneFootActive,
      oneFootBlend: Math.round(this.sim.oneFootBlend * 100) / 100,
      trickComboCount: this.sim.trickComboCount,
      trickComboMultiplier: this.sim.trickComboMultiplier,
      trickComboBank: this.sim.trickComboBank,
      trickComboTimer: Math.round(this.sim.trickComboTimer * 10) / 10,
      trickComboLastName: this.sim.trickComboLastName,
      celebrationActive: this.world.isCelebrationActive(),
      weatherAudioIntensity: this.audio.getWeatherAudioIntensity(),
      jumpY: Math.round(this.sim.jumpY * 100) / 100,
      isAirborne: this.sim.isAirborne,
      flipActive: this.sim.flipActive,
      flipProgress: Math.round(this.sim.flipProgress * 100) / 100,
      spinActive: this.sim.spinActive,
      spinProgress: Math.round(this.sim.spinProgress * 100) / 100,
      spinDir: this.sim.spinDir,
      spinsLanded: this.sim.spinsLanded,
      unicycleTricksLanded: this.sim.unicycleTricksLanded,
      rainIntensity: Math.round(this.sim.rainIntensity * 100) / 100,
      lightningFlash: Math.round(this.sim.lightningFlash * 100) / 100,
      lightningBoltSide: this.sim.lightningBoltSide,
      tiltAngle: Math.round(this.sim.tiltAngle * 1000) / 1000,
      tiltVelocity: Math.round(this.sim.tiltVelocity * 1000) / 1000,
      maxTiltAngle: this.sim.maxTiltAngle,
      windForce: Math.round(this.sim.windForce * 100) / 100,
      windTelegraph: Math.round(this.sim.windTelegraph * 100) / 100,
      windTelegraphSquall: this.sim.windTelegraphSquall,
      windTelegraphHeavy: this.sim.windTelegraphHeavy,
      heavyStormGustActive: this.sim.heavyStormGustActive,
      lastAudioPan: this.audio.getLastAudioPan(),
      photoMode: this.photoMode,
      vrSpectatorMode: this.vrSpectator.isActive(),
      vrXrPresenting: this.vrSpectator.isXrPresenting(),
      vrAutoBalance: this.vrSpectator.isAutoBalanceEnabled(),
      vrVantage: this.vrSpectator.getVantage(),
      vrYaw: Math.round(this.vrSpectator.getYaw() * 1000) / 1000,
      vrPitch: Math.round(this.vrSpectator.getPitch() * 1000) / 1000,
      vrGyroEnabled: this.vrSpectator.isGyroEnabled(),
      goldenPlates: this.sim.goldenPlatesCollected,
      goldenMultiplier: this.sim.goldenMultiplier,
      goldenBoostTimer: Math.round(this.sim.goldenBoostTimer * 10) / 10,
      camShake: Math.round(this.camShake * 100) / 100,
      slowMoActive: this.slowMoStrength > 0.05,
      slowMoKind: this.slowMoKind,
      slowMoStrength: Math.round(this.slowMoStrength * 100) / 100,
      slowMoCamStrength: Math.round(this.slowMoCamStrength * 100) / 100,
      timeScale: Math.round(this.timeScale * 100) / 100,
      pedalMomentum: Math.round(this.sim.pedalMomentum * 100) / 100,
      pedalCadence: Math.round(this.sim.pedalCadence * 100) / 100,
      pauseMenuOpen: this.pauseMenuOpen,
      plateDesignerOpen: this.plateDesignerOpen,
      ghostMode: this.ghostMode,
      ghostActive: this.ghost.getLastSample().active,
      ghostName: this.ghost.getLastSample().name,
      ghostDeltaMeters: this.ghost.getLastSample().deltaMeters,
      speed: Math.round(this.sim.speed * 100) / 100,
      variant: this.selectedVariant,
      hat: this.selectedHat,
      tray: this.selectedTray,
      customPlate: { ...this.customPlate },
      unlockedVariants: [...saved.unlockedVariants],
      unlockedHats: [...saved.unlockedHats],
      unlockedTrays: [...saved.unlockedTrays],
      unlockedPlatePatterns: [...saved.unlockedPlatePatterns],
      trickGatesCleared: this.sim.trickGatesCleared,
      totalTrickGatesCleared: saved.totalTrickGatesCleared,
      dailyChallengesCompleted: saved.dailyChallengesCompleted,
      player: {
        x: this.sim.lateralSlip,
        y: this.sim.jumpY,
        z: -this.sim.meters,
        tilt: this.sim.tiltAngle,
        speed: this.sim.speed,
      },
    };
  }

  private syncSnapshot(): void {
    const saved = this.storage.getData();
    const s = this.stateSnapshot;
    s.screen = this.screen;
    s.score = Math.floor(this.sim.score);
    s.lives = this.sim.failed ? 0 : 1;
    s.meters = Math.round(this.sim.meters * 10) / 10;
    s.plates = this.sim.plates;
    s.chimesPlayed = this.sim.chimesPlayed;
    s.clutchSaves = this.sim.clutchSaves;
    s.level = this.sim.level;
    s.levelName = this.sim.currentLevelDef.name;
    s.levelProgress = Math.round(this.sim.getLevelProgress() * 100) / 100;
    s.nextLevelMeters = this.sim.currentLevelDef.targetMeters;
    s.phase = this.sim.phase;
    s.skyTheme = this.skyTheme;
    s.nightBlend = Math.round(this.sim.nightBlend * 100) / 100;
    s.stormMode = this.stormMode;
    s.unicycleMode = this.sim.unicycleMode;
    s.unicycleStart = this.unicycleStart;
    s.coopMode = this.coopMode;
    s.dailyMode = this.dailyMode;
    s.dailyDate = this.dailyConfig.dateKey;
    s.dailyModifiers = this.dailyConfig.modifiers.map((m) => m.id);
    s.jazzLayer = this.audio.getJazzLayer();
    s.jazzTension = this.audio.getJazzTension();
    s.p1Lean = this.sim.p1Lean;
    s.p2Lean = this.sim.p2Lean;
    s.onNarrowRail = this.sim.onNarrowRail;
    s.checkpointResting = this.sim.checkpointResting;
    s.checkpointIndex = this.sim.activeCheckpoint?.index ?? this.sim.checkpointsReached;
    s.checkpointsReached = this.sim.checkpointsReached;
    s.bankedScore = this.sim.bankedScore;
    s.lastCheckpointBonus = this.sim.lastCheckpointBonus;
    s.lanternsDodged = this.sim.lanternsDodged;
    s.lanternJumps = this.sim.lanternJumps;
    s.swoopBirdsDodged = this.sim.swoopBirdsDodged;
    s.swoopTelegraph = Math.round(this.sim.swoopTelegraph * 100) / 100;
    s.flipsLanded = this.sim.flipsLanded;
    s.flipCombo = this.sim.flipCombo;
    s.trickStreak = this.sim.trickStreak;
    s.oneFootActive = this.sim.oneFootActive;
    s.oneFootBlend = Math.round(this.sim.oneFootBlend * 100) / 100;
    s.trickComboCount = this.sim.trickComboCount;
    s.trickComboMultiplier = this.sim.trickComboMultiplier;
    s.trickComboBank = this.sim.trickComboBank;
    s.trickComboTimer = Math.round(this.sim.trickComboTimer * 10) / 10;
    s.trickComboLastName = this.sim.trickComboLastName;
    s.celebrationActive = this.world.isCelebrationActive();
    s.weatherAudioIntensity = this.audio.getWeatherAudioIntensity();
    s.jumpY = Math.round(this.sim.jumpY * 100) / 100;
    s.isAirborne = this.sim.isAirborne;
    s.flipActive = this.sim.flipActive;
    s.flipProgress = Math.round(this.sim.flipProgress * 100) / 100;
    s.spinActive = this.sim.spinActive;
    s.spinProgress = Math.round(this.sim.spinProgress * 100) / 100;
    s.spinDir = this.sim.spinDir;
    s.spinsLanded = this.sim.spinsLanded;
    s.unicycleTricksLanded = this.sim.unicycleTricksLanded;
    s.rainIntensity = Math.round(this.sim.rainIntensity * 100) / 100;
    s.lightningFlash = Math.round(this.sim.lightningFlash * 100) / 100;
    s.lightningBoltSide = this.sim.lightningBoltSide;
    s.tiltAngle = Math.round(this.sim.tiltAngle * 1000) / 1000;
    s.tiltVelocity = Math.round(this.sim.tiltVelocity * 1000) / 1000;
    s.windForce = Math.round(this.sim.windForce * 100) / 100;
    s.windTelegraph = Math.round(this.sim.windTelegraph * 100) / 100;
    s.windTelegraphSquall = this.sim.windTelegraphSquall;
    s.windTelegraphHeavy = this.sim.windTelegraphHeavy;
    s.heavyStormGustActive = this.sim.heavyStormGustActive;
    s.lastAudioPan = this.audio.getLastAudioPan();
    s.photoMode = this.photoMode;
    s.vrSpectatorMode = this.vrSpectator.isActive();
    s.vrXrPresenting = this.vrSpectator.isXrPresenting();
    s.vrAutoBalance = this.vrSpectator.isAutoBalanceEnabled();
    s.vrVantage = this.vrSpectator.getVantage();
    s.vrYaw = Math.round(this.vrSpectator.getYaw() * 1000) / 1000;
    s.vrPitch = Math.round(this.vrSpectator.getPitch() * 1000) / 1000;
    s.vrGyroEnabled = this.vrSpectator.isGyroEnabled();
    s.goldenPlates = this.sim.goldenPlatesCollected;
    s.goldenMultiplier = this.sim.goldenMultiplier;
    s.goldenBoostTimer = Math.round(this.sim.goldenBoostTimer * 10) / 10;
    s.camShake = Math.round(this.camShake * 100) / 100;
    s.slowMoActive = this.slowMoStrength > 0.05;
    s.slowMoKind = this.slowMoKind;
    s.slowMoStrength = Math.round(this.slowMoStrength * 100) / 100;
    s.slowMoCamStrength = Math.round(this.slowMoCamStrength * 100) / 100;
    s.timeScale = Math.round(this.timeScale * 100) / 100;
    s.pedalMomentum = Math.round(this.sim.pedalMomentum * 100) / 100;
    s.pedalCadence = Math.round(this.sim.pedalCadence * 100) / 100;
    s.pauseMenuOpen = this.pauseMenuOpen;
    s.plateDesignerOpen = this.plateDesignerOpen;
    s.ghostMode = this.ghostMode;
    const gSample = this.ghost.getLastSample();
    s.ghostActive = gSample.active;
    s.ghostName = gSample.name;
    s.ghostDeltaMeters = gSample.deltaMeters;
    s.speed = Math.round(this.sim.speed * 100) / 100;
    s.variant = this.selectedVariant;
    s.hat = this.selectedHat;
    s.tray = this.selectedTray;
    s.customPlate = { ...this.customPlate };
    s.unlockedVariants = [...saved.unlockedVariants];
    s.unlockedHats = [...saved.unlockedHats];
    s.unlockedTrays = [...saved.unlockedTrays];
    s.unlockedPlatePatterns = [...saved.unlockedPlatePatterns];
    s.trickGatesCleared = this.sim.trickGatesCleared;
    s.totalTrickGatesCleared = saved.totalTrickGatesCleared;
    s.dailyChallengesCompleted = saved.dailyChallengesCompleted;
    s.player.x = this.sim.lateralSlip;
    s.player.y = this.sim.jumpY;
    s.player.z = -this.sim.meters;
    s.player.tilt = this.sim.tiltAngle;
    s.player.speed = this.sim.speed;
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.stateSnapshot,
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / this.fixedDt));
        for (let i = 0; i < steps; i++) {
          this.stepFixed(this.fixedDt);
        }
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      startRun: () => {
        this.startRun();
      },
      triggerJump: () => {
        if (this.screen === 'playing' && !this.sim.failed) {
          this.input.queueJump();
        }
      },
      triggerSpin: (dir = 1) => {
        if (this.screen === 'playing' && !this.sim.failed) {
          this.input.queueSpin(dir);
        }
      },
      pedalPump: () => {
        if (this.screen === 'playing' && !this.sim.failed) {
          this.input.queuePedalPump();
        }
      },
      setPedalHold: (held: boolean) => {
        this.input.setPedalForced(held);
      },
      setOneFootHold: (held: boolean) => {
        this.input.setOneFootForced(held);
      },
      triggerCelebration: (duration = 7.5) => {
        this.world.triggerCelebrationShow(duration, 1.3);
        this.audio.playCelebrationFanfare();
        this.syncSnapshot();
      },
      triggerSlowMo: (kind: 'clutch' | 'combo' = 'clutch') => {
        this.triggerSlowMo(kind, true);
      },
      spawnSwoopingBirdAhead: (side?: number) => {
        this.sim.spawnSwoopingBirdAhead(side);
        this.syncSnapshot();
      },
      spawnTrickGateAhead: (challenge?: TrickGateChallengeType) => {
        this.sim.spawnTrickGateAhead(challenge);
        this.syncSnapshot();
      },
      openPauseMenu: () => {
        this.openPauseMenu();
      },
      closePauseMenu: () => {
        this.closePauseMenu();
      },
      openPlateDesigner: () => {
        this.hud.setPlateDesignerVisible(true);
      },
      closePlateDesigner: () => {
        this.hud.setPlateDesignerVisible(false);
      },
      setGhostMode: (mode: GhostModeId) => {
        this.setGhostMode(mode);
      },
      setVariant: (id: AvatarVariantId) => {
        this.setVariant(id);
      },
      setHat: (id: ChefHatId) => {
        this.setHat(id);
      },
      setTray: (id: TrayDesignId) => {
        this.setTray(id);
      },
      setCustomPlate: (cfg: Partial<CustomPlateConfig>) => {
        this.setCustomPlate(cfg);
      },
      setStormMode: (enabled: boolean) => {
        this.setStormMode(enabled);
      },
      setUnicycleMode: (enabled: boolean) => {
        this.setUnicycleMode(enabled);
      },
      setSkyTheme: (theme: SkyTheme) => {
        this.setSkyTheme(theme);
      },
      setCoopMode: (enabled: boolean) => {
        this.setCoopMode(enabled);
      },
      setDailyMode: (enabled: boolean) => {
        this.setDailyMode(enabled);
      },
      jumpToLevel: (level: number) => {
        this.sim.jumpToLevel(level);
        this.checkRunUnlocks();
        this.syncSnapshot();
      },
      jumpToCheckpoint: (index = 1) => {
        this.sim.jumpToCheckpoint(index);
        this.syncSnapshot();
      },
      continueCheckpoint: () => {
        this.sim.continueFromCheckpoint(true);
        this.syncSnapshot();
      },
      enterPhotoMode: () => {
        this.enterPhotoMode();
      },
      exitPhotoMode: () => {
        this.exitPhotoMode();
      },
      setPhotoPreset: (preset: PhotoAnglePreset) => {
        this.applyPhotoPreset(preset);
      },
      enterVrSpectator: () => {
        this.enterVrSpectator(false);
      },
      exitVrSpectator: () => {
        this.exitVrSpectator();
      },
      toggleVrSpectator: () => {
        this.toggleVrSpectator();
      },
      setVrVantage: (vantage: VrSpectatorVantage) => {
        this.vrSpectator.setVantage(vantage, true);
        this.hud.setVrVantage(vantage);
        this.syncSnapshot();
      },
      setVrAutoBalance: (enabled: boolean) => {
        this.vrSpectator.setAutoBalance(enabled);
        this.hud.setVrAutoBalance(enabled);
        this.syncSnapshot();
      },
      setVrLook: (yaw: number, pitch: number) => {
        this.vrSpectator.setLookAngles(yaw, pitch);
        this.syncSnapshot();
      },
      triggerWindTelegraph: (dir = 1, isSquall = false) => {
        this.sim.triggerWindTelegraph(dir, isSquall);
        this.syncSnapshot();
      },
      triggerHeavyStormGust: (dir?: number) => {
        this.sim.triggerHeavyStormGust(dir);
        this.syncSnapshot();
      },
      triggerLightningBolt: (side?: number) => {
        this.sim.triggerLightningBolt(side);
        this.syncSnapshot();
      },
      spawnGoldenPlateAhead: () => {
        this.sim.spawnGoldenPlateAhead();
        this.syncSnapshot();
      },
      triggerFail: () => {
        if (this.screen === 'playing' && !this.sim.failed) {
          this.sim.tiltAngle = this.sim.maxTiltAngle;
          this.sim.failed = true;
          this.handleFail(1);
        }
      },
    };
  }
}

new SkylinePlatterGame();
