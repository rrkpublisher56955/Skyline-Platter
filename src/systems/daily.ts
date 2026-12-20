import {
  DailyChallengeConfig,
  DailyLeaderboardEntry,
  DailyModifierDef,
  DailyModifierId,
  DailyPlayerRecord,
  DailyWindStep,
} from '../types';

export const DAILY_MODIFIER_POOL: Record<DailyModifierId, DailyModifierDef> = {
  slippery_rail: {
    id: 'slippery_rail',
    name: 'Slick Rail',
    icon: '🧊',
    shortDesc: 'Extra-slippery cable with reduced grip',
    scoreMult: 1.25,
  },
  gusty_squalls: {
    id: 'gusty_squalls',
    name: 'Gusty Squalls',
    icon: '🌪',
    shortDesc: 'Rapid shifting rooftop crosswinds',
    scoreMult: 1.3,
  },
  unicycle_stretch: {
    id: 'unicycle_stretch',
    name: 'Unicycle Stretch',
    icon: '🎪',
    shortDesc: 'High-speed unicycle balance from the start',
    scoreMult: 1.25,
  },
  golden_rush: {
    id: 'golden_rush',
    name: 'Golden Plate Rush',
    icon: '✨',
    shortDesc: '2.5x Golden Plates & rapid stack growth',
    scoreMult: 1.2,
  },
  narrow_gauntlet: {
    id: 'narrow_gauntlet',
    name: 'Razor Rails',
    icon: '⚡',
    shortDesc: 'Longer, denser narrow steel rail spans',
    scoreMult: 1.25,
  },
  lantern_blitz: {
    id: 'lantern_blitz',
    name: 'Lantern Blitz',
    icon: '🏮',
    shortDesc: 'Faster swinging lanterns across the wire',
    scoreMult: 1.25,
  },
};

const DAILY_TITLES: string[] = [
  'Velvet Sunset Gauntlet',
  'Golden Skyline Express',
  'Rooftop Squall Classic',
  'Twilight Platter Derby',
  'High-Wire Bistro Cup',
  'Amber Breeze Challenge',
  'Midnight Wire Showdown',
  'Porcelain Summit Sprint',
];

const WIND_PATTERN_NAMES: string[] = [
  'Twin Cross-Breakers',
  'Escalating Sunset Squalls',
  'Pendulum Gale Rhythm',
  'Shear Reversal Gusts',
];

const ARCADE_RIVAL_HANDLES: string[] = [
  'SKY_SOUS',
  'PL8_ACE',
  'GUST_PRO',
  'TOQUE_99',
  'WIRE_KID',
  'BISTRO_X',
  'ROOF_JET',
  'ZEST_TOP',
  'CHEF_ARC',
  'NEON_PAN',
];

/**
 * Deterministic local calendar date key in YYYY-MM-DD format.
 */
export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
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
 * Generates today's deterministic Daily Challenge configuration:
 * exact same seed, special rope modifiers, custom wind pattern, and rival handles for all runs today.
 */
