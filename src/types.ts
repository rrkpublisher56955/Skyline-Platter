export type GameScreen = 'title' | 'playing' | 'gameover';

export type AvatarVariantId =
  | 'classic'
  | 'bistro'
  | 'neon'
  | 'acrobat'
  | 'storm_raincoat'
  | 'golden_tuxedo'
  | 'royal_cape';

export type ChefHatId =
  | 'classic_toque'
  | 'traffic_cone'
  | 'propeller_cap'
  | 'pizza_box'
  | 'sombrero'
  | 'golden_crown'
  | 'neon_visor'
  | 'royal_beret';

export type TrayDesignId = 'porcelain_classic' | 'copper_bistro' | 'obsidian_gold' | 'holographic_neon';

export type MilestoneType =
  | 'default'
  | 'distance'
  | 'score'
  | 'flip_combo'
  | 'trick_streak'
  | 'daily_complete'
  | 'trick_gates';

export type GhostModeId = 'off' | 'personal_best' | 'chef_marco' | 'skyline_pro' | 'daily_ace';

export interface GhostFrame {
  t: number;
  m: number;
  tilt: number;
  slip: number;
  jumpY: number;
  oneFoot: number;
  plates: number;
  flip: number;
}

export interface GhostRecording {
  name: string;
  targetMeters: number;
  score: number;
  variant: AvatarVariantId;
  hat: ChefHatId;
  frames: GhostFrame[];
}

export type SkyTheme = 'sunset' | 'night';

export interface AvatarVariant {
  id: AvatarVariantId;
  name: string;
  swatchHex: string;
  jacket: number;
  accent: number;
  pants: number;
  hat: number;
  skin: number;
  shoe: number;
  metal: number;
  unlockLabel: string;
  milestoneType: MilestoneType;
  milestoneValue: number;
}

export interface HatDefinition {
  id: ChefHatId;
  name: string;
  swatchHex: string;
  unlockLabel: string;
  milestoneType: MilestoneType;
  milestoneValue: number;
}

export interface TrayDefinition {
  id: TrayDesignId;
  name: string;
  swatchHex: string;
  unlockLabel: string;
  milestoneType: MilestoneType;
  milestoneValue: number;
}

export const AVATAR_VARIANTS: AvatarVariant[] = [
  {
    id: 'classic',
    name: 'Classic Whites',
    swatchHex: '#e63946',
    jacket: 0xf7f5ef,
    accent: 0xd9262e,
    pants: 0x262a38,
    hat: 0xffffff,
    skin: 0xe3b18a,
    shoe: 0x1e1a1a,
    metal: 0xf2c94c,
    unlockLabel: 'Starter',
    milestoneType: 'default',
    milestoneValue: 0,
  },
  {
    id: 'bistro',
    name: 'Bistro Gold',
    swatchHex: '#f4a226',
    jacket: 0xf0a830,
    accent: 0x1f3254,
    pants: 0x1d2330,
    hat: 0x2a2f3d,
    skin: 0xc98a63,
    shoe: 0x2b1d14,
    metal: 0xffe082,
    unlockLabel: 'Starter',
    milestoneType: 'default',
    milestoneValue: 0,
  },
  {
    id: 'neon',
    name: 'Neon Cyberpunk',
    swatchHex: '#00f5ff',
    jacket: 0x141b34,
    accent: 0xff2bd6,
    pants: 0x111326,
    hat: 0x1a2240,
    skin: 0xf0c4a0,
    shoe: 0x0e101c,
    metal: 0x00f5ff,
    unlockLabel: '1,500 Score',
    milestoneType: 'score',
    milestoneValue: 1500,
  },
  {
    id: 'storm_raincoat',
    name: 'Stormy Raincoat',
    swatchHex: '#ffcf24',
    jacket: 0xffc412,
    accent: 0x2088ff,
    pants: 0x1b2b3d,
    hat: 0xffcf24,
    skin: 0xd9a17a,
    shoe: 0x16202a,
    metal: 0xd8f3ff,
    unlockLabel: '150m Walk',
    milestoneType: 'distance',
    milestoneValue: 150,
  },
  {
    id: 'acrobat',
    name: 'Sunset Acrobat',
    swatchHex: '#c84b9e',
    jacket: 0x6e2466,
    accent: 0xff8c42,
    pants: 0x291433,
    hat: 0xffc86b,
    skin: 0x9b684a,
    shoe: 0x2a1420,
    metal: 0xffcf70,
    unlockLabel: '3,000 Score',
    milestoneType: 'score',
    milestoneValue: 3000,
  },
  {
    id: 'golden_tuxedo',
    name: 'Golden Tuxedo',
    swatchHex: '#ffd166',
    jacket: 0x16141e,
    accent: 0xffcf48,
    pants: 0x121018,
    hat: 0x1b1824,
    skin: 0xe3b18a,
    shoe: 0x0e0c12,
    metal: 0xffe27a,
    unlockLabel: '5,000 Score',
    milestoneType: 'score',
    milestoneValue: 5000,
  },
  {
    id: 'royal_cape',
    name: 'Royal Cape',
    swatchHex: '#b81d46',
    jacket: 0x5c1130,
    accent: 0xffd166,
    pants: 0x220c1c,
    hat: 0x8c1848,
    skin: 0xd49d76,
    shoe: 0x1c0d14,
    metal: 0xffe066,
    unlockLabel: 'Daily Challenge',
    milestoneType: 'daily_complete',
    milestoneValue: 1,
  },
];

