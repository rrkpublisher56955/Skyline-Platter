import {
  BirdObstacleState,
  CheckpointPlatformState,
  CollectiblePlateState,
  DailyChallengeConfig,
  DailyModifierId,
  LanternObstacleState,
  LevelDefinition,
  MusicalChimeState,
  NarrowRailSectionState,
  ProgressionPhase,
  SkyTheme,
  SwoopingBirdState,
  TrickGateChallengeType,
  TrickGateState,
} from '../types';

export interface SimEvents {
  onPlateCollected?: (
    totalPlates: number,
    isGolden: boolean,
    bonus: number,
    goldenMultiplier: number
  ) => void;
  onChimeRing?: (chime: MusicalChimeState, totalChimes: number, isSteady: boolean) => void;
  onTrickGateCleared?: (
    gate: TrickGateState,
    bonus: number,
    multBoost: number,
    matchedChallenge: boolean,
    onUnicycle: boolean
  ) => void;
  onWindTelegraph?: (direction: number, strength: number, isSquall: boolean, isHeavyGale?: boolean) => void;
  onWindGustStart?: (direction: number, strength: number) => void;
  onWindGustImpact?: (direction: number, strength: number, isReversal: boolean, isHeavyGale?: boolean) => void;
  onHeavyStormGustSurvived?: (bonus: number) => void;
  onBirdLand?: (xOffset: number, distZ: number) => void;
  onBirdJostle?: (impulse: number, xOffset: number) => void;
  onSwoopBirdWarn?: (startSide: number, gustDir: number, distZ: number) => void;
  onSwoopBirdGust?: (
    gustDir: number,
    strength: number,
    mitigated: boolean,
    jumpedOver: boolean,
    startSide: number,
    distZ: number
  ) => void;
  onSwoopBirdDodge?: (bonus: number, method: 'jump' | 'lean', comboCount: number) => void;
  onLanternHit?: (impulse: number, knockedPlate: boolean) => void;
  onLanternDodge?: (bonus: number) => void;
  onLanternJump?: (bonus: number, withFlip: boolean) => void;
  onJump?: () => void;
  onCoopSyncJump?: (bonus: number) => void;
  onFlipStart?: (flipCount: number, onUnicycle: boolean) => void;
  onSpinStart?: (spinCount: number, spinDir: number, onUnicycle: boolean) => void;
  onJumpLand?: (
    didFlip: boolean,
    impactSpeed: number,
    clearedLantern: boolean,
    flipBonus: number,
    flipCombo: number,
    landedOneFoot?: boolean,
    didSpin?: boolean,
    spinCount?: number,
    onUnicycle?: boolean,
    obstacleCleared?: boolean,
    trickMultBoost?: number
  ) => void;
  onBirdVault?: (bonus: number, comboCount: number) => void;
  onOneFootTick?: (bonus: number, comboCount: number, multiplier: number) => void;
  onTrickChained?: (trickName: string, bonus: number, comboCount: number, multiplier: number, bank: number) => void;
  onTrickComboBanked?: (totalBonus: number, comboCount: number, maxMult: number) => void;
  onTrickComboDropped?: (lostCount: number) => void;
  onDangerRattle?: (tiltDir: number, intensity: number) => void;
  onNarrowRailEnter?: () => void;
  onNarrowRailClear?: (bonus: number, trickStreak: number) => void;
  onCheckpointReached?: (cp: CheckpointPlatformState, bonus: number, bankedScore: number) => void;
  onCheckpointResumed?: (cp: CheckpointPlatformState) => void;
  onLevelUp?: (levelDef: LevelDefinition) => void;
  onClutchSave?: (bonus: number, peakRatio: number) => void;
  onPhaseChange?: (phase: ProgressionPhase) => void;
  onPedalPump?: (cadence: number, momentum: number) => void;
  onLightningFlash?: (intensity: number, boltSide: number, distanceRatio: number) => void;
  onFail?: (tiltDirection: number) => void;
}

export interface RunModeOptions {
  stormMode: boolean;
  unicycleStart: boolean;
  skyTheme: SkyTheme;
  coopMode?: boolean;
  dailyChallenge?: DailyChallengeConfig | null;
}

const LEVEL_NAMES: string[] = [
  'Golden Terrace',       // 1
  'Lantern Alley',        // 2
  'Narrow Gauge',         // 3
  'Crosswind Span',       // 4
  'Twilight Ridge',       // 5
  'Bistro Spire',         // 6
  'Swinging Promenade',   // 7
  'Skyline Arch',         // 8
  'Neon Overpass',        // 9
  'Cloudline Express',    // 10
  'Drizzle Crossing',     // 11
  'Steel Tightbeam',      // 12
  'Lantern Cascade',      // 13
  'Gale Corridor',        // 14
  'Midnight Viaduct',     // 15
  'Unicycle Skyway',      // 16
  'Crimson Penthouse',    // 17
  'Cyberpunk Nexus',      // 18
  'Monsoon Span',         // 19
  'High-Wire Summit',     // 20
  'Amber Beacon',         // 21
  'Razor Rail Run',       // 22
  'Pendulum Plaza',       // 23
  'Tempest Towers',       // 24
  'Starlight Catwalk',    // 25
  'Zephyr Boulevard',     // 26
  'Electric Canyon',      // 27
  'Thunder Alley',        // 28
  'Porcelain Gauntlet',   // 29
  'Skyline Apex',         // 30
  'Horizon Drift',        // 31
  'Neon Monsoon',         // 32
  'Iron Needle',          // 33
  'Cyclone Terrace',      // 34
  'Firework District',    // 35
  'Starfall Span',        // 36
  'Gale-Force Arch',      // 37
  'Acrobat Abyss',        // 38
  'Stormbreaker Wire',    // 39
  'Zenith Crossing',      // 40
  'Hyperion Ridge',       // 41
  'Volt Spire',           // 42
  'Vortex Promenade',     // 43
  'Celestial Rail',       // 44
  'Typhoon Overpass',     // 45
  'Aether Catwalk',       // 46
  'Prism Corridor',       // 47
  'Supercell Span',       // 48
  'Ascension Wire',       // 49
  'Grand Skyline Summit', // 50
];

// Precompute cumulative meter thresholds for levels 1..60+
function computeLevelSpan(level: number): number {
  if (level <= 1) return 22;
  if (level <= 5) return 24 + (level - 2) * 2;
  if (level <= 20) return 30 + Math.floor((level - 5) * 0.6);
  if (level <= 50) return 39 + Math.floor((level - 20) * 0.35);
  return 50;
}

export function getLevelDefinition(level: number): LevelDefinition {
  const lv = Math.max(1, Math.floor(level));
  let startMeters = 0;
  for (let i = 1; i < lv; i++) {
    startMeters += computeLevelSpan(i);
  }
  const span = computeLevelSpan(lv);
  const targetMeters = startMeters + span;

  // Normalized progression 0..1 across 1..50, continuing gently beyond 50
  const t = Math.min(1, (lv - 1) / 49);
  const over50 = Math.max(0, lv - 50);

  const name =
    lv <= LEVEL_NAMES.length
      ? LEVEL_NAMES[lv - 1]
      : `Endless Legend ${lv - 50}`;

  // Weather & night atmosphere shifts on milestone bands (overridden when player toggles Storm/Night explicitly)
  let autoRain = 0;
  if (lv >= 11 && (lv % 5 === 1 || lv % 5 === 4 || lv >= 32)) {
    autoRain = Math.min(0.95, 0.45 + t * 0.45);
  }
  let autoNight = 0;
  if (lv >= 9 && (lv % 4 === 1 || lv % 4 === 2)) {
    autoNight = 1.0;
  } else if (lv >= 5 && lv % 4 === 0) {
    autoNight = 0.45;
  }

  return {
    level: lv,
    name,
    startMeters,
    targetMeters,
    speedBonus: t * 2.45 + Math.min(1.2, over50 * 0.08),
    windStrengthMult: 0.92 + t * 0.98 + Math.min(0.45, over50 * 0.03),
    windFreqMult: 0.95 + t * 0.85 + Math.min(0.35, over50 * 0.02),
    birdSpacing: Math.max(11, 25 - t * 12.5 - Math.min(2, over50 * 0.15)),
    lanternSpacing: lv < 2 ? 0 : Math.max(13, 27 - t * 13 - Math.min(2, over50 * 0.15)),
    lanternSpeedMult: 0.88 + t * 0.72 + Math.min(0.3, over50 * 0.02),
    narrowRailChance: lv < 3 ? 0 : Math.min(0.75, 0.34 + t * 0.38),
    autoRain,
    autoNight,
    unlockUnicycle: lv >= 16,
  };
}

export class BalanceSimulation {
  // Constants
  public readonly maxTiltAngle = 0.92; // ~52.7 degrees failure threshold
  public readonly startingPlates = 3;

  // Dynamic balance state (inverted pendulum)
  public tiltAngle = 0; // radians (+ right, - left)
  public tiltVelocity = 0;
  public leanInput = 0;
  public visualLean = 0;
  public lateralSlip = 0; // subtle lateral slip on wet rope

  // Trick jump, mid-air acrobatic flip, One-Footed Balance & live Trick Combo state
  public jumpY = 0;
  public jumpVelY = 0;
  public isAirborne = false;
  public flipActive = false;
  public flipProgress = 0; // 0..1 for 360-deg somersault
  public flipCount = 0;
  public flipsLanded = 0;
  public flipCombo = 0;
  public maxFlipCombo = 0;
  public spinActive = false;
  public spinProgress = 0; // 0..1 for 360-deg aerial spin
  public spinCount = 0;
  public spinDir = 1; // -1 left, +1 right
  public spinsLanded = 0;
  public unicycleTricksLanded = 0;
  public trickStreak = 0;
  public maxTrickStreak = 0;
  public lanternJumps = 0;
  public landSquash = 0; // 0..1 landing knee compression
  public oneFootActive = false;
  public oneFootBlend = 0; // 0..1 smooth animation blend
  public oneFootDuration = 0;
  private oneFootTickTimer = 0;
  private launchedFromOneFoot = false;
  private vaultedBirdThisJump = false;
  private jumpedOverNarrowRail = false;

  public trickComboCount = 0;
  public trickComboMultiplier = 1;
  public trickComboBank = 0;
  public trickComboTimer = 0;
  public readonly trickComboDuration = 3.8;
  public trickComboLastName = '';
  public maxTrickCombo = 0;

  private airTime = 0;
  private jumpBufferTimer = 0;
  private clearedLanternThisJump = false;

  // Distance, level & progression
  public meters = 0;
  public speed = 0;
  public score = 0;
  public plates = 3;
  public clutchSaves = 0;
  public lanternsDodged = 0;
  public level = 1;
  public currentLevelDef: LevelDefinition = getLevelDefinition(1);
  public phase: ProgressionPhase = 'sunset';
  public skyTheme: SkyTheme = 'sunset';
  public nightBlend = 0; // 0 = sunset, 1 = dazzling cyberpunk night
  public stormMode = false;
  public unicycleMode = false;
  public unicycleStart = false;
  public pedalMomentum = 0; // 0..1 forward pedaling momentum in Unicycle Mode
  public pedalCadence = 0; // 0..1 smooth pedaling cadence for animation & audio
  public pedalPulse = 0; // 0..1 decaying stroke punch
  private pedalHoldAutoTimer = 0;
  private pedalStrokeSide = 1;
  public coopMode = false;
  public p1Lean = 0;
  public p2Lean = 0;
  public dailyChallenge: DailyChallengeConfig | null = null;
  public dailyModifiers = new Set<DailyModifierId>();
  private dailyWindCursor = 0;
  private coopP1JumpWindow = 0;
  private coopP2JumpWindow = 0;
  private coopSyncAwardedThisJump = false;
  public rainIntensity = 0; // 0..1 smooth visual/physics blend
  public lightningFlash = 0; // 0..1 decaying lightning flash
  public lightningBoltSide = 1; // -1 left skyline, +1 right skyline
  public onNarrowRail = false;
  public narrowRailBlend = 0; // 0..1 smooth blend when on a narrow rail
  public runTime = 0;
  public failed = false;