export function getDailyChallengeConfig(dateKey = getTodayDateKey()): DailyChallengeConfig {
  const seed = hashDateKey(`SKYLINE_DAILY_${dateKey}`);
  const rand = createSeededRng(seed);

  const title = DAILY_TITLES[Math.floor(rand() * DAILY_TITLES.length)];
  const windPatternIndex = Math.floor(rand() * WIND_PATTERN_NAMES.length);
  const windPatternName = WIND_PATTERN_NAMES[windPatternIndex];

  // Deterministically pick 2 distinct rope modifiers (plus occasional 3rd on high-spice days)
  const allIds = Object.keys(DAILY_MODIFIER_POOL) as DailyModifierId[];
  const pool = [...allIds];
  const modifiers: DailyModifierDef[] = [];
  const modCount = rand() < 0.35 ? 3 : 2;
  for (let i = 0; i < modCount && pool.length > 0; i++) {
    const idx = Math.floor(rand() * pool.length);
    const chosen = pool.splice(idx, 1)[0];
    modifiers.push(DAILY_MODIFIER_POOL[chosen]);
  }

  const hasSqualls = modifiers.some((m) => m.id === 'gusty_squalls');

  // Build deterministic 6-step repeating custom wind pattern for today
  const windSchedule: DailyWindStep[] = [];
  let dir = rand() < 0.5 ? 1 : -1;
  for (let i = 0; i < 6; i++) {
    if (windPatternIndex === 0) {
      // Twin Cross-Breakers: two pushes one way, then flip
      if (i % 2 === 0 && i > 0) dir = -dir;
    } else if (windPatternIndex === 1) {
      // Escalating Sunset Squalls: alternating, ramping up
      dir = -dir;
    } else if (windPatternIndex === 2) {
      // Pendulum Gale Rhythm: steady alternating
      dir = i % 2 === 0 ? 1 : -1;
    } else {
      // Shear Reversal Gusts
      dir = rand() < 0.5 ? 1 : -1;
    }

    const baseStrength = (hasSqualls ? 1.45 : 1.05) + (i / 6) * 0.55 + rand() * 0.25;
    windSchedule.push({
      dir,
      strength: Math.round(Math.min(2.65, baseStrength) * 100) / 100,
      duration: Math.round((1.5 + rand() * 1.1) * 100) / 100,
      gap: Math.round(((hasSqualls ? 1.2 : 2.1) + rand() * 1.0) * 100) / 100,
      reversal: hasSqualls ? i % 2 === 1 : windPatternIndex === 3 && i % 3 === 2,
    });
  }

  const skyTheme = rand() < 0.3 ? 'night' : 'sunset';
  const totalScoreMult =
    Math.round(modifiers.reduce((acc, m) => acc * m.scoreMult, 1.0) * 100) / 100;

  return {
    dateKey,
    seed,
    title,
    modifiers,
    windPatternName,
    windSchedule,
    skyTheme,
    totalScoreMult,
  };
}

/**
 * Generates deterministic seeded arcade rival entries for today's Daily Challenge
 * and merges the player's own local best daily record ("YOU") with zero PII.
 */
export function buildDailyLeaderboard(
  dateKey: string,
  playerBest?: DailyPlayerRecord | null
): DailyLeaderboardEntry[] {
  const seed = hashDateKey(`SKYLINE_DAILY_LB_${dateKey}`);
  const rand = createSeededRng(seed);

  const handlePool = [...ARCADE_RIVAL_HANDLES];
  const entries: DailyLeaderboardEntry[] = [];

  // 6 seeded arcade rivals spanning approachable to aspirational scores
  const tiers = [
    { baseScore: 6800, baseMeters: 215, basePlates: 14 },
    { baseScore: 5100, baseMeters: 168, basePlates: 11 },
    { baseScore: 3750, baseMeters: 126, basePlates: 9 },
    { baseScore: 2550, baseMeters: 92, basePlates: 7 },
    { baseScore: 1620, baseMeters: 64, basePlates: 6 },
    { baseScore: 980, baseMeters: 41, basePlates: 4 },
  ];

  for (const tier of tiers) {
    const idx = Math.floor(rand() * handlePool.length);
    const handle = handlePool.splice(idx, 1)[0] ?? 'SKY_ACE';
    const jitter = 0.88 + rand() * 0.24;
    const score = Math.round((tier.baseScore * jitter) / 10) * 10;
    const meters = Math.round(tier.baseMeters * jitter * 10) / 10;
    const plates = Math.max(3, Math.round(tier.basePlates * (0.9 + rand() * 0.2)));
    entries.push({
      rank: 0,
      handle,
      meters,
      plates,
      score,
      isPlayer: false,
    });
  }

  if (playerBest && (playerBest.score > 0 || playerBest.meters > 0)) {
    entries.push({
      rank: 0,
      handle: 'YOU',
      meters: Math.round(playerBest.meters * 10) / 10,
      plates: playerBest.plates,
      score: Math.floor(playerBest.score),
      isPlayer: true,
    });
  }

  entries.sort((a, b) => b.score - a.score || b.meters - a.meters);
  entries.forEach((e, i) => {
    e.rank = i + 1;
  });

  return entries.slice(0, 7);
}