export const CHEF_HATS: HatDefinition[] = [
  {
    id: 'classic_toque',
    name: 'Classic Toque',
    swatchHex: '#f8f5ee',
    unlockLabel: 'Starter',
    milestoneType: 'default',
    milestoneValue: 0,
  },
  {
    id: 'traffic_cone',
    name: 'Traffic Cone',
    swatchHex: '#ff6b1a',
    unlockLabel: '1,000 Score',
    milestoneType: 'score',
    milestoneValue: 1000,
  },
  {
    id: 'propeller_cap',
    name: 'Propeller Cap',
    swatchHex: '#2ec4ff',
    unlockLabel: '100m Walk',
    milestoneType: 'distance',
    milestoneValue: 100,
  },
  {
    id: 'pizza_box',
    name: 'Pizza Box Hat',
    swatchHex: '#d9a066',
    unlockLabel: 'Daily Challenge',
    milestoneType: 'daily_complete',
    milestoneValue: 1,
  },
  {
    id: 'sombrero',
    name: 'Towering Sombrero',
    swatchHex: '#f4b942',
    unlockLabel: '2,500 Score',
    milestoneType: 'score',
    milestoneValue: 2500,
  },
  {
    id: 'golden_crown',
    name: 'Royal Crown',
    swatchHex: '#ffd166',
    unlockLabel: '200m Walk',
    milestoneType: 'distance',
    milestoneValue: 200,
  },
  {
    id: 'neon_visor',
    name: 'Neon Visor',
    swatchHex: '#00f5ff',
    unlockLabel: '3x Flip Combo',
    milestoneType: 'flip_combo',
    milestoneValue: 3,
  },
  {
    id: 'royal_beret',
    name: 'Royal Beret',
    swatchHex: '#9d2b5c',
    unlockLabel: '350m Walk',
    milestoneType: 'distance',
    milestoneValue: 350,
  },
];

