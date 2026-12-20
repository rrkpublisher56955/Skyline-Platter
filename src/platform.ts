import {
  AVATAR_VARIANTS,
  AvatarVariantId,
  CHEF_HATS,
  ChefHatId,
  CustomPlateConfig,
  DEFAULT_CUSTOM_PLATE,
  DEFAULT_UNLOCKED_PLATE_PATTERNS,
  DailyPlayerRecord,
  GhostFrame,
  GhostModeId,
  GhostRecording,
  LeaderboardEntry,
  MilestoneType,
  PLATE_FINISHES,
  PLATE_PATTERNS,
  PlateFinishId,
  PlatePatternId,
  SaveData,
  SkyTheme,
  TRAY_DESIGNS,
  TrayDesignId,
  UnlockNotification,
} from './types';
import { ensureWellFormedUtf16, isSaveWithinSizeLimit, ytPlayables } from './ytPlayables';

const SAVE_KEY = 'skyline_platter_save_v2';

const DEFAULT_SAVE: SaveData = {
  schemaVersion: 7,
  bestMeters: 0,
  bestScore: 0,
  bestLevel: 1,
  bestFlipCombo: 0,
  bestTrickStreak: 0,
  totalTrickGatesCleared: 0,
  dailyChallengesCompleted: 0,
  selectedVariant: 'classic',
  selectedHat: 'classic_toque',
  selectedTray: 'porcelain_classic',
  unlockedVariants: ['classic', 'bistro'],
  unlockedHats: ['classic_toque'],
  unlockedTrays: ['porcelain_classic'],
  unlockedPlatePatterns: [...DEFAULT_UNLOCKED_PLATE_PATTERNS],
  leaderboard: [
    { meters: 245.0, plates: 14, score: 6400, level: 9, variant: 'acrobat' },
    { meters: 148.5, plates: 10, score: 3450, level: 6, variant: 'bistro' },
    { meters: 74.0, plates: 6, score: 1580, level: 3, variant: 'classic' },
  ],
  dailyRecords: {},
  ghostMode: 'chef_marco',
  personalBestGhost: null,
  muted: false,
  stormMode: false,
  unicycleStart: false,
  skyTheme: 'sunset',
  customPlate: { ...DEFAULT_CUSTOM_PLATE },
};

const VALID_VARIANT_IDS = new Set<AvatarVariantId>(AVATAR_VARIANTS.map((v) => v.id));
const VALID_HAT_IDS = new Set<ChefHatId>(CHEF_HATS.map((h) => h.id));
const VALID_TRAY_IDS = new Set<TrayDesignId>(TRAY_DESIGNS.map((t) => t.id));
const VALID_PLATE_PATTERNS = new Set<PlatePatternId>(PLATE_PATTERNS.map((p) => p.id));
const VALID_PLATE_FINISHES = new Set<PlateFinishId>(PLATE_FINISHES.map((f) => f.id));
const VALID_GHOST_MODES = new Set<GhostModeId>([
  'off',
  'personal_best',
  'chef_marco',
  'skyline_pro',
  'daily_ace',
]);

const memoryFallback = new Map<string, string>();

function validHexColor(v: unknown, fallback: string): string {
  if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())) {
    return v.trim().toLowerCase();
  }
  return fallback;
}

function hydrateCustomPlate(raw: unknown): CustomPlateConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CUSTOM_PLATE };
  const p = raw as Record<string, unknown>;
  const pattern =
    typeof p.pattern === 'string' && VALID_PLATE_PATTERNS.has(p.pattern as PlatePatternId)
      ? (p.pattern as PlatePatternId)
      : DEFAULT_CUSTOM_PLATE.pattern;
  const finish =
    typeof p.finish === 'string' && VALID_PLATE_FINISHES.has(p.finish as PlateFinishId)
      ? (p.finish as PlateFinishId)
      : DEFAULT_CUSTOM_PLATE.finish;
  return {
    pattern,
    primaryColor: validHexColor(p.primaryColor, DEFAULT_CUSTOM_PLATE.primaryColor),
    accentColor: validHexColor(p.accentColor, DEFAULT_CUSTOM_PLATE.accentColor),
    finish,
  };
}

function validVariant(v: unknown): AvatarVariantId {
  if (typeof v === 'string' && VALID_VARIANT_IDS.has(v as AvatarVariantId)) {
    return v as AvatarVariantId;
  }
  return 'classic';
}