  // Rooftop checkpoint platforms
  public checkpoints: CheckpointPlatformState[] = [];
  public checkpointResting = false;
  public activeCheckpoint: CheckpointPlatformState | null = null;
  public checkpointRestTimer = 0;
  public checkpointRestDuration = 4.5;
  public checkpointGraceTimer = 0;
  public checkpointsReached = 0;
  public bankedScore = 0;
  public lastCheckpointBonus = 0;
  private nextCheckpointMeter = 80;
  private nextCheckpointIndex = 1;
  private readonly checkpointSpacing = 80;
  private readonly checkpointLength = 8.4;

  // Wind gust state (with pre-gust telegraphing & dynamic stormy bursts)
  public windForce = 0; // current active torque
  public windTarget = 0;
  public windTelegraph = 0; // signed -1..1 urgency before a gust slams
  public windTelegraphSquall = false;
  public windTelegraphHeavy = false;
  public heavyStormGustActive = false;
  private windTimer = 2.6;
  private windTelegraphTimer = 0;
  private windTelegraphDuration = 1.05;
  private windDuration = 0;
  private windBurstTime = 0;
  private pendingWindDir = 1;
  private pendingWindStrength = 0;
  private pendingSquallReversal = false;
  private pendingHeavyGale = false;
  private heavyGaleCooldown = 4.5;
  private windReversalUsed = false;
  private windAlternator = 1;

  // Rare Golden Plate state (stack tracking + temporary score multiplier)
  public plateStackIsGolden: boolean[] = [false, false, false];
  public goldenPlatesCollected = 0;
  public goldenMultiplier = 1;
  public goldenBoostTimer = 0;
  public readonly goldenBoostDuration = 10.0;
  private platesSpawnedCount = 0;
  private platesSinceGolden = 0;

  // Storm lightning timer
  private lightningTimer = 5.5;

  // Clutch-save ("wild wobble recovery") & danger rattle tracker
  private dangerPeak = 0;
  private clutchCooldown = 0;
  public clutchFlashTimer = 0;
  private dangerRattleTimer = 0;

  // Entities along the tightrope (-Z is forward, so entity.z > meters means ahead)
  public collectibles: CollectiblePlateState[] = [];
  public birds: BirdObstacleState[] = [];
  public swoopBirds: SwoopingBirdState[] = [];
  public swoopBirdsDodged = 0;
  public swoopTelegraph = 0; // signed -1..1 gust direction * warning urgency for incoming swooping bird
  public lanterns: LanternObstacleState[] = [];
  public narrowRails: NarrowRailSectionState[] = [];
  public chimes: MusicalChimeState[] = [];
  public chimesPlayed = 0;
  public trickGates: TrickGateState[] = [];
  public trickGatesCleared = 0;
  private nextEntityId = 1;
  private nextPlateMeter = 12;
  private nextBirdMeter = 28;
  private nextSwoopBirdMeter = 19;
  private nextLanternMeter = 26;
  private nextNarrowRailMeter = 50;
  private nextChimeMeter = 6.5;
  private nextTrickGateMeter = 42;
  private trickGateSequence = 0;
  private chimePhraseStep = 0;
  private wasOnNarrowRail = false;

  // Deterministic pseudo-random generator for reproducible sim() runs
  private rngState = 1337;

  private events: SimEvents;