export const TRAY_DESIGNS: TrayDefinition[] = [
  {
    id: 'porcelain_classic',
    name: 'Porcelain Classic',
    swatchHex: '#e6ebf2',
    unlockLabel: 'Starter',
    milestoneType: 'default',
    milestoneValue: 0,
  },
  {
    id: 'copper_bistro',
    name: 'Copper Bistro',
    swatchHex: '#d97b4a',
    unlockLabel: '5x Trick Streak',
    milestoneType: 'trick_streak',
    milestoneValue: 5,
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    swatchHex: '#25212c',
    unlockLabel: '250m Walk',
    milestoneType: 'distance',
    milestoneValue: 250,
  },
  {
    id: 'holographic_neon',
    name: 'Holo Neon',
    swatchHex: '#ff2bd6',
    unlockLabel: '500m Walk',
    milestoneType: 'distance',
    milestoneValue: 500,
  },
];

export type PlatePatternId =
  | 'solid'
  | 'rim_stripe'
  | 'spiral'
  | 'polka_dots'
  | 'checkered'
  | 'starburst'
  | 'prism_ring'
  | 'skyline_star'
  | 'neon_vortex';

export type PlateFinishId = 'porcelain' | 'metallic' | 'neon';

export interface CustomPlateConfig {
  pattern: PlatePatternId;
  primaryColor: string;
  accentColor: string;
  finish: PlateFinishId;
}

export const DEFAULT_CUSTOM_PLATE: CustomPlateConfig = {
  pattern: 'rim_stripe',
  primaryColor: '#f5efe6',
  accentColor: '#dca93a',
  finish: 'porcelain',
};

export interface PlatePatternDef {
  id: PlatePatternId;
  name: string;
  unlockGates: number;
  swatchHex: string;
  unlockLabel: string;
}

export const PLATE_PATTERNS: PlatePatternDef[] = [
  { id: 'solid', name: 'Solid', unlockGates: 0, swatchHex: '#f5efe6', unlockLabel: 'Starter' },
  { id: 'rim_stripe', name: 'Rim Stripe', unlockGates: 0, swatchHex: '#dca93a', unlockLabel: 'Starter' },
  { id: 'spiral', name: 'Spiral', unlockGates: 0, swatchHex: '#d7e2ec', unlockLabel: 'Starter' },
  { id: 'polka_dots', name: 'Polka Dots', unlockGates: 0, swatchHex: '#e8a298', unlockLabel: 'Starter' },
  { id: 'checkered', name: 'Checkered', unlockGates: 0, swatchHex: '#1e2749', unlockLabel: 'Starter' },
  { id: 'starburst', name: 'Starburst', unlockGates: 0, swatchHex: '#e6b83a', unlockLabel: 'Starter' },
  { id: 'prism_ring', name: 'Prism Ring', unlockGates: 1, swatchHex: '#00f5ff', unlockLabel: '1 Trick Gate' },
  { id: 'skyline_star', name: 'Skyline Star', unlockGates: 3, swatchHex: '#ffd166', unlockLabel: '3 Trick Gates' },
  { id: 'neon_vortex', name: 'Neon Vortex', unlockGates: 5, swatchHex: '#ff2bd6', unlockLabel: '5 Trick Gates' },
];

export const DEFAULT_UNLOCKED_PLATE_PATTERNS: PlatePatternId[] = PLATE_PATTERNS
  .filter((p) => p.unlockGates === 0)
  .map((p) => p.id);

export const PLATE_FINISHES: Array<{ id: PlateFinishId; name: string; badge: string }> = [
  { id: 'porcelain', name: 'Porcelain', badge: 'Gloss' },
  { id: 'metallic', name: 'Shiny Metallic', badge: 'Chrome / Gold' },
  { id: 'neon', name: 'Glowing Neon', badge: 'Emissive' },
];

export const PLATE_COLOR_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Porcelain Ivory', hex: '#f5efe6' },
  { name: 'Bistro Crimson', hex: '#d9262e' },
  { name: '24K Gold', hex: '#e6b83a' },
  { name: 'Rose Gold', hex: '#e8a298' },
  { name: 'Chrome Silver', hex: '#d7e2ec' },
  { name: 'Midnight Indigo', hex: '#1e2749' },
  { name: 'Cyber Cyan', hex: '#00f0ff' },
  { name: 'Neon Magenta', hex: '#ff2bd6' },
];