function validHat(v: unknown): ChefHatId {
  if (typeof v === 'string' && VALID_HAT_IDS.has(v as ChefHatId)) {
    return v as ChefHatId;
  }
  return 'classic_toque';
}

function validTray(v: unknown): TrayDesignId {
  if (typeof v === 'string' && VALID_TRAY_IDS.has(v as TrayDesignId)) {
    return v as TrayDesignId;
  }
  return 'porcelain_classic';
}

function validSkyTheme(v: unknown): SkyTheme {
  return v === 'night' ? 'night' : 'sunset';
}

function validGhostMode(v: unknown): GhostModeId {
  if (typeof v === 'string' && VALID_GHOST_MODES.has(v as GhostModeId)) {
    return v as GhostModeId;
  }
  return 'chef_marco';
}

function hydrateGhost(raw: unknown): GhostRecording | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  if (!Array.isArray(g.frames) || g.frames.length < 2) return null;
  const frames: GhostFrame[] = [];
  for (const rf of g.frames) {
    if (!rf || typeof rf !== 'object') continue;
    const f = rf as Record<string, unknown>;
    const t = Number(f.t);
    const m = Number(f.m);
    if (!Number.isFinite(t) || !Number.isFinite(m)) continue;
    frames.push({
      t,
      m,
      tilt: Number.isFinite(Number(f.tilt)) ? Number(f.tilt) : 0,
      slip: Number.isFinite(Number(f.slip)) ? Number(f.slip) : 0,
      jumpY: Number.isFinite(Number(f.jumpY)) ? Math.max(0, Number(f.jumpY)) : 0,
      oneFoot: Number.isFinite(Number(f.oneFoot)) ? Math.max(0, Math.min(1, Number(f.oneFoot))) : 0,
      plates: Number.isFinite(Number(f.plates)) ? Math.max(1, Math.floor(Number(f.plates))) : 3,
      flip: Number.isFinite(Number(f.flip)) ? Math.max(0, Math.min(1, Number(f.flip))) : 0,
    });
    if (frames.length >= 650) break;
  }
  if (frames.length < 2) return null;
  return {
    name: typeof g.name === 'string' && g.name.length > 0 ? g.name.slice(0, 24) : 'Your Best',
    targetMeters: Number.isFinite(Number(g.targetMeters)) ? Math.max(0, Number(g.targetMeters)) : frames[frames.length - 1].m,
    score: Number.isFinite(Number(g.score)) ? Math.max(0, Math.floor(Number(g.score))) : 0,
    variant: validVariant(g.variant),
    hat: validHat(g.hat),
    frames,
  };
}

function meetsMilestone(
  type: MilestoneType,
  value: number,
  stats: {
    meters: number;
    score: number;
    flipCombo: number;
    trickStreak: number;
    dailyCompleted: number;
  }
): boolean {
  switch (type) {
    case 'default':
      return true;
    case 'distance':
      return stats.meters >= value;
    case 'score':
      return stats.score >= value;
    case 'flip_combo':
      return stats.flipCombo >= value;
    case 'trick_streak':
      return stats.trickStreak >= value;
    case 'daily_complete':
      return stats.dailyCompleted >= value;
    default:
      return false;
  }
}

function hydrateSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const obj = raw as Record<string, unknown>;
  const rawBoard = Array.isArray(obj.leaderboard) ? obj.leaderboard : DEFAULT_SAVE.leaderboard;
  const leaderboard: LeaderboardEntry[] = rawBoard
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => ({
      meters: Number.isFinite(Number(e.meters)) ? Math.max(0, Number(e.meters)) : 0,
      plates: Number.isFinite(Number(e.plates)) ? Math.max(0, Math.floor(Number(e.plates))) : 0,
      score: Number.isFinite(Number(e.score)) ? Math.max(0, Math.floor(Number(e.score))) : 0,
      level: Number.isFinite(Number(e.level)) ? Math.max(1, Math.floor(Number(e.level))) : 1,
      variant: validVariant(e.variant),
    }))
    .sort((a, b) => b.meters - a.meters)
    .slice(0, 5);

  const dailyRecords: Record<string, DailyPlayerRecord> = {};
  if (obj.dailyRecords && typeof obj.dailyRecords === 'object') {
    for (const [k, val] of Object.entries(obj.dailyRecords as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const r = val as Record<string, unknown>;
      dailyRecords[k] = {
        dateKey: typeof r.dateKey === 'string' ? r.dateKey : k,
        meters: Number.isFinite(Number(r.meters)) ? Math.max(0, Number(r.meters)) : 0,
        plates: Number.isFinite(Number(r.plates)) ? Math.max(0, Math.floor(Number(r.plates))) : 0,
        score: Number.isFinite(Number(r.score)) ? Math.max(0, Math.floor(Number(r.score))) : 0,
        level: Number.isFinite(Number(r.level)) ? Math.max(1, Math.floor(Number(r.level))) : 1,
      };
    }
  }

  const bestMeters = Number.isFinite(Number(obj.bestMeters)) ? Math.max(0, Number(obj.bestMeters)) : 0;
  const bestScore = Number.isFinite(Number(obj.bestScore)) ? Math.max(0, Math.floor(Number(obj.bestScore))) : 0;
  const bestFlipCombo = Number.isFinite(Number(obj.bestFlipCombo)) ? Math.max(0, Math.floor(Number(obj.bestFlipCombo))) : 0;
  const bestTrickStreak = Number.isFinite(Number(obj.bestTrickStreak)) ? Math.max(0, Math.floor(Number(obj.bestTrickStreak))) : 0;
  const totalTrickGatesCleared = Number.isFinite(Number(obj.totalTrickGatesCleared))
    ? Math.max(0, Math.floor(Number(obj.totalTrickGatesCleared)))
    : 0;
  const dailyChallengesCompleted = Math.max(
    Object.keys(dailyRecords).length,
    Number.isFinite(Number(obj.dailyChallengesCompleted))
      ? Math.max(0, Math.floor(Number(obj.dailyChallengesCompleted)))
      : 0
  );

  const stats = {
    meters: bestMeters,
    score: bestScore,
    flipCombo: bestFlipCombo,
    trickStreak: bestTrickStreak,
    dailyCompleted: dailyChallengesCompleted,
  };

  const unlockedVariantsSet = new Set<AvatarVariantId>(['classic', 'bistro']);
  if (Array.isArray(obj.unlockedVariants)) {
    for (const v of obj.unlockedVariants) {
      if (typeof v === 'string' && VALID_VARIANT_IDS.has(v as AvatarVariantId)) {
        unlockedVariantsSet.add(v as AvatarVariantId);
      }
    }
  }
  for (const v of AVATAR_VARIANTS) {
    if (meetsMilestone(v.milestoneType, v.milestoneValue, stats)) {
      unlockedVariantsSet.add(v.id);
    }
  }

  const unlockedHatsSet = new Set<ChefHatId>(['classic_toque']);
  if (Array.isArray(obj.unlockedHats)) {
    for (const h of obj.unlockedHats) {
      if (typeof h === 'string' && VALID_HAT_IDS.has(h as ChefHatId)) {
        unlockedHatsSet.add(h as ChefHatId);
      }
    }
  }
  for (const h of CHEF_HATS) {
    if (meetsMilestone(h.milestoneType, h.milestoneValue, stats)) {
      unlockedHatsSet.add(h.id);
    }
  }

  const unlockedTraysSet = new Set<TrayDesignId>(['porcelain_classic']);
  if (Array.isArray(obj.unlockedTrays)) {
    for (const t of obj.unlockedTrays) {
      if (typeof t === 'string' && VALID_TRAY_IDS.has(t as TrayDesignId)) {
        unlockedTraysSet.add(t as TrayDesignId);
      }
    }
  }
  for (const t of TRAY_DESIGNS) {
    if (meetsMilestone(t.milestoneType, t.milestoneValue, stats)) {
      unlockedTraysSet.add(t.id);
    }
  }

  const unlockedPlatePatternsSet = new Set<PlatePatternId>(DEFAULT_UNLOCKED_PLATE_PATTERNS);
  if (Array.isArray(obj.unlockedPlatePatterns)) {
    for (const pat of obj.unlockedPlatePatterns) {
      if (typeof pat === 'string' && VALID_PLATE_PATTERNS.has(pat as PlatePatternId)) {
        unlockedPlatePatternsSet.add(pat as PlatePatternId);
      }
    }
  }
  for (const pat of PLATE_PATTERNS) {
    if (pat.unlockGates <= totalTrickGatesCleared) {
      unlockedPlatePatternsSet.add(pat.id);
    }
  }

  const selectedVariant = validVariant(obj.selectedVariant);
  const selectedHat = validHat(obj.selectedHat);
  const selectedTray = validTray(obj.selectedTray);
  const hydratedPlate = hydrateCustomPlate(obj.customPlate);
  if (!unlockedPlatePatternsSet.has(hydratedPlate.pattern)) {
    hydratedPlate.pattern = DEFAULT_CUSTOM_PLATE.pattern;
  }

  return {
    schemaVersion: 7,
    bestMeters,
    bestScore,
    bestLevel: Number.isFinite(Number(obj.bestLevel)) ? Math.max(1, Math.floor(Number(obj.bestLevel))) : 1,
    bestFlipCombo,
    bestTrickStreak,
    totalTrickGatesCleared,
    dailyChallengesCompleted,
    selectedVariant: unlockedVariantsSet.has(selectedVariant) ? selectedVariant : 'classic',
    selectedHat: unlockedHatsSet.has(selectedHat) ? selectedHat : 'classic_toque',
    selectedTray: unlockedTraysSet.has(selectedTray) ? selectedTray : 'porcelain_classic',
    unlockedVariants: Array.from(unlockedVariantsSet),
    unlockedHats: Array.from(unlockedHatsSet),
    unlockedTrays: Array.from(unlockedTraysSet),
    unlockedPlatePatterns: Array.from(unlockedPlatePatternsSet),
    leaderboard: leaderboard.length > 0 ? leaderboard : structuredClone(DEFAULT_SAVE.leaderboard),
    dailyRecords,
    ghostMode: validGhostMode(obj.ghostMode),
    personalBestGhost: hydrateGhost(obj.personalBestGhost),
    muted: Boolean(obj.muted),
    stormMode: Boolean(obj.stormMode),
    unicycleStart: Boolean(obj.unicycleStart),
    skyTheme: validSkyTheme(obj.skyTheme),
    customPlate: hydratedPlate,
  };
}

