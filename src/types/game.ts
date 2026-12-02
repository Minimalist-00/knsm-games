export type GameStatus = "wishlist" | "played";

export interface MemberProfile {
  id: string;
  name: string;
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
  playerCount: string;
  maxPlayers: number | null;
  memberIds: string[];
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
  createdAt: string;
  updatedAt: string;
  priceUpdatedAt: string;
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
  | "price_asc"
  | "price_desc"
  | "discount_desc";

export type OsFilterOption = "all" | "mac" | "windows_only";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

export function formatJpy(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}