export const PLATE_PRESETS: Array<{ name: string; config: CustomPlateConfig }> = [
  {
    name: 'Classic Bistro',
    config: { pattern: 'rim_stripe', primaryColor: '#f5efe6', accentColor: '#dca93a', finish: 'porcelain' },
  },
  {
    name: 'Rose Gold',
    config: { pattern: 'starburst', primaryColor: '#e8a298', accentColor: '#fff1e6', finish: 'metallic' },
  },
  {
    name: 'Chrome Spiral',
    config: { pattern: 'spiral', primaryColor: '#d7e2ec', accentColor: '#1e2749', finish: 'metallic' },
  },
  {
    name: 'Cyber Neon',
    config: { pattern: 'checkered', primaryColor: '#1a1033', accentColor: '#00f0ff', finish: 'neon' },
  },
];

export interface UnlockNotification {
  category: 'outfit' | 'hat' | 'tray' | 'plate_pattern';
  id: string;
  name: string;
  swatchHex: string;
  reason: string;
}

export type ProgressionPhase = 'sunset' | 'crosswind' | 'rain' | 'storm' | 'unicycle';

export interface LevelDefinition {
  level: number;
  name: string;
  startMeters: number;
  targetMeters: number;
  speedBonus: number;
  windStrengthMult: number;
  windFreqMult: number;
  birdSpacing: number;
  lanternSpacing: number; // 0 = disabled
  lanternSpeedMult: number;
  narrowRailChance: number; // 0..1
  autoRain: number; // 0..1 baseline weather shift
  autoNight: number; // 0..1 baseline twilight/night shift
  unlockUnicycle: boolean;
}

export interface LeaderboardEntry {
  meters: number;
  plates: number;
  score: number;
  level: number;
  variant: AvatarVariantId;
}

export type DailyModifierId =
  | 'slippery_rail'
  | 'gusty_squalls'
  | 'unicycle_stretch'
  | 'golden_rush'
  | 'narrow_gauntlet'
  | 'lantern_blitz';

export interface DailyModifierDef {
  id: DailyModifierId;
  name: string;
  icon: string;
  shortDesc: string;
  scoreMult: number;
}

export interface DailyWindStep {
  dir: number; // -1 or +1
  strength: number;
  duration: number;
  gap: number;
  reversal: boolean;
}

export interface DailyChallengeConfig {
  dateKey: string;
  seed: number;
  title: string;
  modifiers: DailyModifierDef[];
  windPatternName: string;
  windSchedule: DailyWindStep[];
  skyTheme: SkyTheme;
  totalScoreMult: number;
}

export interface DailyPlayerRecord {
  dateKey: string;
  meters: number;
  plates: number;
  score: number;
  level: number;
}

export interface DailyLeaderboardEntry {
  rank: number;
  handle: string;
  meters: number;
  plates: number;
  score: number;
  isPlayer: boolean;
}

export interface SaveData {
  schemaVersion: number;
  bestMeters: number;
  bestScore: number;
  bestLevel: number;
  bestFlipCombo: number;
  bestTrickStreak: number;
  totalTrickGatesCleared: number;
  dailyChallengesCompleted: number;
  selectedVariant: AvatarVariantId;
  selectedHat: ChefHatId;
  selectedTray: TrayDesignId;
  unlockedVariants: AvatarVariantId[];
  unlockedHats: ChefHatId[];
  unlockedTrays: TrayDesignId[];
  unlockedPlatePatterns: PlatePatternId[];
  leaderboard: LeaderboardEntry[];
  dailyRecords: Record<string, DailyPlayerRecord>;
  ghostMode: GhostModeId;
  personalBestGhost: GhostRecording | null;
  muted: boolean;
  stormMode: boolean;
  unicycleStart: boolean;
  skyTheme: SkyTheme;
  customPlate: CustomPlateConfig;
}