  constructor(events: SimEvents = {}) {
    this.events = events;
    this.reset({ stormMode: false, unicycleStart: false, skyTheme: 'sunset', coopMode: false, dailyChallenge: null });
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public hasDailyMod(id: DailyModifierId): boolean {
    return this.dailyModifiers.has(id);
  }

  public reset(
    options: RunModeOptions = {
      stormMode: this.stormMode,
      unicycleStart: this.unicycleStart,
      skyTheme: this.skyTheme,
      coopMode: this.coopMode,
      dailyChallenge: this.dailyChallenge,
    }
  ): void {
    this.coopMode = Boolean(options.coopMode);
    this.dailyChallenge = options.dailyChallenge ?? null;
    this.dailyModifiers = new Set<DailyModifierId>(
      this.dailyChallenge ? this.dailyChallenge.modifiers.map((m) => m.id) : []
    );
    this.dailyWindCursor = 0;
    this.p1Lean = 0;
    this.p2Lean = 0;
    this.coopP1JumpWindow = 0;
    this.coopP2JumpWindow = 0;
    this.coopSyncAwardedThisJump = false;

    this.stormMode = options.stormMode || this.hasDailyMod('gusty_squalls');
    this.unicycleStart = options.unicycleStart || this.hasDailyMod('unicycle_stretch');
    this.skyTheme = this.dailyChallenge ? this.dailyChallenge.skyTheme : options.skyTheme;

    this.tiltAngle = 0.03;
    this.tiltVelocity = 0;
    this.leanInput = 0;
    this.visualLean = 0;
    this.lateralSlip = 0;

    this.jumpY = 0;
    this.jumpVelY = 0;
    this.isAirborne = false;
    this.flipActive = false;
    this.flipProgress = 0;
    this.flipCount = 0;
    this.flipsLanded = 0;
    this.flipCombo = 0;
    this.maxFlipCombo = 0;
    this.spinActive = false;
    this.spinProgress = 0;
    this.spinCount = 0;
    this.spinDir = 1;
    this.spinsLanded = 0;
    this.unicycleTricksLanded = 0;
    this.trickStreak = 0;
    this.maxTrickStreak = 0;
    this.lanternJumps = 0;
    this.landSquash = 0;
    this.oneFootActive = false;
    this.oneFootBlend = 0;
    this.oneFootDuration = 0;
    this.oneFootTickTimer = 0;
    this.launchedFromOneFoot = false;
    this.vaultedBirdThisJump = false;
    this.jumpedOverNarrowRail = false;
    this.trickComboCount = 0;
    this.trickComboMultiplier = 1;
    this.trickComboBank = 0;
    this.trickComboTimer = 0;
    this.trickComboLastName = '';
    this.maxTrickCombo = 0;
    this.airTime = 0;
    this.jumpBufferTimer = 0;
    this.clearedLanternThisJump = false;

    this.meters = 0;
    this.level = 1;
    this.currentLevelDef = getLevelDefinition(1);
    this.pedalMomentum = this.unicycleStart ? 0.40 : 0;
    this.pedalCadence = this.unicycleStart ? 0.34 : 0;
    this.pedalPulse = 0;
    this.pedalHoldAutoTimer = 0;
    this.pedalStrokeSide = 1;
    this.speed = this.unicycleStart ? 3.2 : 3.5;
    this.score = 0;
    this.plates = this.coopMode ? 5 : this.startingPlates;
    this.clutchSaves = 0;
    this.lanternsDodged = 0;
    this.unicycleMode = this.unicycleStart;
    this.phase = this.stormMode ? 'storm' : this.unicycleStart ? 'unicycle' : 'sunset';
    this.nightBlend = this.skyTheme === 'night' ? 1 : 0;
    this.rainIntensity = this.stormMode ? 0.78 : this.hasDailyMod('slippery_rail') ? 0.35 : 0;
    this.lightningFlash = 0;
    this.lightningBoltSide = 1;
    this.onNarrowRail = false;
    this.narrowRailBlend = 0;
    this.wasOnNarrowRail = false;
    this.runTime = 0;
    this.failed = false;

    // Seed RNG BEFORE any rand() calls so Daily Challenge runs are 100% deterministic!
    this.rngState = this.dailyChallenge
      ? this.dailyChallenge.seed
      : 1337 + Math.floor(Date.now() % 997);
    this.lightningTimer = 3.8 + this.rand() * 3.6;

    this.checkpoints = [];
    this.checkpointResting = false;
    this.activeCheckpoint = null;
    this.checkpointRestTimer = 0;
    this.checkpointGraceTimer = 0;
    this.checkpointsReached = 0;
    this.bankedScore = 0;
    this.lastCheckpointBonus = 0;
    this.nextCheckpointMeter = this.checkpointSpacing;
    this.nextCheckpointIndex = 1;

    this.windForce = 0;
    this.windTarget = 0;
    this.windTelegraph = 0;
    this.windTelegraphSquall = false;
    this.windTelegraphHeavy = false;
    this.heavyStormGustActive = false;
    this.windTimer = this.dailyChallenge
      ? Math.max(0.9, this.dailyChallenge.windSchedule[0]?.gap ?? 1.6)
      : this.stormMode
        ? 1.2
        : 2.3;
    this.windTelegraphTimer = 0;
    this.windTelegraphDuration = this.stormMode ? 0.90 : 1.08;
    this.windDuration = 0;
    this.windBurstTime = 0;
    this.pendingWindDir = 1;
    this.pendingWindStrength = 0;
    this.pendingSquallReversal = false;
    this.pendingHeavyGale = false;
    this.heavyGaleCooldown = 4.2;
    this.windReversalUsed = false;
    this.windAlternator = 1;

    this.plateStackIsGolden = Array(this.plates).fill(false);
    this.goldenPlatesCollected = 0;
    this.goldenMultiplier = 1;
    this.goldenBoostTimer = 0;
    this.platesSpawnedCount = 0;
    this.platesSinceGolden = 0;

    this.dangerPeak = 0;
    this.clutchCooldown = 0;
    this.clutchFlashTimer = 0;
    this.dangerRattleTimer = 0;

    this.collectibles = [];
    this.birds = [];
    this.swoopBirds = [];
    this.swoopBirdsDodged = 0;
    this.swoopTelegraph = 0;
    this.lanterns = [];
    this.narrowRails = [];
    this.chimes = [];
    this.chimesPlayed = 0;
    this.trickGates = [];
    this.trickGatesCleared = 0;
    this.nextEntityId = 1;
    this.nextPlateMeter = this.hasDailyMod('golden_rush') ? 8 : 11;
    this.nextBirdMeter = 28;
    this.nextSwoopBirdMeter = 19;
    this.nextLanternMeter = this.hasDailyMod('lantern_blitz') ? 16 : 25;
    this.nextNarrowRailMeter = this.hasDailyMod('narrow_gauntlet') ? 22 : 49;
    this.nextChimeMeter = 6.5;
    this.nextTrickGateMeter = 42;
    this.trickGateSequence = 0;
    this.chimePhraseStep = 0;

    // Pre-seed checkpoints first so obstacles avoid checkpoint platforms
    this.spawnNextCheckpoint();
    this.spawnNextCheckpoint();

    // Pre-seed initial visible plates, musical chimes, trick gates, and early obstacles so the sightline looks alive
    for (let i = 0; i < 4; i++) {
      this.spawnNextPlate();
    }
    for (let i = 0; i < 7; i++) {
      this.spawnNextChime();
    }
    this.spawnNextTrickGate();
    this.spawnNextBird();
    this.spawnNextSwoopBird();
    this.spawnNextLantern();
    this.spawnNextNarrowRail();
  }

  /**
   * Revives the player in-place after a rewarded ad without resetting distance or score.
   */
  public reviveFromFail(): void {
    this.failed = false;
    this.tiltAngle = 0;
    this.tiltVelocity = 0;
    this.leanInput = 0;
    this.visualLean = 0;
    this.lateralSlip = 0;
    this.jumpY = 0;
    this.jumpVelY = 0;
    this.isAirborne = false;
    this.flipActive = false;
    this.flipProgress = 0;
    this.flipCount = 0;
    this.spinActive = false;
    this.spinProgress = 0;
    this.spinCount = 0;
    this.landSquash = 0;
    this.oneFootActive = false;
    this.oneFootBlend = 0;

    this.plates = this.coopMode ? 5 : this.startingPlates;
    this.plateStackIsGolden = Array(this.plates).fill(false);
    this.windForce = 0;
    this.windTarget = 0;
    this.windTelegraph = 0;
    this.windTelegraphTimer = 0;
    this.windDuration = 0;
    this.windTimer = 2.6;
    this.windTelegraphSquall = false;
    this.windTelegraphHeavy = false;
    this.heavyStormGustActive = false;
    this.checkpointGraceTimer = 2.8;
    this.dangerPeak = 0;
    this.clutchCooldown = 0;
    this.clutchFlashTimer = 0.8;

    if (this.unicycleMode) {
      this.pedalMomentum = Math.max(this.pedalMomentum, 0.55);
      this.pedalCadence = Math.max(this.pedalCadence, 0.45);
    }

    // Clear nearby hazards within 6.5m ahead so the player is not instantly hit on revive
    const safeMin = this.meters - 1;
    const safeMax = this.meters + 6.5;
    this.lanterns = this.lanterns.filter((l) => l.z < safeMin || l.z > safeMax);
    this.birds = this.birds.filter((b) => b.z < safeMin || b.z > safeMax);
    this.swoopBirds = this.swoopBirds.filter((s) => s.z < safeMin || s.z > safeMax);
  }

  public jumpToLevel(targetLevel: number): void {
    const def = getLevelDefinition(targetLevel);
    this.level = def.level;
    this.currentLevelDef = def;
    this.meters = def.startMeters;
    this.tiltAngle = 0.02;
    this.tiltVelocity = 0;
    this.failed = false;
    this.checkpointResting = false;
    this.activeCheckpoint = null;
    if (def.unlockUnicycle && !this.unicycleMode) {
      this.unicycleMode = true;
    }

    // Re-seed checkpoints & ahead obstacles around the new meter position
    this.checkpoints = [];
    this.nextCheckpointIndex = Math.max(1, Math.floor(this.meters / this.checkpointSpacing) + 1);
    this.nextCheckpointMeter = this.nextCheckpointIndex * this.checkpointSpacing;
    if (this.nextCheckpointMeter < this.meters + 16) {
      this.nextCheckpointIndex += 1;
      this.nextCheckpointMeter = this.nextCheckpointIndex * this.checkpointSpacing;
    }
    this.spawnNextCheckpoint();
    this.spawnNextCheckpoint();

    this.collectibles = [];
    this.birds = [];
    this.swoopBirds = [];
    this.swoopTelegraph = 0;
    this.lanterns = [];
    this.narrowRails = [];
    this.chimes = [];
    this.trickGates = [];
    this.nextPlateMeter = this.meters + 10;
    this.nextBirdMeter = this.meters + 16;
    this.nextSwoopBirdMeter = this.meters + 15;
    this.nextLanternMeter = this.meters + 14;
    this.nextNarrowRailMeter = this.meters + 18;
    this.nextChimeMeter = this.meters + 6;
    this.nextTrickGateMeter = this.meters + 26;
    for (let i = 0; i < 4; i++) this.spawnNextPlate();
    for (let i = 0; i < 7; i++) this.spawnNextChime();
    this.spawnNextTrickGate();
    this.spawnNextBird();
    this.spawnNextSwoopBird();
    this.spawnNextLantern();
    this.spawnNextNarrowRail();
    this.updatePhase();
  }

  public jumpToCheckpoint(index = 1): void {
    const idx = Math.max(1, Math.floor(index));
    const cpStart = idx * this.checkpointSpacing;
    this.meters = Math.max(0, cpStart - 6);
    this.tiltAngle = 0.01;
    this.tiltVelocity = 0;
    this.failed = false;
    this.checkpointResting = false;
    this.activeCheckpoint = null;
    this.windForce = 0;
    this.windTarget = 0;
    this.windTelegraph = 0;
    this.swoopTelegraph = 0;
    this.windTimer = 3.0;

    this.checkpoints = [];
    this.nextCheckpointIndex = idx;
    this.nextCheckpointMeter = cpStart;
    this.spawnNextCheckpoint();
    this.spawnNextCheckpoint();

    this.collectibles = [];
    this.birds = [];
    this.swoopBirds = [];
    this.lanterns = [];
    this.narrowRails = [];
    this.chimes = [];
    this.trickGates = [];
    this.nextPlateMeter = cpStart + this.checkpointLength + 8;
    this.nextBirdMeter = cpStart + this.checkpointLength + 16;
    this.nextSwoopBirdMeter = cpStart + this.checkpointLength + 14;
    this.nextLanternMeter = cpStart + this.checkpointLength + 14;
    this.nextNarrowRailMeter = cpStart + this.checkpointLength + 20;
    this.nextChimeMeter = cpStart + this.checkpointLength + 5;
    this.nextTrickGateMeter = cpStart + this.checkpointLength + 24;
    for (let i = 0; i < 6; i++) this.spawnNextChime();
    this.spawnNextTrickGate();
    this.updateLevelAndPhase();
  }

  public continueFromCheckpoint(force = false): boolean {
    if (!this.checkpointResting) return false;
    if (!force && this.checkpointGraceTimer > 0) return false;
    const cp = this.activeCheckpoint;
    this.checkpointResting = false;
    this.checkpointRestTimer = 0;
    this.checkpointGraceTimer = 0;
    this.tiltAngle = 0;
    this.tiltVelocity = 0;
    this.lateralSlip = 0;
    this.windForce = 0;
    this.windTarget = 0;
    this.windTelegraph = 0;
    this.windTimer = Math.max(2.4, this.windTimer);
    if (cp) {
      cp.completed = true;
      this.events.onCheckpointResumed?.(cp);
    }
    this.activeCheckpoint = null;
    return true;
  }

  public getLevelProgress(): number {
    const span = Math.max(1, this.currentLevelDef.targetMeters - this.currentLevelDef.startMeters);
    return Math.max(0, Math.min(1, (this.meters - this.currentLevelDef.startMeters) / span));
  }

  private isInCheckpointBuffer(z: number, margin = 5.5): boolean {
    for (const cp of this.checkpoints) {
      if (z >= cp.startZ - margin && z <= cp.endZ + margin) {
        return true;
      }
    }
    // Also check the next upcoming checkpoint slot
    const nextStart = this.nextCheckpointMeter;
    const nextEnd = nextStart + this.checkpointLength;
    return z >= nextStart - margin && z <= nextEnd + margin;
  }

  private spawnNextCheckpoint(): void {
    const startZ = this.nextCheckpointMeter;
    const endZ = startZ + this.checkpointLength;
    this.checkpoints.push({
      id: this.nextEntityId++,
      index: this.nextCheckpointIndex++,
      startZ,
      endZ,
      restZ: startZ + this.checkpointLength * 0.48,
      reached: false,
      completed: false,
    });
    this.nextCheckpointMeter += this.checkpointSpacing;
  }

  private spawnNextPlate(): void {
    if (this.isInCheckpointBuffer(this.nextPlateMeter, 2.5)) {
      this.nextPlateMeter += this.checkpointLength + 5;
    }
    this.platesSpawnedCount += 1;
    this.platesSinceGolden += 1;
    const goldenRush = this.hasDailyMod('golden_rush');
    // Rare Golden Plate: ~22% chance (or ~55% in Golden Plate Rush!)
    const isGolden = goldenRush
      ? this.platesSinceGolden >= 3 || this.rand() < 0.55
      : this.platesSpawnedCount >= 3 && (this.platesSinceGolden >= 6 || this.rand() < 0.22);
    if (isGolden) {
      this.platesSinceGolden = 0;
    }
    this.collectibles.push({
      id: this.nextEntityId++,
      z: this.nextPlateMeter,
      yOffset: 1.95 + Math.sin(this.nextPlateMeter * 0.2) * 0.14,
      collected: false,
      collectAnim: 0,
      isGolden,
    });
    const baseGap = goldenRush ? 9.5 : 13;
    this.nextPlateMeter += baseGap + this.rand() * (goldenRush ? 4.5 : 6);
  }

  public spawnGoldenPlateAhead(): void {
    this.collectibles.push({
      id: this.nextEntityId++,
      z: this.meters + 4.2,
      yOffset: 1.98,
      collected: false,
      collectAnim: 0,
      isGolden: true,
    });
  }

  public triggerWindTelegraph(dir = 1, isSquall = false, isHeavyGale = false): void {
    const d = dir < 0 ? -1 : 1;
    const strength = isHeavyGale ? 2.95 : this.stormMode ? 2.1 : 1.35;
    this.pendingWindDir = d;
    this.pendingWindStrength = strength;
    this.pendingSquallReversal = isSquall;
    this.pendingHeavyGale = isHeavyGale;
    this.windTelegraphSquall = isSquall;
    this.windTelegraphHeavy = isHeavyGale;
    this.windTelegraphDuration = isHeavyGale ? 0.96 : isSquall ? 0.90 : this.stormMode ? 0.92 : 1.08;
    this.windTelegraphTimer = this.windTelegraphDuration;
    this.windDuration = 0;
    this.windTarget = 0;
    this.windForce = 0;
    this.heavyStormGustActive = false;
    this.windTelegraph = d * (isHeavyGale ? 0.62 : 0.45);
    this.events.onWindTelegraph?.(d, strength, isSquall, isHeavyGale);
  }

  public triggerHeavyStormGust(dir?: number): void {
    const d = dir !== undefined ? (dir < 0 ? -1 : 1) : (this.windAlternator = -this.windAlternator);
    this.triggerWindTelegraph(d, false, true);
  }

  public triggerLightningBolt(side?: number): void {
    const boltSide = side !== undefined ? (side < 0 ? -1 : 1) : (this.rand() < 0.5 ? -1 : 1);
    const intensity = 0.85 + this.rand() * 0.25;
    const distanceRatio = 0.12 + this.rand() * 0.65;
    this.lightningBoltSide = boltSide;
    this.lightningFlash = Math.min(1.0, intensity);
    this.events.onLightningFlash?.(intensity, boltSide, distanceRatio);
  }

  private spawnNextBird(): void {
    if (this.isInCheckpointBuffer(this.nextBirdMeter, 5.5)) {
      this.nextBirdMeter += this.checkpointLength + 8;
    }
    const dir = this.rand() < 0.5 ? -1 : 1;
    this.birds.push({
      id: this.nextEntityId++,
      z: this.nextBirdMeter,
      xOffset: dir * 7.5,
      state: 'approaching',
      stateTime: 0,
      wingPhase: this.rand() * Math.PI * 2,
      jostled: false,
      flyDirX: -dir,
    });
    const baseSpacing = this.stormMode
      ? Math.max(11, this.currentLevelDef.birdSpacing * 0.85)
      : this.currentLevelDef.birdSpacing;
    this.nextBirdMeter += baseSpacing + this.rand() * 8;
  }

  private spawnNextSwoopBird(): void {
    if (this.isInCheckpointBuffer(this.nextSwoopBirdMeter, 6.0)) {
      this.nextSwoopBirdMeter += this.checkpointLength + 9;
    }
    const startSide = this.rand() < 0.5 ? -1 : 1; // -1 starts left and swoops right; +1 starts right and swoops left
    const gustDir = -startSide; // Bird flying left->right pushes air/torque to the right (+1)
    const levelScale = 1 + Math.min(0.45, (this.level - 1) * 0.025);
    const gustStrength = (this.stormMode ? 1.35 : 1.05) * levelScale;
    this.swoopBirds.push({
      id: this.nextEntityId++,
      z: this.nextSwoopBirdMeter,
      startSide,
      x: startSide * 7.8,
      y: 4.5,
      apexHeight: 1.72 + this.rand() * 0.34,
      progress: 0,
      state: 'telegraph',
      stateTime: 0,
      wingPhase: this.rand() * Math.PI * 2,
      telegraphPlayed: false,
      gustTriggered: false,
      dodged: false,
      gustDir,
      gustStrength,
    });
    const baseSpacing = this.stormMode
      ? Math.max(13, this.currentLevelDef.birdSpacing * 0.88)
      : Math.max(15, this.currentLevelDef.birdSpacing * 1.02);
    this.nextSwoopBirdMeter += baseSpacing + this.rand() * 8;
  }

  public spawnSwoopingBirdAhead(side?: number): void {
    const startSide = side !== undefined ? (side < 0 ? -1 : 1) : (this.rand() < 0.5 ? -1 : 1);
    const gustDir = -startSide;
    this.swoopBirds.push({
      id: this.nextEntityId++,
      z: this.meters + 5.8,
      startSide,
      x: startSide * 7.8,
      y: 4.5,
      apexHeight: 1.82,
      progress: 0,
      state: 'telegraph',
      stateTime: 0,
      wingPhase: 0,
      telegraphPlayed: false,
      gustTriggered: false,
      dodged: false,
      gustDir,
      gustStrength: 1.15,
    });
  }

  private spawnNextLantern(): void {
    if (this.isInCheckpointBuffer(this.nextLanternMeter, 6.0)) {
      this.nextLanternMeter += this.checkpointLength + 9;
    }
    const def = this.currentLevelDef;
    const blitz = this.hasDailyMod('lantern_blitz');
    const freq = (1.55 + this.rand() * 0.55) * def.lanternSpeedMult * (blitz ? 1.32 : 1.0);
    const maxAngle = (0.68 + this.rand() * 0.18) * (blitz ? 1.12 : 1.0);
    const phase = this.rand() * Math.PI * 2;
    const cordLength = 2.30;
    const currentAngle = Math.sin(this.runTime * freq + phase) * maxAngle;

    this.lanterns.push({
      id: this.nextEntityId++,
      z: this.nextLanternMeter,
      pivotHeight: 3.45, // Bottom of swing ~1.15m so chef can cleanly leap & flip over it
      cordLength,
      phase,
      frequency: freq,
      maxAngle,
      currentAngle,
      currentX: Math.sin(currentAngle) * cordLength,
      hit: false,
      dodged: false,
      jumpedOver: false,
      hitFlash: 0,
      colorIndex: Math.floor(this.rand() * 4),
    });

    const spacing = blitz
      ? Math.max(11, (def.lanternSpacing > 0 ? def.lanternSpacing : 22) * 0.72)
      : def.lanternSpacing > 0
        ? def.lanternSpacing
        : 26;
    this.nextLanternMeter += spacing + this.rand() * (blitz ? 6 : 10);
  }

  private spawnNextNarrowRail(): void {
    const gauntlet = this.hasDailyMod('narrow_gauntlet');
    const length = (gauntlet ? 19 : 13) + Math.min(14, this.level * 0.3) + this.rand() * 7;
    // Ensure narrow rail does not overlap any checkpoint zone
    for (const cp of this.checkpoints) {
      if (this.nextNarrowRailMeter < cp.endZ + 6 && this.nextNarrowRailMeter + length > cp.startZ - 6) {
        this.nextNarrowRailMeter = cp.endZ + 8;
      }
    }
    const nextCpStart = this.nextCheckpointMeter;
    const nextCpEnd = nextCpStart + this.checkpointLength;
    if (this.nextNarrowRailMeter < nextCpEnd + 6 && this.nextNarrowRailMeter + length > nextCpStart - 6) {
      this.nextNarrowRailMeter = nextCpEnd + 8;
    }
    this.narrowRails.push({
      id: this.nextEntityId++,
      startZ: this.nextNarrowRailMeter,
      endZ: this.nextNarrowRailMeter + length,
    });
    const gap = (gauntlet ? Math.max(14, 24 - this.level * 0.3) : Math.max(22, 42 - this.level * 0.4)) + this.rand() * (gauntlet ? 8 : 16);
    this.nextNarrowRailMeter += length + gap;
  }

  private spawnNextChime(): void {
    if (this.isInCheckpointBuffer(this.nextChimeMeter, 2.2)) {
      this.nextChimeMeter += this.checkpointLength + 4.5;
    }
    const melodicPattern = [0, 1, 2, 4, 3, 5, 4, 2];
    const sidePattern = [-1, 0, 1, 0];
    const step = this.chimePhraseStep++;
    this.chimes.push({
      id: this.nextEntityId++,
      z: this.nextChimeMeter,
      side: sidePattern[step % sidePattern.length],
      noteIndex: melodicPattern[step % melodicPattern.length],
      kind: step % 3 === 0 ? 'bell' : 'chime',
      triggered: false,
      ringAnim: 0,
      swingPhase: this.rand() * Math.PI * 2,
    });
    this.nextChimeMeter += 6.2 + this.rand() * 2.6;
  }

  private spawnNextTrickGate(): void {
    if (this.isInCheckpointBuffer(this.nextTrickGateMeter, 9.0)) {
      this.nextTrickGateMeter += this.checkpointLength + 12;
    }
    const seq: TrickGateChallengeType[] = this.unicycleMode
      ? ['flip', 'spin', 'any', 'flip', 'spin']
      : ['any', 'flip', 'spin', 'any'];
    const challenge = seq[this.trickGateSequence % seq.length];
    this.trickGateSequence += 1;

    this.trickGates.push({
      id: this.nextEntityId++,
      z: this.nextTrickGateMeter,
      centerY: 2.38,
      radius: 1.38,
      challenge,
      cleared: false,
      missed: false,
      clearAnim: 0,
      matchedTrick: false,
    });

    // Intervals of ~80-115m along the tightrope
    this.nextTrickGateMeter += 80 + this.rand() * 36;
  }

  public spawnTrickGateAhead(challenge?: TrickGateChallengeType): void {
    const ch: TrickGateChallengeType = challenge ?? (this.unicycleMode ? 'flip' : 'any');
    this.trickGates.push({
      id: this.nextEntityId++,
      z: this.meters + 7.5,
      centerY: 2.38,
      radius: 1.38,
      challenge: ch,
      cleared: false,
      missed: false,
      clearAnim: 0,
      matchedTrick: false,
    });
  }

  private updateLevelAndPhase(): void {
    while (this.meters >= this.currentLevelDef.targetMeters) {
      this.level += 1;
      this.currentLevelDef = getLevelDefinition(this.level);
      const modeMult = (this.stormMode ? 1.25 : 1) * (this.unicycleMode ? 1.25 : 1);
      this.score += Math.round((150 + this.level * 25) * modeMult);
      if (this.currentLevelDef.unlockUnicycle && !this.unicycleMode) {
        this.unicycleMode = true;
        this.pedalMomentum = Math.max(this.pedalMomentum, 0.62);
        this.pedalCadence = Math.max(this.pedalCadence, 0.52);
      }
      this.events.onLevelUp?.(this.currentLevelDef);
    }
    this.updatePhase();
  }

  private updatePhase(): void {
    if (this.stormMode) {
      if (!this.unicycleMode && (this.meters >= 180 || this.currentLevelDef.unlockUnicycle)) {
        this.unicycleMode = true;
        this.pedalMomentum = Math.max(this.pedalMomentum, 0.62);
        this.pedalCadence = Math.max(this.pedalCadence, 0.52);
        this.events.onPhaseChange?.('unicycle');
      }
      this.phase = 'storm';
      return;
    }

    let targetPhase: ProgressionPhase = this.unicycleStart ? 'unicycle' : 'sunset';
    if (this.unicycleMode || this.currentLevelDef.unlockUnicycle) {
      targetPhase = 'unicycle';
    } else if (this.currentLevelDef.autoRain >= 0.4) {
      targetPhase = 'rain';
    } else if (this.level >= 4) {
      targetPhase = 'crosswind';
    }

    if (targetPhase !== this.phase) {
      this.phase = targetPhase;
      if (targetPhase === 'unicycle' && !this.unicycleMode) {
        this.unicycleMode = true;
        this.pedalMomentum = Math.max(this.pedalMomentum, 0.62);
        this.pedalCadence = Math.max(this.pedalCadence, 0.52);
      }
      this.events.onPhaseChange?.(targetPhase);
    }
  }

  private registerTrickInCombo(
    trickName: string,
    basePoints: number,
    modeBonus: number,
    extraMultBoost = 0
  ): number {
    this.trickComboCount += 1;
    this.maxTrickCombo = Math.max(this.maxTrickCombo, this.trickComboCount);
    const baseMult = 1 + Math.max(0, this.trickComboCount - 1) * 0.5;
    this.trickComboMultiplier = Math.min(
      8.0,
      Math.max(this.trickComboMultiplier + extraMultBoost, baseMult + extraMultBoost)
    );
    this.trickComboTimer = this.trickComboDuration;
    this.trickComboLastName = trickName;

    const bonus = Math.round(basePoints * modeBonus * this.trickComboMultiplier);
    this.trickComboBank += bonus;
    this.score += bonus;
    this.trickStreak += 1;
    this.maxTrickStreak = Math.max(this.maxTrickStreak, this.trickStreak);
    this.events.onTrickChained?.(
      trickName,
      bonus,
      this.trickComboCount,
      this.trickComboMultiplier,
      this.trickComboBank
    );
    return bonus;
  }

  private bankTrickCombo(): void {
    if (this.trickComboCount <= 0) return;
    const count = this.trickComboCount;
    const mult = this.trickComboMultiplier;
    // Award a clean-landing completion bonus when chaining 2+ tricks without dropping the stack!
    const completionBonus = count >= 2 ? Math.round(this.trickComboBank * 0.25) : 0;
    if (completionBonus > 0) {
      this.score += completionBonus;
    }
    const totalShown = this.trickComboBank + completionBonus;
    this.trickComboCount = 0;
    this.trickComboMultiplier = 1;
    this.trickComboBank = 0;
    this.trickComboTimer = 0;
    this.trickComboLastName = '';
    if (count >= 2) {
      this.events.onTrickComboBanked?.(totalShown, count, mult);
    }
  }

  private dropTrickCombo(): void {
    if (this.trickComboCount <= 0) return;
    const lost = this.trickComboCount;
    this.trickComboCount = 0;
    this.trickComboMultiplier = 1;
    this.trickComboBank = 0;
    this.trickComboTimer = 0;
    this.trickComboLastName = '';
    this.events.onTrickComboDropped?.(lost);
  }

  public stepCoop(
    dt: number,
    p1Lean: number,
    p2Lean: number,
    p1JumpTriggered: boolean,
    p2JumpTriggered: boolean,
    p1JumpHeld: boolean,
    p2JumpHeld: boolean,
    oneFootHeld = false
  ): void {
    this.p1Lean = Math.max(-1, Math.min(1, p1Lean));
    this.p2Lean = Math.max(-1, Math.min(1, p2Lean));

    if (p1JumpTriggered) this.coopP1JumpWindow = 0.28;
    else this.coopP1JumpWindow = Math.max(0, this.coopP1JumpWindow - dt);

    if (p2JumpTriggered) this.coopP2JumpWindow = 0.28;
    else this.coopP2JumpWindow = Math.max(0, this.coopP2JumpWindow - dt);

    // Working together gives stronger 1.24x shared counter-torque; opposing inputs cancel out!
    const combinedLean = Math.max(-1.24, Math.min(1.24, (this.p1Lean + this.p2Lean) * 0.62));
    const anyJump = p1JumpTriggered || p2JumpTriggered;
    const anyHeld = p1JumpHeld || p2JumpHeld;

    const wasAirborne = this.isAirborne;
    this.step(dt, combinedLean, anyJump, anyHeld, oneFootHeld);

    // Award teamwork Synced Jump bonus when both chefs jump within 0.28s of each other
    if (this.isAirborne && !wasAirborne) {
      this.coopSyncAwardedThisJump = false;
    }
    if (
      this.isAirborne &&
      !this.coopSyncAwardedThisJump &&
      this.coopP1JumpWindow > 0 &&
      this.coopP2JumpWindow > 0
    ) {
      this.coopSyncAwardedThisJump = true;
      this.jumpVelY = Math.min(9.4, this.jumpVelY + 1.15);
      const syncBonus = 100;
      this.score += syncBonus;
      this.events.onCoopSyncJump?.(syncBonus);
    }
  }

  public step(
    dt: number,
    inputLean: number,
    jumpTriggered = false,
    jumpHeld = false,
    oneFootHeld = false,
    pedalPumpTriggered = false,
    pedalHeld = false,
    spinTrigger = 0
  ): void {
    if (this.failed) return;

    this.runTime += dt;
    this.leanInput = Math.max(-1.25, Math.min(1.25, inputLean));
    // Snappier visual lean response so the chef immediately mirrors player counter-steering
    this.visualLean += (Math.max(-1, Math.min(1, this.leanInput)) - this.visualLean) * Math.min(1, dt * 16);

    // Handle rooftop checkpoint resting pause: stabilize stack & wait for player to continue or auto-resume
    if (this.checkpointResting) {
      this.oneFootActive = false;
      this.oneFootBlend += (0 - this.oneFootBlend) * Math.min(1, dt * 12);
      if (this.checkpointGraceTimer > 0) {
        this.checkpointGraceTimer = Math.max(0, this.checkpointGraceTimer - dt);
      }
      this.checkpointRestTimer = Math.max(0, this.checkpointRestTimer - dt);

      // Gently glide to the center of the rooftop pad & completely stabilize the dish stack
      if (this.activeCheckpoint) {
        const diff = this.activeCheckpoint.restZ - this.meters;
        if (Math.abs(diff) > 0.02) {
          this.meters += diff * Math.min(1, dt * 4.5);
        }
      }
      this.speed += (0 - this.speed) * Math.min(1, dt * 8.0);
      this.tiltAngle += (0 - this.tiltAngle) * Math.min(1, dt * 8.5);
      this.tiltVelocity *= Math.max(0, 1 - dt * 10.0);
      this.lateralSlip += (0 - this.lateralSlip) * Math.min(1, dt * 6.0);
      this.windForce += (0 - this.windForce) * Math.min(1, dt * 6.0);
      this.windTarget = 0;
      this.windTelegraph = 0;
      this.windTelegraphHeavy = false;
      this.heavyStormGustActive = false;
      this.dangerPeak = 0;
      if (this.jumpY > 0) {
        this.jumpY = Math.max(0, this.jumpY - dt * 9.0);
        if (this.jumpY === 0) {
          this.isAirborne = false;
          this.flipActive = false;
          this.flipProgress = 0;
          this.spinActive = false;
          this.spinProgress = 0;
          this.jumpVelY = 0;
        }
      }
      if (this.landSquash > 0) {
        this.landSquash = Math.max(0, this.landSquash - dt * 5.2);
      }

      if ((jumpTriggered && this.checkpointGraceTimer <= 0) || this.checkpointRestTimer <= 0) {
        this.continueFromCheckpoint(true);
      }
      return;
    }

    // Level, phase & weather updates
    this.updateLevelAndPhase();

    const targetNight =
      this.skyTheme === 'night'
        ? 1.0
        : this.currentLevelDef.autoNight;
    this.nightBlend += (targetNight - this.nightBlend) * Math.min(1, dt * 0.75);

    let targetRain = this.hasDailyMod('slippery_rail') ? 0.35 : 0.0;
    if (this.stormMode) {
      // Stormy mode has steady rain with dramatic periodic heavy downpour squalls
      const squall = 0.5 + 0.5 * Math.sin(this.runTime * 0.45 + 0.8);
      targetRain = Math.max(targetRain, 0.62 + squall * 0.38);
    } else if (this.currentLevelDef.autoRain > 0) {
      const squall = 0.5 + 0.5 * Math.sin(this.runTime * 0.35);
      targetRain = Math.max(targetRain, Math.min(1, this.currentLevelDef.autoRain * (0.75 + squall * 0.35)));
    }
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 1.15);

    // Storm lightning flashes (with directional bolt side & distance ratio for 3D spatial thunder)
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);
    }
    if (this.stormMode || this.rainIntensity > 0.62) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        const intensity = 0.76 + this.rand() * 0.34;
        const boltSide = this.rand() < 0.5 ? -1 : 1;
        const distanceRatio = 0.14 + this.rand() * 0.76;
        this.lightningBoltSide = boltSide;
        this.lightningFlash = Math.min(1.0, intensity);
        this.lightningTimer = this.stormMode
          ? 3.4 + this.rand() * 3.8
          : 7.5 + this.rand() * 5.8;
        this.events.onLightningFlash?.(intensity, boltSide, distanceRatio);
      }
    }

    // Check narrow rail occupancy
    this.onNarrowRail = false;
    for (const rail of this.narrowRails) {
      if (this.meters >= rail.startZ && this.meters <= rail.endZ) {
        this.onNarrowRail = true;
        break;
      }
    }
    if (this.onNarrowRail && !this.wasOnNarrowRail) {
      this.events.onNarrowRailEnter?.();
    } else if (!this.onNarrowRail && this.wasOnNarrowRail) {
      const railModeMult =
        (this.stormMode ? 1.25 : 1.0) *
        (this.unicycleMode ? 1.25 : 1.0) *
        (this.dailyChallenge ? this.dailyChallenge.totalScoreMult : 1.0);
      const railBonus = this.registerTrickInCombo('NARROW RAIL', 120, railModeMult);
      this.events.onNarrowRailClear?.(railBonus, this.trickStreak);
    }
    this.wasOnNarrowRail = this.onNarrowRail;
    this.narrowRailBlend += ((this.onNarrowRail ? 1 : 0) - this.narrowRailBlend) * Math.min(1, dt * 6.5);

    // Golden Plate boost timer (only ticks while actively walking/riding, not during checkpoint rest)
    if (this.goldenBoostTimer > 0) {
      this.goldenBoostTimer = Math.max(0, this.goldenBoostTimer - dt);
      if (this.goldenBoostTimer === 0) {
        this.goldenMultiplier = 1;
      }
    }

    // Mode multiplier used for scoring bonuses (includes active Golden Plate & Daily Challenge multipliers!)
    const dailyMult = this.dailyChallenge ? this.dailyChallenge.totalScoreMult : 1.0;
    const modeBonus =
      (this.stormMode ? 1.25 : 1.0) *
      (this.unicycleMode ? 1.25 : 1.0) *
      (this.onNarrowRail ? 1.2 : 1.0) *
      (this.coopMode ? 1.2 : 1.0) *
      dailyMult *
      this.goldenMultiplier;

    // One-Footed Balance Trick state (grounded only; slightly higher balance sensitivity for continuous bonus & combo building!)
    const canOneFoot = !this.isAirborne && !this.checkpointResting;
    this.oneFootActive = canOneFoot && oneFootHeld;
    this.oneFootBlend += ((this.oneFootActive ? 1 : 0) - this.oneFootBlend) * Math.min(1, dt * 11.5);

    if (this.oneFootActive) {
      this.oneFootDuration += dt;
      const steadyRatio = Math.abs(this.tiltAngle) / this.maxTiltAngle;
      if (steadyRatio < 0.78) {
        // Continuous steady hold bonus score
        this.score += dt * 45 * modeBonus * this.trickComboMultiplier;
        this.oneFootTickTimer += dt;
        // First combo step triggers swiftly at 0.65s, then every 1.2s of steady one-footed balance
        const threshold = this.oneFootDuration < 1.2 ? 0.65 : 1.2;
        if (this.oneFootTickTimer >= threshold) {
          this.oneFootTickTimer = 0;
          const bonus = this.registerTrickInCombo('ONE-FOOT BALANCE', 65, modeBonus);
          this.events.onOneFootTick?.(bonus, this.trickComboCount, this.trickComboMultiplier);
        }
      }
    } else {
      this.oneFootDuration = 0;
      this.oneFootTickTimer = 0;
    }

    // Live Trick Combo countdown timer (paused while airborne or actively holding One-Footed Balance)
    if (this.trickComboCount > 0 && !this.isAirborne && !this.oneFootActive) {
      this.trickComboTimer -= dt;
      if (this.trickComboTimer <= 0) {
        this.bankTrickCombo();
      }
    }

    // Trick Jump (Rope Leap) & Mid-Air Acrobatic Flip + Spin physics
    if (this.landSquash > 0) {
      this.landSquash = Math.max(0, this.landSquash - dt * 5.2);
    }
    if (jumpTriggered && !this.isAirborne) {
      this.jumpBufferTimer = 0.14;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (!this.isAirborne) {
      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = 0;
        this.isAirborne = true;
        this.launchedFromOneFoot = this.oneFootBlend > 0.35;
        this.vaultedBirdThisJump = false;
        this.jumpedOverNarrowRail = this.onNarrowRail;
        // Unicycle gets a slightly higher springy hop for aerial flips & spins!
        this.jumpVelY = this.launchedFromOneFoot ? 8.55 : this.unicycleMode ? 8.65 : 8.1;
        this.jumpY = 0.01;
        this.flipActive = false;
        this.flipProgress = 0;
        this.flipCount = 0;
        this.spinActive = false;
        this.spinProgress = 0;
        this.spinCount = 0;
        this.airTime = 0;
        this.clearedLanternThisJump = false;
        this.events.onJump?.();
      }
    } else {
      this.airTime += dt;
      if (this.onNarrowRail) {
        this.jumpedOverNarrowRail = true;
      }

      // Trigger mid-air 360° acrobatic flip on second tap/press OR hold while high enough
      const wantsFlip =
        (jumpTriggered && this.airTime > 0.06) ||
        (jumpHeld && this.airTime > 0.22 && this.flipCount === 0);

      if (wantsFlip && !this.flipActive && this.jumpY > 0.34 && this.flipCount < 2) {
        this.flipActive = true;
        this.flipProgress = 0;
        this.flipCount += 1;
        // Slight acrobatic hang-time boost so the 360° flip lands gracefully
        this.jumpVelY = Math.max(this.jumpVelY, this.unicycleMode ? 2.75 : 2.35);
        this.events.onFlipStart?.(this.flipCount, this.unicycleMode);
      }

      // Trigger mid-air 360° acrobatic spin (Q/E, airborne double-tap L/R, or Spin button)
      if (spinTrigger !== 0 && !this.spinActive && this.jumpY > 0.28 && this.spinCount < 2) {
        this.spinActive = true;
        this.spinProgress = 0;
        this.spinCount += 1;
        this.spinDir = spinTrigger < 0 ? -1 : 1;
        this.jumpVelY = Math.max(this.jumpVelY, this.unicycleMode ? 2.75 : 2.35);
        this.events.onSpinStart?.(this.spinCount, this.spinDir, this.unicycleMode);
      }

      if (this.flipActive) {
        this.flipProgress += dt / 0.48;
        if (this.flipProgress >= 1) {
          this.flipProgress = 1;
          this.flipActive = false;
        }
      }

      if (this.spinActive) {
        this.spinProgress += dt / 0.44;
        if (this.spinProgress >= 1) {
          this.spinProgress = 1;
          this.spinActive = false;
        }
      }

      this.jumpVelY -= 19.2 * dt;
      this.jumpY += this.jumpVelY * dt;

      if (this.jumpY <= 0) {
        const impactSpeed = Math.abs(this.jumpVelY);
        const didFlip = this.flipCount > 0;
        const didSpin = this.spinCount > 0;
        const clearedLantern = this.clearedLanternThisJump;
        const fromOneFoot = this.launchedFromOneFoot;
        const vaultedBird = this.vaultedBirdThisJump;
        const overNarrowRail = this.jumpedOverNarrowRail;
        const obstacleCleared = clearedLantern || vaultedBird || overNarrowRail;
        const onUnicycle = this.unicycleMode;
        let flipBonus = 0;
        let trickMultBoost = 0;

        if (didFlip || didSpin) {
          const totalTricks = this.flipCount + this.spinCount;
          if (didFlip) {
            this.flipsLanded += this.flipCount;
            this.flipCombo += this.flipCount;
            this.maxFlipCombo = Math.max(this.maxFlipCombo, this.flipCombo);
          }
          if (didSpin) {
            this.spinsLanded += this.spinCount;
          }
          if (onUnicycle) {
            this.unicycleTricksLanded += totalTricks;
            // Bonus score multiplier boost (+1x for single trick, +2x for flip+spin combo or over obstacle)
            trickMultBoost = (didFlip && didSpin) || obstacleCleared || totalTricks >= 2 ? 2 : 1;
          }

          let trickLabel = '360° FLIP';
          if (didFlip && didSpin) {
            trickLabel = onUnicycle ? 'UNICYCLE FLIP + SPIN' : 'FLIP + 360° SPIN';
          } else if (didSpin) {
            trickLabel = this.spinCount > 1 ? '720° DOUBLE SPIN' : onUnicycle ? 'UNICYCLE 360° SPIN' : '360° SPIN';
          } else if (this.flipCount > 1) {
            trickLabel = onUnicycle ? 'UNICYCLE DOUBLE FLIP' : 'DOUBLE FLIP';
          } else if (onUnicycle) {
            trickLabel = obstacleCleared ? 'UNICYCLE OBSTACLE FLIP' : 'UNICYCLE FLIP';
          } else if (fromOneFoot) {
            trickLabel = 'ONE-FOOT FLIP';
          }

          const baseTrickPts = (onUnicycle ? 200 : 150) * totalTricks + (obstacleCleared ? 80 : 0);
          flipBonus = this.registerTrickInCombo(trickLabel, baseTrickPts, modeBonus, trickMultBoost);
          // Clean acrobatic landing gently stabilizes wobble
          this.tiltVelocity *= 0.62;
        } else if (obstacleCleared || fromOneFoot || this.trickComboCount > 0) {
          // Clean Rope Leap chains seamlessly into the live Trick Combo!
          const leapLabel = fromOneFoot ? 'ONE-FOOT LEAP' : 'ROPE LEAP';
          flipBonus = this.registerTrickInCombo(leapLabel, fromOneFoot ? 75 : 45, modeBonus);
          this.tiltVelocity *= 0.85;
        } else {
          // Even a standalone clean Rope Leap starts a Trick Combo!
          flipBonus = this.registerTrickInCombo('ROPE LEAP', 40, modeBonus);
        }

        const landedSpinCount = this.spinCount;
        this.jumpY = 0;
        this.jumpVelY = 0;
        this.isAirborne = false;
        this.flipActive = false;
        this.flipProgress = 0;
        this.flipCount = 0;
        this.spinActive = false;
        this.spinProgress = 0;
        this.spinCount = 0;
        this.clearedLanternThisJump = false;
        this.launchedFromOneFoot = false;
        this.vaultedBirdThisJump = false;
        this.jumpedOverNarrowRail = false;
        this.landSquash = 1.0;

        this.events.onJumpLand?.(
          didFlip,
          impactSpeed,
          clearedLantern,
          flipBonus,
          this.flipCombo,
          oneFootHeld || fromOneFoot,
          didSpin,
          landedSpinCount,
          onUnicycle,
          obstacleCleared,
          trickMultBoost
        );
      }
    }

    // Dynamic wind gusts with pre-gust telegraphing & stormy surges
    this.updateWind(dt);

    // Tighter, more responsive inverted-pendulum dynamics
    // More plates + narrow rail + unicycle + giant coop platter + One-Footed Balance raise instability smoothly
    const extraPlates = Math.max(0, this.plates - this.startingPlates);
    const comHeight = 1.0 + Math.min(extraPlates, 16) * 0.068 + (this.unicycleMode ? 0.22 : 0) + (this.coopMode ? 0.14 : 0);
    const narrowMult = 1.0 + this.narrowRailBlend * 0.22;
    const oneFootSensMult = 1.0 + this.oneFootBlend * 0.18;
    const airGravityScale = this.isAirborne ? 0.76 : 1.0;
    const gravityStrength =
      (2.32 + comHeight * 0.85) * (this.unicycleMode ? 1.15 : 1.0) * narrowMult * oneFootSensMult * airGravityScale;

    // Slippery rain, Daily Slick Rail modifier, narrow rail & one-footed pose reduce passive rotational damping
    const slickMod = this.hasDailyMod('slippery_rail') ? 0.42 : 0;
    const slipFactor = Math.min(1.25, this.rainIntensity + slickMod);
    const baseDamping = Math.max(1.45, 3.25 - slipFactor * 0.78 - this.narrowRailBlend * 0.36 - this.oneFootBlend * 0.22);

    // Snappier counter-torque authority + extra braking authority when opposing angular velocity
    const counterSteering =
      this.leanInput !== 0 &&
      Math.abs(this.tiltVelocity) > 0.05 &&
      Math.sign(this.leanInput) !== Math.sign(this.tiltVelocity);
    const baseControlTorque = (6.95 - slipFactor * 0.45) * (this.unicycleMode ? 1.14 : 1.0);
    const controlTorque = counterSteering ? baseControlTorque * 1.38 : baseControlTorque;
    const activeBrakeDamping = counterSteering ? 1.24 * Math.abs(this.leanInput) : 0;
    const effectiveDamping = baseDamping + activeBrakeDamping;

    // Unicycle Mode pedaling cadence & forward momentum mechanics
    let pedalStrokeThisStep = false;
    if (this.unicycleMode && !this.coopMode) {
      if (pedalPumpTriggered) {
        pedalStrokeThisStep = true;
        this.pedalMomentum = Math.min(1.0, this.pedalMomentum + 0.30);
        this.pedalCadence = Math.min(1.0, Math.max(this.pedalCadence, 0.42) + 0.28);
        this.pedalPulse = 1.0;
        this.pedalHoldAutoTimer = 0.34;
        this.pedalStrokeSide = -this.pedalStrokeSide;
        this.tiltVelocity += this.pedalStrokeSide * 0.042;
        this.events.onPedalPump?.(this.pedalCadence, this.pedalMomentum);
      } else if (pedalHeld) {
        this.pedalHoldAutoTimer -= dt;
        if (this.pedalHoldAutoTimer <= 0) {
          pedalStrokeThisStep = true;
          this.pedalHoldAutoTimer = 0.34;
          if (this.pedalMomentum < 0.72) {
            this.pedalMomentum = Math.min(0.72, this.pedalMomentum + 0.20);
          }
          this.pedalCadence = Math.min(0.82, Math.max(this.pedalCadence, 0.46) + 0.14);
          this.pedalPulse = Math.max(this.pedalPulse, 0.72);
          this.pedalStrokeSide = -this.pedalStrokeSide;
          this.tiltVelocity += this.pedalStrokeSide * 0.032;
          this.events.onPedalPump?.(this.pedalCadence, this.pedalMomentum);
        }
      } else {
        this.pedalHoldAutoTimer = 0;
      }

      // Smooth rolling drag / coasting decay when not pumping pedals
      const dragRate = this.isAirborne ? 0.07 : 0.23;
      this.pedalMomentum = Math.max(0.05, this.pedalMomentum - dt * dragRate);
      const targetCadence = Math.max(0.05, this.pedalMomentum * 0.68);
      this.pedalCadence += (targetCadence - this.pedalCadence) * Math.min(1, dt * 2.2);
      this.pedalPulse = Math.max(0, this.pedalPulse - dt * 4.4);
    } else {
      this.pedalMomentum = 0;
      this.pedalCadence = 0;
      this.pedalPulse = 0;
      this.pedalHoldAutoTimer = 0;
    }

    // Organic rope micro-sway + unicycle pedal wobble (scaled with cadence) + narrow rail high-frequency tremor
    const pedalWobble = this.unicycleMode && !this.isAirborne
      ? (Math.sin(this.runTime * (4.4 + this.pedalCadence * 2.6)) * 0.24 +
          Math.cos(this.runTime * 3.1) * 0.12) *
        (0.42 + this.pedalCadence * 0.65)
      : 0;
    const railTremor = this.isAirborne
      ? 0
      : this.narrowRailBlend * (Math.sin(this.runTime * 9.4) * 0.34 + Math.cos(this.runTime * 13.7) * 0.18);
    const microSway =
      (Math.sin(this.runTime * 2.1) * 0.15 +
        Math.cos(this.runTime * 3.7) * 0.10) * (1 + this.oneFootBlend * 0.18) +
      pedalWobble +
      railTremor;

    const gravityTorque = gravityStrength * Math.sin(this.tiltAngle);
    const playerTorque = this.leanInput * controlTorque;
    const inertia = 0.78 + comHeight * 0.14 + (this.coopMode ? 0.18 : 0);
    const angularAccel =
      (gravityTorque + this.windForce + microSway + playerTorque - effectiveDamping * this.tiltVelocity) /
      inertia;

    this.tiltVelocity += angularAccel * dt;
    this.tiltAngle += this.tiltVelocity * dt;

    // Subtle lateral slip in rain / storm / slick rail
    const slipAmp = this.stormMode ? 0.095 : this.hasDailyMod('slippery_rail') ? 0.088 : 0.068;
    const targetSlip =
      slipFactor * Math.sin(this.runTime * 3.0) * slipAmp +
      this.tiltAngle * slipFactor * 0.065;
    this.lateralSlip += (targetSlip - this.lateralSlip) * Math.min(1, dt * 4.5);

    // Check failure threshold
    if (Math.abs(this.tiltAngle) >= this.maxTiltAngle) {
      this.tiltAngle = Math.sign(this.tiltAngle) * this.maxTiltAngle;
      this.failed = true;
      this.speed = 0;
      this.dropTrickCombo();
      this.events.onFail?.(Math.sign(this.tiltAngle));
      return;
    }

    // Wild wobble recovery ("Clutch Save") & danger rattle detection
    if (this.clutchCooldown > 0) this.clutchCooldown -= dt;
    if (this.clutchFlashTimer > 0) this.clutchFlashTimer -= dt;
    const absTiltRatio = Math.abs(this.tiltAngle) / this.maxTiltAngle;

    if (absTiltRatio > 0.68) {
      const dangerIntensity = Math.min(1, (absTiltRatio - 0.68) / 0.32);
      this.dangerRattleTimer -= dt * (1.0 + dangerIntensity * 1.6);
      if (this.dangerRattleTimer <= 0) {
        this.dangerRattleTimer = 0.24 - dangerIntensity * 0.08;
        this.events.onDangerRattle?.(Math.sign(this.tiltAngle) || 1, dangerIntensity);
      }
    } else {
      this.dangerRattleTimer = 0.05;
    }

    if (absTiltRatio > 0.65) {
      this.dangerPeak = Math.max(this.dangerPeak, absTiltRatio);
    } else if (
      this.dangerPeak > 0.65 &&
      absTiltRatio < (this.dangerPeak >= 0.72 ? 0.42 : 0.34) &&
      this.clutchCooldown <= 0
    ) {
      const peakRatio = this.dangerPeak;
      this.dangerPeak = 0;
      this.clutchCooldown = 2.2;
      this.clutchFlashTimer = 1.25;
      this.clutchSaves += 1;
      const modeMult = (this.stormMode ? 1.25 : 1) * (this.unicycleMode ? 1.25 : 1);
      const bonus = this.registerTrickInCombo('CLUTCH SAVE', 120 + this.plates * 15 + this.level * 10, modeMult);
      this.events.onClutchSave?.(bonus, peakRatio);
    }

    // Forward walking pace (auto-walk) or player-pedaled Unicycle momentum
    const stability = Math.max(0, 1 - absTiltRatio);
    const levelSpeed = this.currentLevelDef.speedBonus;
    if (this.unicycleMode && !this.coopMode) {
      const minCoastSpeed = 0.65 + levelSpeed * 0.12;
      const maxPedalSpeed = 8.4 + levelSpeed;
      const stabilityFactor = 0.48 + 0.52 * Math.pow(stability, 1.2);
      const targetSpeed =
        minCoastSpeed + (maxPedalSpeed - minCoastSpeed) * Math.pow(this.pedalMomentum, 0.88) * stabilityFactor;
      const accelRate = pedalStrokeThisStep ? 9.5 : 4.8;
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * accelRate);
    } else {
      const baseSpeed = 5.5 + levelSpeed;
      const minSpeed = 1.7 + levelSpeed * 0.35;
      const targetSpeed = minSpeed + (baseSpeed - minSpeed) * Math.pow(stability, 1.38);
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 5.5);
    }

    const dz = this.speed * dt;
    this.meters += dz;

    // Score ticks up continuously with distance * plate stack * mode & narrow-rail bonuses
    const multiplier = (1 + this.plates * 0.25) * modeBonus;
    this.score += dz * 8 * multiplier;

    // Check if chef stepped onto an upcoming rooftop checkpoint platform
    for (const cp of this.checkpoints) {
      if (!cp.reached && this.meters >= cp.startZ + 1.2 && this.meters <= cp.endZ) {
        cp.reached = true;
        this.bankTrickCombo();
        this.checkpointResting = true;
        this.activeCheckpoint = cp;
        this.checkpointRestTimer = this.checkpointRestDuration;
        this.checkpointGraceTimer = 0.45;
        this.checkpointsReached += 1;
        this.tiltVelocity *= 0.2;
        this.windForce *= 0.2;
        this.windTarget = 0;
        this.windTelegraph = 0;
        this.dangerPeak = 0;
        const cpBonus = Math.round(200 * cp.index * ((this.stormMode ? 1.25 : 1) * (this.unicycleMode ? 1.25 : 1)));
        this.score += cpBonus;
        this.lastCheckpointBonus = cpBonus;
        this.bankedScore = Math.floor(this.score);
        this.events.onCheckpointReached?.(cp, cpBonus, this.bankedScore);
        break;
      }
    }

    // Spawn ahead entities (checkpoints first so obstacles stay clear of them)
    while (this.nextCheckpointMeter < this.meters + 140) {
      this.spawnNextCheckpoint();
    }
    while (this.nextPlateMeter < this.meters + 75) {
      this.spawnNextPlate();
    }
    while (this.nextChimeMeter < this.meters + 65) {
      this.spawnNextChime();
    }
    while (this.nextBirdMeter < this.meters + 85) {
      this.spawnNextBird();
    }
    while (this.nextSwoopBirdMeter < this.meters + 85) {
      this.spawnNextSwoopBird();
    }
    while (this.nextLanternMeter < this.meters + 90) {
      this.spawnNextLantern();
    }
    while (this.nextNarrowRailMeter < this.meters + 95) {
      this.spawnNextNarrowRail();
    }
    while (this.nextTrickGateMeter < this.meters + 125) {
      this.spawnNextTrickGate();
    }

    // Update & evaluate Ring-Shaped Trick Challenge Gates
    for (const gate of this.trickGates) {
      if (gate.clearAnim > 0) {
        gate.clearAnim = Math.max(0, gate.clearAnim - dt * 1.45);
      }
      if (!gate.cleared && !gate.missed) {
        const dzGate = gate.z - this.meters;
        // Player passes through the ring plane while airborne (jump, flip, or spin)
        if (Math.abs(dzGate) <= 0.92 && this.isAirborne && this.jumpY >= 0.32) {
          const didFlip = this.flipActive || this.flipCount > 0;
          const didSpin = this.spinActive || this.spinCount > 0;
          const onUnicycle = this.unicycleMode;

          let matched = false;
          if (gate.challenge === 'flip') {
            matched = didFlip;
          } else if (gate.challenge === 'spin') {
            matched = didSpin;
          } else {
            // 'any': any airborne trick clears; flip or spin is a bonus match
            matched = didFlip || didSpin || this.jumpY >= 0.55;
          }

          const doingTrick = didFlip || didSpin;
          const multBoost =
            (matched && doingTrick) || (onUnicycle && doingTrick) ? 2 : 1;
          const basePts =
            (matched ? 260 : 160) + (onUnicycle && doingTrick ? 110 : doingTrick ? 60 : 0);
          const gateLabel =
            gate.challenge === 'flip' && didFlip
              ? onUnicycle
                ? 'UNICYCLE FLIP GATE'
                : 'FLIP RING GATE'
              : gate.challenge === 'spin' && didSpin
                ? onUnicycle
                  ? 'UNICYCLE SPIN GATE'
                  : 'SPIN RING GATE'
                : doingTrick
                  ? 'TRICK RING GATE'
                  : 'JUMP RING GATE';

          gate.cleared = true;
          gate.matchedTrick = matched;
          gate.clearAnim = 1.0;
          this.trickGatesCleared += 1;

          const bonus = this.registerTrickInCombo(gateLabel, basePts, modeBonus, multBoost);
          this.events.onTrickGateCleared?.(gate, bonus, multBoost, matched, onUnicycle);
        } else if (dzGate < -1.15) {
          gate.missed = true;
        }
      }
    }
    this.trickGates = this.trickGates.filter((g) => g.z > this.meters - 16);

    // Update & trigger interactive musical chimes / bells along the tightrope
    for (const c of this.chimes) {
      if (!c.triggered && Math.abs(c.z - this.meters) <= 0.55 && this.jumpY < 1.35) {
        c.triggered = true;
        c.ringAnim = 1.0;
        this.chimesPlayed += 1;
        const isSteady = absTiltRatio < 0.45 || this.oneFootActive;
        this.score += Math.round((isSteady ? 25 : 15) * modeBonus);
        this.events.onChimeRing?.(c, this.chimesPlayed, isSteady);
      }
      if (c.ringAnim > 0) {
        c.ringAnim = Math.max(0, c.ringAnim - dt * 1.25);
      }
    }
    this.chimes = this.chimes.filter((c) => c.z > this.meters - 12);

    // Update collectibles
    for (const p of this.collectibles) {
      if (!p.collected && p.z <= this.meters + 0.55) {
        p.collected = true;
        this.plates += 1;
        const isGolden = Boolean(p.isGolden);
        this.plateStackIsGolden.push(isGolden);
        let bonus: number;
        if (isGolden) {
          this.goldenPlatesCollected += 1;
          this.goldenMultiplier = Math.min(4, Math.max(2, this.goldenMultiplier + 1));
          this.goldenBoostTimer = this.goldenBoostDuration;
          const baseMode =
            (this.stormMode ? 1.25 : 1.0) *
            (this.unicycleMode ? 1.25 : 1.0) *
            (this.onNarrowRail ? 1.2 : 1.0);
          bonus = Math.round((250 + this.plates * 35) * baseMode * this.goldenMultiplier);
          this.score += bonus;
        } else {
          bonus = Math.round((50 + this.plates * 10) * modeBonus);
          this.score += bonus;
        }
        this.events.onPlateCollected?.(this.plates, isGolden, bonus, this.goldenMultiplier);
      }
      if (p.collected && p.collectAnim < 1) {
        p.collectAnim = Math.min(1, p.collectAnim + dt * 4.8);
      }
    }
    this.collectibles = this.collectibles.filter((p) => p.z > this.meters - 10 || p.collectAnim < 1);

    // Update birds (jumping high cleanly vaults over perched birds & chains into Trick Combo!)
    for (const b of this.birds) {
      b.stateTime += dt;
      const distAhead = b.z - this.meters;

      if (b.state === 'approaching') {
        b.wingPhase += dt * 16;
        if (distAhead < 28) {
          b.xOffset += (0 - b.xOffset) * Math.min(1, dt * 3.8);
          if (Math.abs(b.xOffset) < 0.08) {
            b.xOffset = 0;
            b.state = 'perched';
            b.stateTime = 0;
            this.events.onBirdLand?.(-b.flyDirX * 4.5, distAhead);
          }
        }
      } else if (b.state === 'perched') {
        b.wingPhase += dt * 3;
        if (distAhead < 2.2 && !b.jostled) {
          b.jostled = true;
          b.state = 'flushed';
          b.stateTime = 0;
          if (this.jumpY < 0.55) {
            const jostleDir = b.flyDirX !== 0 ? -b.flyDirX : (this.tiltAngle >= 0 ? 1 : -1);
            const jostleStrength = (0.50 + (1 - stability) * 0.38) * (1 + Math.min(0.35, this.level * 0.008));
            this.tiltVelocity += jostleDir * jostleStrength;
            this.events.onBirdJostle?.(jostleDir * jostleStrength, b.flyDirX * 2.5);
          } else {
            this.vaultedBirdThisJump = true;
            const vaultBonus = this.registerTrickInCombo('BIRD VAULT', 80, modeBonus);
            this.events.onBirdVault?.(vaultBonus, this.trickComboCount);
          }
        }
      } else if (b.state === 'flushed') {
        b.wingPhase += dt * 22;
        b.xOffset += b.flyDirX * 7.5 * dt;
      }
    }
    this.birds = this.birds.filter((b) => b.z > this.meters - 12 && Math.abs(b.xOffset) < 26);

    // Update swooping obstacle birds (dive across the tightrope with sudden localized gust disturbances!)
    let activeSwoopWarn = 0;
    for (const sb of this.swoopBirds) {
      sb.stateTime += dt;
      const distAhead = sb.z - this.meters;

      if (sb.state === 'telegraph') {
        sb.wingPhase += dt * 15;
        // Hover/circle high off to the side, banking inward toward the tightrope
        sb.x = sb.startSide * (7.8 - Math.max(0, Math.min(1, (16 - distAhead) / 11)) * 1.4);
        sb.y = 4.65 + Math.sin(this.runTime * 4.5 + sb.id) * 0.28;

        if (distAhead <= 13.5 && distAhead > -1.0) {
          if (!sb.telegraphPlayed) {
            sb.telegraphPlayed = true;
            this.events.onSwoopBirdWarn?.(sb.startSide, sb.gustDir, distAhead);
          }
          const urgency = Math.max(0.38, Math.min(1.0, (13.5 - distAhead) / 8.5));
          if (urgency > Math.abs(activeSwoopWarn)) {
            activeSwoopWarn = sb.gustDir * urgency;
          }
        }

        // Launch the fast swoop dive so the bird slices across x = 0 right as the chef arrives!
        const triggerDist = Math.max(3.6, Math.min(6.4, this.speed * 0.56));
        if (distAhead <= triggerDist) {
          sb.state = 'swooping';
          sb.stateTime = 0;
          sb.progress = 0;
        }
      } else if (sb.state === 'swooping') {
        sb.wingPhase += dt * 25;
        sb.progress = Math.min(1, sb.progress + dt / 1.02);
        // Smooth ease-in-out lateral sweep from startSide * 7.4 -> -startSide * 8.4
        const t = sb.progress;
        sb.x = sb.startSide * 7.4 + (-sb.startSide * 15.8) * t;
        // Parabolic dive dipping to apexHeight right across the dish stack at t = 0.5
        const u = (t - 0.5) * 2; // -1..1
        sb.y = sb.apexHeight + u * u * 2.95;

        if (t < 0.58) {
          const urgency = 0.85 + Math.sin(t * Math.PI) * 0.15;
          if (urgency > Math.abs(activeSwoopWarn)) {
            activeSwoopWarn = sb.gustDir * urgency;
          }
        }

        // Trigger localized gust disturbance as the bird slices past the tightrope & dish stack
        if (t >= 0.44 && !sb.gustTriggered) {
          sb.gustTriggered = true;
          const nearChef = Math.abs(distAhead) < 5.5;
          if (nearChef) {
            const jumpedOver = this.jumpY >= 0.52;
            const bracedAgainst =
              !jumpedOver &&
              Math.sign(this.leanInput) === -sb.gustDir &&
              Math.abs(this.leanInput) >= 0.25;

            if (jumpedOver) {
              // Leaping cleanly clears the main wing-wake; only a light breeze grazes the tray
              this.tiltVelocity += sb.gustDir * sb.gustStrength * 0.16;
              this.windForce += sb.gustDir * sb.gustStrength * 0.22;
              sb.dodged = true;
              this.swoopBirdsDodged += 1;
              this.vaultedBirdThisJump = true;
              const bonus = this.registerTrickInCombo('SWOOP VAULT', 95, modeBonus);
              this.events.onSwoopBirdGust?.(sb.gustDir, sb.gustStrength, true, true, sb.startSide, distAhead);
              this.events.onSwoopBirdDodge?.(bonus, 'jump', this.trickComboCount);
            } else if (bracedAgainst) {
              // Leaning into the bird's gust cuts the torque significantly and rewards skill!
              this.tiltVelocity += sb.gustDir * sb.gustStrength * 0.34;
              this.windForce += sb.gustDir * sb.gustStrength * 0.48;
              sb.dodged = true;
              this.swoopBirdsDodged += 1;
              const bonus = this.registerTrickInCombo('GUST BRACE', 75, modeBonus);
              this.events.onSwoopBirdGust?.(sb.gustDir, sb.gustStrength, true, false, sb.startSide, distAhead);
              this.events.onSwoopBirdDodge?.(bonus, 'lean', this.trickComboCount);
            } else {
              // Full sudden localized gust of torque on the tray!
              const stackFactor = 1 + Math.min(0.35, Math.max(0, this.plates - 3) * 0.03);
              this.tiltVelocity += sb.gustDir * sb.gustStrength * 0.64 * stackFactor;
              this.windForce += sb.gustDir * sb.gustStrength * 0.96;
              this.events.onSwoopBirdGust?.(sb.gustDir, sb.gustStrength, false, false, sb.startSide, distAhead);
            }
          } else {
            this.events.onSwoopBirdGust?.(sb.gustDir, sb.gustStrength * 0.5, true, false, sb.startSide, distAhead);
          }
        }

        if (sb.progress >= 1) {
          sb.state = 'departed';
          sb.stateTime = 0;
        }
      } else {
        // Departed: climb swiftly away off-screen
        sb.wingPhase += dt * 20;
        sb.x += -sb.startSide * 9.5 * dt;
        sb.y += 4.2 * dt;
      }
    }
    this.swoopTelegraph = activeSwoopWarn;
    this.swoopBirds = this.swoopBirds.filter(
      (sb) => sb.z > this.meters - 14 && (sb.state !== 'departed' || sb.stateTime < 1.4)
    );

    // Update swinging lanterns & check collisions / leap-overs / clean dodges
    const playerEffectiveX = this.lateralSlip + Math.sin(this.tiltAngle) * 0.65 + this.visualLean * 0.25;
    for (const l of this.lanterns) {
      const prevAngle = l.currentAngle;
      l.currentAngle = Math.sin(this.runTime * l.frequency + l.phase) * l.maxAngle;
      l.currentX = Math.sin(l.currentAngle) * l.cordLength;
      if (l.hitFlash > 0) {
        l.hitFlash = Math.max(0, l.hitFlash - dt * 2.5);
      }

      const dzLantern = l.z - this.meters;
      if (!l.hit && Math.abs(dzLantern) < 0.68) {
        // Check if chef cleanly jumped over the swinging lantern!
        if (this.jumpY >= 0.66) {
          if (!l.dodged) {
            l.dodged = true;
            l.jumpedOver = true;
            this.lanternsDodged += 1;
            this.lanternJumps += 1;
            this.clearedLanternThisJump = true;
            const bonus = this.registerTrickInCombo('LANTERN VAULT', 60, modeBonus);
            this.events.onLanternJump?.(bonus, this.flipActive || this.flipCount > 0 || this.spinActive || this.spinCount > 0);
          }
        } else {
          const dx = Math.abs(l.currentX - playerEffectiveX);
          if (dx < 0.54) {
            l.hit = true;
            l.hitFlash = 1.0;
            this.flipCombo = 0;
            this.trickStreak = 0;
            this.dropTrickCombo();
            const swingVelSign = Math.sign(l.currentAngle - prevAngle) || (l.currentX >= playerEffectiveX ? -1 : 1);
            const impulse = swingVelSign * (0.78 + Math.min(0.4, this.level * 0.01));
            this.tiltVelocity += impulse;
            let knockedPlate = false;
            if (this.plates > 1) {
              this.plates -= 1;
              this.plateStackIsGolden.pop();
              knockedPlate = true;
            }
            this.events.onLanternHit?.(impulse, knockedPlate);
          }
        }
      } else if (!l.hit && !l.dodged && dzLantern < -0.9) {
        l.dodged = true;
        this.lanternsDodged += 1;
        const bonus = this.registerTrickInCombo('STUNT DODGE', 65, modeBonus);
        this.events.onLanternDodge?.(bonus);
      }
    }
    this.lanterns = this.lanterns.filter((l) => l.z > this.meters - 12);

    // Prune passed narrow rail sections & checkpoint platforms
    this.narrowRails = this.narrowRails.filter((r) => r.endZ > this.meters - 14);
    this.checkpoints = this.checkpoints.filter((cp) => cp.endZ > this.meters - 24);
  }

  private updateWind(dt: number): void {
    const def = this.currentLevelDef;
    if (this.heavyGaleCooldown > 0) {
      this.heavyGaleCooldown = Math.max(0, this.heavyGaleCooldown - dt);
    }

    if (this.windTelegraphTimer > 0) {
      // Pre-gust / pre-squall / pre-SUPER-GALE telegraph wind-up (~0.85-1.1s)
      this.windTelegraphTimer -= dt;
      const totalCue = Math.max(0.4, this.windTelegraphDuration);
      const progress = 1 - Math.max(0, this.windTelegraphTimer) / totalCue;
      this.windTelegraph = this.pendingWindDir * (0.30 + progress * 0.70);

      if (this.windTelegraphTimer <= 0) {
        const wasSquallReversal = this.pendingSquallReversal;
        const wasHeavyGale = this.pendingHeavyGale;
        this.windTelegraph = 0;
        this.windTelegraphSquall = false;
        this.windTelegraphHeavy = false;
        this.pendingSquallReversal = false;
        this.pendingHeavyGale = false;
        this.heavyStormGustActive = wasHeavyGale;
        this.windTarget = this.pendingWindDir * this.pendingWindStrength;
        this.windDuration = wasHeavyGale
          ? 2.15 + this.rand() * 0.75
          : wasSquallReversal
            ? 1.15 + this.rand() * 0.75
            : (this.stormMode ? 1.85 : 1.75) + this.rand() * 1.35;
        this.windBurstTime = 0;
        if (!wasSquallReversal) {
          this.windReversalUsed = false;
        }
        if (wasHeavyGale) {
          this.heavyGaleCooldown = 7.5 + this.rand() * 4.5;
        }

        // Sharp initial sideways kick so gusts feel punchy and dynamic!
        const kickRatio = wasHeavyGale ? 0.66 : wasSquallReversal ? 0.50 : this.stormMode ? 0.56 : 0.30;
        this.windForce += this.pendingWindDir * this.pendingWindStrength * kickRatio;
        if (wasHeavyGale) {
          // Sudden extra lateral torque pulse testing the plate stack during a SUPER GALE
          this.tiltVelocity += this.pendingWindDir * 0.24;
        }
        if (!wasSquallReversal) {
          this.events.onWindGustStart?.(this.pendingWindDir, this.pendingWindStrength);
        }
        this.events.onWindGustImpact?.(
          this.pendingWindDir,
          this.pendingWindStrength,
          wasSquallReversal,
          wasHeavyGale
        );
      }
    } else if (this.windDuration > 0) {
      this.windDuration -= dt;
      this.windBurstTime += dt;

      // Dynamic stormy squall micro-surges and telegraphed mid-gust direction reversal!
      if (this.stormMode && !this.heavyStormGustActive) {
        if (
          !this.windReversalUsed &&
          this.windBurstTime > 0.72 &&
          this.windDuration > 0.65 &&
          this.rand() < dt * 0.45
        ) {
          this.windReversalUsed = true;
          this.pendingWindDir = -this.pendingWindDir;
          this.pendingWindStrength = Math.min(2.95, this.pendingWindStrength * 0.94);
          this.pendingSquallReversal = true;
          this.pendingHeavyGale = false;
          this.windTelegraphSquall = true;
          this.windTelegraphHeavy = false;
          this.windTelegraphDuration = 0.85;
          this.windTelegraphTimer = 0.85;
          this.windDuration = 0;
          // Gently ease the outgoing gust while telegraphing the sudden opposite squall shift
          this.windTarget *= 0.25;
          this.windTelegraph = this.pendingWindDir * 0.35;
          this.events.onWindTelegraph?.(this.pendingWindDir, this.pendingWindStrength, true, false);
        }
      }

      if (this.windDuration <= 0 && this.windTelegraphTimer <= 0) {
        if (this.heavyStormGustActive) {
          this.heavyStormGustActive = false;
          const galeBonus = Math.round(180 * (this.unicycleMode ? 1.25 : 1.0) * this.goldenMultiplier);
          this.score += galeBonus;
          this.events.onHeavyStormGustSurvived?.(galeBonus);
        }
        this.windTarget = 0;
        if (this.dailyChallenge && this.dailyChallenge.windSchedule.length > 0) {
          const nextStep =
            this.dailyChallenge.windSchedule[this.dailyWindCursor % this.dailyChallenge.windSchedule.length];
          this.windTimer = Math.max(0.65, nextStep.gap / Math.max(1, def.windFreqMult * 0.85));
        } else {
          const baseGap = (this.stormMode ? 1.05 : 3.4) / def.windFreqMult;
          this.windTimer = Math.max(0.65, baseGap) + this.rand() * (this.stormMode ? 1.05 : 1.8);
        }
      }
    } else {
      this.windTelegraph = 0;
      this.windTelegraphSquall = false;
      this.windTelegraphHeavy = false;
      this.heavyStormGustActive = false;
      this.windTimer -= dt;
      if (this.windTimer <= 0) {
        let dir: number;
        let strength: number;
        let isSquallReversal = false;
        let isHeavyGale = false;

        if (this.dailyChallenge && this.dailyChallenge.windSchedule.length > 0) {
          const step =
            this.dailyChallenge.windSchedule[this.dailyWindCursor % this.dailyChallenge.windSchedule.length];
          this.dailyWindCursor += 1;
          dir = step.dir;
          strength = Math.min(2.9, step.strength * Math.max(0.95, def.windStrengthMult * 0.92));
          isSquallReversal = step.reversal;
        } else {
          dir =
            this.stormMode || this.level >= 4 || this.unicycleMode
              ? (this.windAlternator = -this.windAlternator)
              : (this.rand() < 0.5 ? -1 : 1);
          // Occasional sudden Heavy Storm Gust ("SUPER GALE!") during Stormy Weather mode
          if (this.stormMode && this.heavyGaleCooldown <= 0 && this.rand() < 0.42) {
            isHeavyGale = true;
            const galeBase = 2.45 + this.rand() * 0.55;
            strength = Math.min(3.55, galeBase * Math.max(1.0, def.windStrengthMult * 0.95));
          } else {
            const baseStrength = this.stormMode
              ? 1.56 + this.rand() * 0.76
              : 0.80 + this.rand() * 0.44;
            strength = Math.min(this.stormMode ? 2.95 : 2.65, baseStrength * def.windStrengthMult);
          }
        }

        this.pendingWindDir = dir;
        this.pendingWindStrength = strength;
        this.pendingSquallReversal = isSquallReversal;
        this.pendingHeavyGale = isHeavyGale;
        this.windTelegraphSquall = isSquallReversal;
        this.windTelegraphHeavy = isHeavyGale;
        this.windTelegraphDuration = isHeavyGale ? 0.96 : this.stormMode || isSquallReversal ? 0.90 : 1.08;
        this.windTelegraphTimer = this.windTelegraphDuration;
        this.windTelegraph = dir * (isHeavyGale ? 0.55 : 0.32);
        this.events.onWindTelegraph?.(dir, strength, isSquallReversal, isHeavyGale);
      }
    }

    // Active turbulent gust target during stormy bursts (stronger buffeting during SUPER GALE)
    let effectiveTarget = this.windTarget;
    if (this.windDuration > 0 && (this.stormMode || this.rainIntensity > 0.5)) {
      const surge =
        Math.sin(this.windBurstTime * (this.heavyStormGustActive ? 9.8 : 7.8)) * 0.28 +
        Math.cos(this.windBurstTime * (this.heavyStormGustActive ? 15.2 : 12.6)) * 0.16;
      const surgeMult = this.heavyStormGustActive ? 1.55 : this.stormMode ? 1.15 : 0.65;
      effectiveTarget += Math.sign(this.windTarget) * surge * surgeMult;
    }

    const isAttacking = Math.abs(effectiveTarget) > Math.abs(this.windForce);
    const rampSpeed = this.stormMode
      ? isAttacking
        ? 9.2
        : 3.4
      : isAttacking
        ? 5.2
        : 3.0;
    this.windForce += (effectiveTarget - this.windForce) * Math.min(1, dt * rampSpeed);
  }
}
