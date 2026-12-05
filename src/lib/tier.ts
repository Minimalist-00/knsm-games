import type { GameTier, MemberTierInfo } from "@/types/game";

export const TIER_ORDER: readonly GameTier[] = ["GOD", "S", "A", "B", "C"];

export const TIER_SCORE_MAP: Record<GameTier, number> = {
  GOD: 5,
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

export const TIER_DISPLAY_META: Record<
  GameTier,
  {
    label: string;
    bgStyle: string;
    textColor: string;
    badgeBg: string;
  }
> = {
  GOD: {
    label: "神ゲー",
    bgStyle:
      "linear-gradient(135deg, #FFF2A6 0%, #FACC15 38%, #F59E0B 75%, #D97706 100%)",
    textColor: "#3B2500",
    badgeBg: "#FACC15",
  },
  S: {
    label: "S",
    bgStyle: "#FF7F7F",
    textColor: "#1F2937",
    badgeBg: "#FF7F7F",
  },
  A: {
    label: "A",
    bgStyle: "#FFBF7F",
    textColor: "#1F2937",
    badgeBg: "#FFBF7F",
  },
  B: {
    label: "B",
    bgStyle: "#FFE67F",
    textColor: "#1F2937",
    badgeBg: "#FFE67F",
  },
  C: {
    label: "クソゲー",
    bgStyle: "#B6ADC8",
    textColor: "#2E2540",
    badgeBg: "#B6ADC8",
  },
};

export function isValidGameTier(value: unknown): value is GameTier | null {
  return (
    value === null ||
    (typeof value === "string" &&
      (TIER_ORDER as readonly string[]).includes(value))
  );
}

export function tierToScore(tier: GameTier | null): number | null {
  if (tier === null) return null;
  return TIER_SCORE_MAP[tier] ?? null;
}

export function scoreToNearestTier(score: number | null): GameTier | null {
  if (score === null || !Number.isFinite(score)) return null;
  const rounded = Math.min(5, Math.max(1, Math.round(score)));
  switch (rounded) {
    case 5:
      return "GOD";
    case 4:
      return "S";
    case 3:
      return "A";
    case 2:
      return "B";
    case 1:
      return "C";
    default:
      return null;
  }
}

export function calculateAverageTierSummary(
  memberTiers: ReadonlyArray<Pick<MemberTierInfo, "memberId" | "tier" | "score">>,
  participatingMemberIds?: ReadonlyArray<string>
): {
  averageScore: number | null;
  averageTier: GameTier | null;
  ratedCount: number;
} {
  const allowedSet =
    participatingMemberIds && participatingMemberIds.length > 0
      ? new Set(participatingMemberIds)
      : null;

  let sum = 0;
  let ratedCount = 0;

  for (const item of memberTiers) {
    if (allowedSet && !allowedSet.has(item.memberId)) continue;
    if (item.score !== null && Number.isFinite(item.score)) {
      sum += item.score;
      ratedCount += 1;
    }
  }

  if (ratedCount === 0) {
    return {
      averageScore: null,
      averageTier: null,
      ratedCount: 0,
    };
  }

  const rawAvg = sum / ratedCount;
  return {
    averageScore: Math.round(rawAvg * 10) / 10,
    averageTier: scoreToNearestTier(rawAvg),
    ratedCount,
  };
}