export type PhotoAnglePreset = 'default' | 'hero_low' | 'side_silhouette' | 'overhead';

export type VrSpectatorVantage = 'balcony' | 'side' | 'shoulder' | 'drone';

export interface MusicalChimeState {
  id: number;
  z: number;
  side: number; // -1 left, 0 center-underneath, +1 right
  noteIndex: number; // index into current jazz harmonic scale
  kind: 'chime' | 'bell';
  triggered: boolean;
  ringAnim: number; // 1 -> 0 decaying resonance & glow pulse
  swingPhase: number;
}

export interface CollectiblePlateState {
  id: number;
  z: number;
  yOffset: number;
  collected: boolean;
  collectAnim: number; // 0..1 swoop to tray
  isGolden?: boolean;
}

export interface BirdObstacleState {
  id: number;
  z: number;
  xOffset: number;
  state: 'approaching' | 'perched' | 'flushed';
  stateTime: number;
  wingPhase: number;
  jostled: boolean;
  flyDirX: number;
}

export interface SwoopingBirdState {
  id: number;
  z: number;
  startSide: number; // -1 from left -> right, +1 from right -> left
  x: number;
  y: number;
  apexHeight: number;
  progress: number; // 0..1 across swoop arc
  state: 'telegraph' | 'swooping' | 'departed';
  stateTime: number;
  wingPhase: number;
  telegraphPlayed: boolean;
  gustTriggered: boolean;
  dodged: boolean;
  gustDir: number; // localized wind torque direction (+1 right, -1 left)
  gustStrength: number;
}

export interface LanternObstacleState {
  id: number;
  z: number;
  pivotHeight: number;
  cordLength: number;
  phase: number;
  frequency: number;
  maxAngle: number;
  currentAngle: number;
  currentX: number;
  hit: boolean;
  dodged: boolean;
  jumpedOver?: boolean;
  hitFlash: number;
  colorIndex: number;
}

export interface NarrowRailSectionState {
  id: number;
  startZ: number;
  endZ: number;
}

export interface CheckpointPlatformState {
  id: number;
  index: number;
  startZ: number;
  endZ: number;
  restZ: number;
  reached: boolean;
  completed: boolean;
}

export type TrickGateChallengeType = 'any' | 'flip' | 'spin';

