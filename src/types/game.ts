export type GameStatus = "wishlist" | "played";
export type GameTier = "GOD" | "S" | "A" | "B" | "C";
export type ActiveTab = GameStatus | "discover";

export interface MemberProfile {
  id: string;
  name: string;
  color: string;
  steamId64?: string;
  avatarUrl: string | null;
  profileUrl: string;
  wishlistUrl?: string;
}

export interface GameItem {
  id: number;
  steamAppId: number;
  title: string;
  headerImage: string;
  storeUrl: string;
  status: GameStatus;
  memo: string;
  memberMemos: Record<string, string>;
  playerCount: string;
  maxPlayers: number | null;
  memberIds: string[];
  votedMemberIds: string[];
  isFavorite: boolean;
  genres: string[];
  categories: string[];
  isFree: boolean;
  priceInitial: number | null;
  priceFinal: number | null;
  discountPercent: number;
  comingSoon: boolean;
  releaseDateText: string;
  supportsWindows: boolean;
  supportsMac: boolean;
  userTags: string[];
  reviewSummary: string | null;
  reviewPercent: number | null;
  reviewCount: number | null;
  tier: GameTier | null;
  tierOrder: number;
  memberTiers?: MemberTierInfo[];
  averageScore?: number | null;
  averageTier?: GameTier | null;
  ratedCount?: number;
  createdAt: string;
  updatedAt: string;
  priceUpdatedAt: string;
}

export interface MemberTierInfo {
  memberId: string;
  tier: GameTier | null;
  tierOrder: number;
  score: number | null;
}

export interface GameScreenshotItem {
  id: number;
  gameId: number;
  uploadedBy: string | null;
  imageData: string;
  caption: string | null;
  createdAt: string;
}

export interface GamePlaytimeItem {
  memberId: string;
  playtimeMinutes: number | null;
  updatedAt: string | null;
}

export interface GamePlaytimesResponse {
  gameId: number;
  steamAppId: number;
  cached: boolean;
  apiKeyConfigured: boolean;
  updatedAt: string | null;
  playtimes: GamePlaytimeItem[];
}

export interface SteamSearchCandidate {
  appId: number;
  name: string;
  tinyImage: string;
  priceFinal: number | null;
  priceInitial: number | null;
  discountPercent: number;
}

export type SortOption =
  | "newest"
  | "popular"
  | "price_asc"
  | "price_desc"
  | "discount_desc";

export type VoteFilterOption = "all" | "mine" | "popular";

export type OsFilterOption = "all" | "mac" | "windows_only";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

export function formatJpy(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export interface RecommendationItem {
  steamAppId: number;
  title: string;
  headerImage: string;
  storeUrl: string;
  shortDescription: string;
  genres: string[];
  categories: string[];
  tags: string[];
  reviewScorePercent: number | null;
  reviewCount: number | null;
  releaseTimestamp: number | null;
  releaseDateText: string;
  isFree: boolean;
  priceInitial: number | null;
  priceFinal: number | null;
  discountPercent: number;
  matchScore: number;
  reason: string;
  matchedSourceTitle: string | null;
  updatedAt: string;
}

export type DismissReason = "played" | "not_interested";

export interface DismissedRecommendationItem {
  steamAppId: number;
  title: string;
  headerImage: string;
  storeUrl: string;
  reason: DismissReason;
  isFree: boolean;
  priceInitial: number | null;
  priceFinal: number | null;
  discountPercent: number;
  releaseDateText: string;
  dismissedAt: string;
}

export interface SteamPreviewMovie {
  id: number;
  name: string;
  thumbnail: string;
  mp4Url: string | null;
  webmUrl: string | null;
  hlsUrl: string | null;
}

export interface SteamPreviewScreenshot {
  id: number;
  thumbnail: string;
  full: string;
}

export interface SteamPreviewReview {
  recommendationId: string;
  votedUp: boolean;
  playtimeMinutes: number;
  playtimeHours: number;
  votesUp: number;
  votesFunny: number;
  weightedVoteScore: number;
  createdAt: number;
  review: string;
}

export interface SteamPreviewData {
  appId: number;
  title: string;
  shortDescription: string;
  aboutTheGame: string;
  aboutTheGameHtml: string;
  headerImage: string;
  storeUrl: string;
  releaseDateText: string;
  developers: string[];
  genres: string[];
  categories: string[];
  movies: SteamPreviewMovie[];
  screenshots: SteamPreviewScreenshot[];
  reviews: SteamPreviewReview[];
  positiveReviews: SteamPreviewReview[];
  negativeReviews: SteamPreviewReview[];
  reviewSummary: {
    reviewScoreDesc: string;
    reviewSummaryJa: string | null;
    reviewPercent: number | null;
    totalPositive: number;
    totalReviews: number;
  } | null;
  matchScore?: number | null;
}