export class PlatformStorage {
  private data: SaveData = structuredClone(DEFAULT_SAVE);
  private pendingSavePromise: Promise<void> | null = null;

  public getData(): SaveData {
    return this.data;
  }

  private serializeForCloud(): string {
    let payload: SaveData = this.data;
    let json = ensureWellFormedUtf16(JSON.stringify(payload));
    if (!isSaveWithinSizeLimit(json) && payload.personalBestGhost) {
      payload = { ...payload, personalBestGhost: null };
      json = ensureWellFormedUtf16(JSON.stringify(payload));
    }
    if (!isSaveWithinSizeLimit(json)) {
      payload = { ...payload, dailyRecords: {} };
      json = ensureWellFormedUtf16(JSON.stringify(payload));
    }
    return json;
  }

  public async load(): Promise<SaveData> {
    try {
      if (ytPlayables.isInPlayablesEnv()) {
        const raw = await ytPlayables.loadData(2500);
        if (raw) {
          this.data = hydrateSave(JSON.parse(raw));
          return this.data;
        }
        return this.data;
      }

      const pfStorage = (window as unknown as { pillowfort?: { storage?: { get: (k: string, d?: unknown) => Promise<unknown> } } }).pillowfort?.storage;
      if (pfStorage) {
        const raw = await Promise.race([
          pfStorage.get(SAVE_KEY, null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
        ]);
        if (raw) {
          this.data = hydrateSave(raw);
          return this.data;
        }
      } else {
        let str: string | null = null;
        try {
          str = window.localStorage.getItem(SAVE_KEY);
        } catch {
          str = memoryFallback.get(SAVE_KEY) ?? null;
        }
        if (str) {
          this.data = hydrateSave(JSON.parse(str));
          return this.data;
        }
      }
    } catch {
      ytPlayables.logWarning();
      // Fall back safely to defaults
    }
    return this.data;
  }

  public save(partial: Partial<SaveData>): void {
    this.data = hydrateSave({ ...this.data, ...partial });
    this.persistCurrent();
  }

  private persistCurrent(): void {
    try {
      if (ytPlayables.isInPlayablesEnv()) {
        const json = this.serializeForCloud();
        this.pendingSavePromise = ytPlayables.saveData(json).then(() => undefined);
        return;
      }

      const pfStorage = (window as unknown as { pillowfort?: { storage?: { set: (k: string, v: unknown) => Promise<void> } } }).pillowfort?.storage;
      if (pfStorage) {
        this.pendingSavePromise = pfStorage.set(SAVE_KEY, this.data);
      } else {
        const json = JSON.stringify(this.data);
        try {
          window.localStorage.setItem(SAVE_KEY, json);
        } catch {
          memoryFallback.set(SAVE_KEY, json);
        }
      }
    } catch {
      ytPlayables.logWarning();
      // Ignore storage write errors in restricted contexts
    }
  }

  /**
   * Immediately flushes current state to storage (used on ytgame.system.onPause).
   */
  public async flush(): Promise<void> {
    this.persistCurrent();
    if (this.pendingSavePromise) {
      try {
        await this.pendingSavePromise;
      } catch {
        // Best-effort flush before eviction
      }
    }
  }

  /**
   * Evaluates distance, score, flip combo, trick streak, and daily challenge milestones
   * and persists any newly unlocked costumes, funny hats, or trays.
   */
  public checkMilestones(
    meters: number,
    score: number,
    flipCombo: number,
    trickStreak: number,
    dailyCompleted = this.data.dailyChallengesCompleted
  ): UnlockNotification[] {
    const unlocked: UnlockNotification[] = [];
    const nextVariants = new Set<AvatarVariantId>(this.data.unlockedVariants);
    const nextHats = new Set<ChefHatId>(this.data.unlockedHats);
    const nextTrays = new Set<TrayDesignId>(this.data.unlockedTrays);

    const stats = {
      meters: Math.max(this.data.bestMeters, meters),
      score: Math.max(this.data.bestScore, Math.floor(score)),
      flipCombo: Math.max(this.data.bestFlipCombo, flipCombo),
      trickStreak: Math.max(this.data.bestTrickStreak, trickStreak),
      dailyCompleted: Math.max(this.data.dailyChallengesCompleted, dailyCompleted),
    };

    for (const v of AVATAR_VARIANTS) {
      if (nextVariants.has(v.id)) continue;
      if (meetsMilestone(v.milestoneType, v.milestoneValue, stats)) {
        nextVariants.add(v.id);
        unlocked.push({
          category: 'outfit',
          id: v.id,
          name: v.name,
          swatchHex: v.swatchHex,
          reason: v.unlockLabel,
        });
      }
    }

    for (const h of CHEF_HATS) {
      if (nextHats.has(h.id)) continue;
      if (meetsMilestone(h.milestoneType, h.milestoneValue, stats)) {
        nextHats.add(h.id);
        unlocked.push({
          category: 'hat',
          id: h.id,
          name: h.name,
          swatchHex: h.swatchHex,
          reason: h.unlockLabel,
        });
      }
    }

    for (const t of TRAY_DESIGNS) {
      if (nextTrays.has(t.id)) continue;
      if (meetsMilestone(t.milestoneType, t.milestoneValue, stats)) {
        nextTrays.add(t.id);
        unlocked.push({
          category: 'tray',
          id: t.id,
          name: t.name,
          swatchHex: t.swatchHex,
          reason: t.unlockLabel,
        });
      }
    }

    if (unlocked.length > 0) {
      this.save({
        bestMeters: Math.round(stats.meters * 10) / 10,
        bestScore: stats.score,
        bestFlipCombo: stats.flipCombo,
        bestTrickStreak: stats.trickStreak,
        dailyChallengesCompleted: stats.dailyCompleted,
        unlockedVariants: Array.from(nextVariants),
        unlockedHats: Array.from(nextHats),
        unlockedTrays: Array.from(nextTrays),
      });
    }

    return unlocked;
  }

  /**
   * Increments lifetime Trick Gate clears and unlocks any special plate patterns earned.
   */
  public recordTrickGateClear(): UnlockNotification[] {
    const nextTotal = this.data.totalTrickGatesCleared + 1;
    const nextPatterns = new Set<PlatePatternId>(this.data.unlockedPlatePatterns);
    const unlocked: UnlockNotification[] = [];

    for (const pat of PLATE_PATTERNS) {
      if (pat.unlockGates > 0 && !nextPatterns.has(pat.id) && nextTotal >= pat.unlockGates) {
        nextPatterns.add(pat.id);
        unlocked.push({
          category: 'plate_pattern',
          id: pat.id,
          name: pat.name,
          swatchHex: pat.swatchHex,
          reason: pat.unlockLabel,
        });
      }
    }

    this.save({
      totalTrickGatesCleared: nextTotal,
      unlockedPlatePatterns: Array.from(nextPatterns),
    });

    return unlocked;
  }

  public savePersonalBestGhost(recording: GhostRecording): void {
    this.save({ personalBestGhost: recording });
  }

  public recordRun(
    meters: number,
    plates: number,
    score: number,
    level: number,
    variant: AvatarVariantId,
    maxFlipCombo = 0,
    maxTrickStreak = 0
  ): { isNewBest: boolean; entry: LeaderboardEntry; newlyUnlocked: UnlockNotification[] } {
    const roundedMeters = Math.round(meters * 10) / 10;
    const flooredScore = Math.floor(score);
    const newlyUnlocked = this.checkMilestones(roundedMeters, flooredScore, maxFlipCombo, maxTrickStreak);
    const entry: LeaderboardEntry = {
      meters: roundedMeters,
      plates,
      score: flooredScore,
      level: Math.max(1, Math.floor(level)),
      variant,
    };
    const isNewBest = roundedMeters > this.data.bestMeters;
    const nextBoard = [...this.data.leaderboard, entry]
      .sort((a, b) => b.meters - a.meters)
      .slice(0, 5);
    this.save({
      bestMeters: Math.max(this.data.bestMeters, roundedMeters),
      bestScore: Math.max(this.data.bestScore, entry.score),
      bestLevel: Math.max(this.data.bestLevel, entry.level),
      bestFlipCombo: Math.max(this.data.bestFlipCombo, maxFlipCombo),
      bestTrickStreak: Math.max(this.data.bestTrickStreak, maxTrickStreak),
      leaderboard: nextBoard,
    });
    return { isNewBest, entry, newlyUnlocked };
  }

  public applyDoubleScoreBonus(
    meters: number,
    oldScore: number,
    newScore: number,
    dailyDateKey?: string
  ): UnlockNotification[] {
    const roundedMeters = Math.round(meters * 10) / 10;
    const flooredNew = Math.floor(newScore);
    const flooredOld = Math.floor(oldScore);
    const nextBoard = this.data.leaderboard.map((e) =>
      Math.abs(e.meters - roundedMeters) < 0.05 && e.score === flooredOld
        ? { ...e, score: flooredNew }
        : e
    );
    const nextDaily = { ...this.data.dailyRecords };
    if (dailyDateKey && nextDaily[dailyDateKey]) {
      const rec = nextDaily[dailyDateKey];
      if (rec.score < flooredNew) {
        nextDaily[dailyDateKey] = { ...rec, score: flooredNew };
      }
    }
    this.save({
      bestScore: Math.max(this.data.bestScore, flooredNew),
      leaderboard: nextBoard,
      dailyRecords: nextDaily,
    });
    return this.checkMilestones(
      this.data.bestMeters,
      Math.max(this.data.bestScore, flooredNew),
      this.data.bestFlipCombo,
      this.data.bestTrickStreak
    );
  }

  public getDailyRecord(dateKey: string): DailyPlayerRecord | null {
    return this.data.dailyRecords[dateKey] ?? null;
  }

  public recordDailyRun(
    dateKey: string,
    meters: number,
    plates: number,
    score: number,
    level: number
  ): { isNewDailyBest: boolean; record: DailyPlayerRecord; newlyUnlocked: UnlockNotification[] } {
    const roundedMeters = Math.round(meters * 10) / 10;
    const flooredScore = Math.floor(score);
    const prev = this.data.dailyRecords[dateKey];
    const isNewDailyBest =
      !prev || flooredScore > prev.score || (flooredScore === prev.score && roundedMeters > prev.meters);
    const best: DailyPlayerRecord = isNewDailyBest
      ? {
          dateKey,
          meters: roundedMeters,
          plates,
          score: flooredScore,
          level: Math.max(1, Math.floor(level)),
        }
      : prev;
    const nextDailyCount = Math.max(this.data.dailyChallengesCompleted, Object.keys(this.data.dailyRecords).length) + (prev ? 0 : 1);
    const nextDaily = isNewDailyBest ? { ...this.data.dailyRecords, [dateKey]: best } : this.data.dailyRecords;
    if (isNewDailyBest) {
      const keys = Object.keys(nextDaily).sort();
      while (keys.length > 14) {
        const oldest = keys.shift();
        if (oldest) delete nextDaily[oldest];
      }
    }
    this.save({
      dailyRecords: nextDaily,
      dailyChallengesCompleted: nextDailyCount,
    });
    const newlyUnlocked = this.checkMilestones(
      Math.max(this.data.bestMeters, roundedMeters),
      Math.max(this.data.bestScore, flooredScore),
      this.data.bestFlipCombo,
      this.data.bestTrickStreak,
      nextDailyCount
    );
    return { isNewDailyBest, record: best, newlyUnlocked };
  }
}