export interface TrickGateState {
  id: number;
  z: number;
  centerY: number;
  radius: number;
  challenge: TrickGateChallengeType;
  cleared: boolean;
  missed: boolean;
  clearAnim: number; // 1 -> 0 celebratory flash & ring expansion
  matchedTrick: boolean;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  score: number;
  lives: number;
  meters: number;
  plates: number;
  chimesPlayed: number;
  clutchSaves: number;
  level: number;
  levelName: string;
  levelProgress: number;
  nextLevelMeters: number;
  phase: ProgressionPhase;
  skyTheme: SkyTheme;
  nightBlend: number;
  stormMode: boolean;
  unicycleMode: boolean;
  unicycleStart: boolean;
  coopMode: boolean;
  dailyMode: boolean;
  dailyDate: string;
  dailyModifiers: DailyModifierId[];
  jazzLayer: number;
  jazzTension: number;
  p1Lean: number;
  p2Lean: number;
  onNarrowRail: boolean;
  checkpointResting: boolean;
  checkpointIndex: number;
  checkpointsReached: number;
  bankedScore: number;
  lastCheckpointBonus: number;
  lanternsDodged: number;
  lanternJumps: number;
  swoopBirdsDodged: number;
  swoopTelegraph: number;
  flipsLanded: number;
  flipCombo: number;
  trickStreak: number;
  oneFootActive: boolean;
  oneFootBlend: number;
  trickComboCount: number;
  trickComboMultiplier: number;
  trickComboBank: number;
  trickComboTimer: number;
  trickComboLastName: string;
  celebrationActive: boolean;
  weatherAudioIntensity: number;
  jumpY: number;
  isAirborne: boolean;
  flipActive: boolean;
  flipProgress: number;
  spinActive: boolean;
  spinProgress: number;
  spinDir: number;
  spinsLanded: number;
  unicycleTricksLanded: number;
  rainIntensity: number;
  lightningFlash: number;
  lightningBoltSide: number;
  tiltAngle: number;
  tiltVelocity: number;
  maxTiltAngle: number;
  windForce: number;
  windTelegraph: number;
  windTelegraphSquall: boolean;
  windTelegraphHeavy: boolean;
  heavyStormGustActive: boolean;
  lastAudioPan: number;
  photoMode: boolean;
  vrSpectatorMode: boolean;
  vrXrPresenting: boolean;
  vrAutoBalance: boolean;
  vrVantage: VrSpectatorVantage;
  vrYaw: number;
  vrPitch: number;
  vrGyroEnabled: boolean;
  goldenPlates: number;
  goldenMultiplier: number;
  goldenBoostTimer: number;
  camShake: number;
  slowMoActive: boolean;
  slowMoKind: 'clutch' | 'combo';
  slowMoStrength: number;
  slowMoCamStrength: number;
  timeScale: number;
  pedalMomentum: number;
  pedalCadence: number;
  pauseMenuOpen: boolean;
  plateDesignerOpen: boolean;
  ghostMode: GhostModeId;
  ghostActive: boolean;
  ghostName: string;
  ghostDeltaMeters: number;
  speed: number;
  variant: AvatarVariantId;
  hat: ChefHatId;
  tray: TrayDesignId;
  customPlate: CustomPlateConfig;
  unlockedVariants: AvatarVariantId[];
  unlockedHats: ChefHatId[];
  unlockedTrays: TrayDesignId[];
  unlockedPlatePatterns: PlatePatternId[];
  trickGatesCleared: number;
  totalTrickGatesCleared: number;
  dailyChallengesCompleted: number;
  player: { x: number; y: number; z: number; tilt: number; speed: number };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(): void;
  triggerJump(): void;
  triggerSpin(dir?: number): void;
  pedalPump(): void;
  setPedalHold(held: boolean): void;
  setOneFootHold(held: boolean): void;
  triggerCelebration(duration?: number): void;
  triggerSlowMo(kind?: 'clutch' | 'combo'): void;
  spawnSwoopingBirdAhead(side?: number): void;
  spawnTrickGateAhead(challenge?: TrickGateChallengeType): void;
  openPauseMenu(): void;
  closePauseMenu(): void;
  openPlateDesigner(): void;
  closePlateDesigner(): void;
  setGhostMode(mode: GhostModeId): void;
  setVariant(id: AvatarVariantId): void;
  setHat(id: ChefHatId): void;
  setTray(id: TrayDesignId): void;
  setCustomPlate(cfg: Partial<CustomPlateConfig>): void;
  setStormMode(enabled: boolean): void;
  setUnicycleMode(enabled: boolean): void;
  setSkyTheme(theme: SkyTheme): void;
  setCoopMode(enabled: boolean): void;
  setDailyMode(enabled: boolean): void;
  jumpToLevel(level: number): void;
  jumpToCheckpoint(index?: number): void;
  continueCheckpoint(): void;
  enterPhotoMode(): void;
  exitPhotoMode(): void;
  setPhotoPreset(preset: PhotoAnglePreset): void;
  enterVrSpectator(): void;
  exitVrSpectator(): void;
  toggleVrSpectator(): void;
  setVrVantage(vantage: VrSpectatorVantage): void;
  setVrAutoBalance(enabled: boolean): void;
  setVrLook(yaw: number, pitch: number): void;
  triggerWindTelegraph(dir?: number, isSquall?: boolean): void;
  triggerHeavyStormGust(dir?: number): void;
  triggerLightningBolt(side?: number): void;
  spawnGoldenPlateAhead(): void;
  triggerFail(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
