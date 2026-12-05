"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import type {
  ActiveTab,
  DismissReason,
  DismissedRecommendationItem,
  GameItem,
  GameStatus,
  GameTier,
  MemberProfile,
  MemberTierInfo,
  RecommendationItem,
  SortOption,
  ToastMessage,
  VoteFilterOption,
} from "@/types/game";
import { QuickAddBar } from "./QuickAddBar";
import {
  FilterBar,
  type DiscoverFilterOption,
  type PlayedViewMode,
  type PlayerCountFilterOption,
} from "./FilterBar";
import { GameCard } from "./GameCard";
import { TierBoard, type TierUpdateItem } from "./TierBoard";
import { DiscoverCard } from "./DiscoverCard";
import {
  DiscoverDetailModal,
  type DetailModalTarget,
} from "./DiscoverDetailModal";
import { DismissedListModal } from "./DismissedListModal";
import { EditGameModal, DeleteConfirmModal } from "./EditGameModal";
import { MemberSelectModal } from "./MemberSelectModal";
import { PlayedGameModal } from "./PlayedGameModal";
import { FullPageSkeleton, CardGridSkeleton } from "./SkeletonLoader";
import { ToastContainer } from "./ToastContainer";
import {
  ALL_MEMBER_IDS,
  CURRENT_MEMBER_STORAGE_KEY,
  MEMBERS,
} from "@/lib/members";
import { matchesGameSearch } from "@/lib/search";
import { calculateAverageTierSummary, tierToScore } from "@/lib/tier";
import {
  matchesSelectedTagCategories,
  type TagCategoryId,
} from "@/lib/tag-categories";

const DISCOVER_PAGE_SIZE = 24;
const DISCOVER_GRID_CLASS =
  "grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";

function getComingSoonRank(releaseDateText: string): number {
  const text = (releaseDateText || "").trim();
  if (
    !text ||
    text === "None" ||
    /発表予定|発売予定|未定|TBA|TBD|To be announced/i.test(text)
  ) {
    return 3;
  }
  if (/近日登場|近日発売|Coming Soon/i.test(text)) {
    return 2;
  }
  return 1;
}

function buildNormalizedMemberTiers(
  existing?: MemberTierInfo[]
): MemberTierInfo[] {
  const map = new Map(existing?.map((t) => [t.memberId, t]));
  return MEMBERS.map((cfg) => {
    const hit = map.get(cfg.id);
    if (hit) return hit;
    return {
      memberId: cfg.id,
      tier: null,
      tierOrder: 0,
      score: null,
    };
  });
}

function recalculateGameTierSummary(
  game: GameItem,
  nextMemberTiers: MemberTierInfo[]
): Pick<
  GameItem,
  "memberTiers" | "averageScore" | "averageTier" | "ratedCount"
> {
  const validMemberIds = game.memberIds.filter((id) =>
    ALL_MEMBER_IDS.includes(id)
  );
  const effectiveMemberIds =
    validMemberIds.length > 0 ? validMemberIds : ALL_MEMBER_IDS;
  const summary = calculateAverageTierSummary(
    nextMemberTiers,
    effectiveMemberIds
  );
  return {
    memberTiers: nextMemberTiers,
    averageScore: summary.averageScore,
    averageTier: summary.averageTier,
    ratedCount: summary.ratedCount,
  };
}

function mergeServerGamePreservingTiers(
  prevGame: GameItem,
  serverGame: GameItem
): GameItem {
  const memberTiers = serverGame.memberTiers ?? prevGame.memberTiers;
  if (!memberTiers) {
    return serverGame;
  }
  const merged: GameItem = {
    ...serverGame,
    memberTiers,
  };
  return {
    ...merged,
    ...recalculateGameTierSummary(merged, memberTiers),
  };
}

export function GamesApp() {
  const [games, setGames] = useState<GameItem[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isTabSwitching, setIsTabSwitching] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("wishlist");
  const [voteFilter, setVoteFilter] = useState<VoteFilterOption>("all");
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [activeFilterMemberIds, setActiveFilterMemberIds] = useState<string[]>(
    []
  );
  const [minPlayersFilter, setMinPlayersFilter] =
    useState<PlayerCountFilterOption>(null);
  const [onlyMac, setOnlyMac] = useState(false);
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectedTagCategories, setSelectedTagCategories] = useState<
    TagCategoryId[]
  >([]);
  const [playedViewMode, setPlayedViewMode] = useState<PlayedViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPlayedGameId, setSelectedPlayedGameId] = useState<
    number | null
  >(null);

  // Discover state
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>(
    []
  );
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const [discoverNextOffset, setDiscoverNextOffset] = useState(0);
  const [hasLoadedDiscover, setHasLoadedDiscover] = useState(false);
  const [isDiscoverLoading, setIsDiscoverLoading] = useState(false);
  const [isDiscoverLoadingMore, setIsDiscoverLoadingMore] = useState(false);
  const [discoverFilter, setDiscoverFilter] =
    useState<DiscoverFilterOption>("all");
  const [discoverTagCategories, setDiscoverTagCategories] = useState<
    TagCategoryId[]
  >([]);
  const [discoverCategoryCounts, setDiscoverCategoryCounts] = useState<
    Record<TagCategoryId, number> | null
  >(null);
  const [isRefreshingDiscover, setIsRefreshingDiscover] = useState(false);
  const [dismissedCount, setDismissedCount] = useState(0);
  const [isDismissedModalOpen, setIsDismissedModalOpen] = useState(false);
  const [selectedDiscoverItem, setSelectedDiscoverItem] =
    useState<RecommendationItem | null>(null);
  const [previewWishlistGameId, setPreviewWishlistGameId] = useState<
    number | null
  >(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [editingGame, setEditingGame] = useState<GameItem | null>(null);
  const [deletingGame, setDeletingGame] = useState<GameItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: "success" | "error" | "info", message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchInitialData = useCallback(async () => {
    try {
      const [gamesRes, membersRes] = await Promise.all([
        fetch("/api/games", { cache: "no-store" }),
        fetch("/api/members"),
      ]);
      if (!gamesRes.ok) throw new Error("Failed to fetch games");
      const gamesData = (await gamesRes.json()) as { games?: GameItem[] };
      setGames(gamesData.games ?? []);

      if (membersRes.ok) {
        const membersData = (await membersRes.json()) as {
          members?: MemberProfile[];
        };
        setMembers(membersData.members ?? []);
      }
    } catch {
      notify("error", "ゲーム一覧の読み込みに失敗しました");
    } finally {
      setIsInitialLoading(false);
    }
  }, [notify]);

  const fetchRecommendationsPage = useCallback(
    async (options: {
      offset: number;
      filter: DiscoverFilterOption;
      categories: TagCategoryId[];
      append: boolean;
    }) => {
      if (options.append) {
        setIsDiscoverLoadingMore(true);
      } else {
        setIsDiscoverLoading(true);
      }
      try {
        const params = new URLSearchParams({
          offset: String(options.offset),
          limit: String(DISCOVER_PAGE_SIZE),
          filter: options.filter,
        });
        if (options.categories.length > 0) {
          params.set("categories", options.categories.join(","));
        }
        const res = await fetch(`/api/recommendations?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to fetch recommendations");
        const data = (await res.json()) as {
          recommendations?: RecommendationItem[];
          totalCount?: number;
          hasMore?: boolean;
          nextOffset?: number;
          categoryCounts?: Record<TagCategoryId, number>;
          dismissedCount?: number;
        };
        const items = data.recommendations ?? [];

        if (options.append) {
          setRecommendations((prev) => {
            const seen = new Set(prev.map((p) => p.steamAppId));
            const uniqueNew = items.filter((item) => !seen.has(item.steamAppId));
            return [...prev, ...uniqueNew];
          });
        } else {
          setRecommendations(items);
        }

        if (data.categoryCounts) {
          setDiscoverCategoryCounts(data.categoryCounts);
        }
        if (typeof data.dismissedCount === "number") {
          setDismissedCount(data.dismissedCount);
        }
        setDiscoverHasMore(Boolean(data.hasMore));
        setDiscoverNextOffset(data.nextOffset ?? options.offset + items.length);
        setHasLoadedDiscover(true);
      } catch {
        notify("error", "おすすめゲームの読み込みに失敗しました");
      } finally {
        if (options.append) {
          setIsDiscoverLoadingMore(false);
        } else {
          setIsDiscoverLoading(false);
        }
      }
    },
    [notify]
  );

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  // 初回アクセス時: localStorage にメンバーIDがなければ「あなたは誰？」モーダルを表示
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CURRENT_MEMBER_STORAGE_KEY);
      if (saved && ALL_MEMBER_IDS.includes(saved)) {
        setCurrentMemberId(saved);
      } else {
        setIsMemberModalOpen(true);
      }
    } catch {
      setIsMemberModalOpen(true);
    }
  }, []);

  const handleSelectMember = useCallback((memberId: string) => {
    if (!ALL_MEMBER_IDS.includes(memberId)) return;
    try {
      window.localStorage.setItem(CURRENT_MEMBER_STORAGE_KEY, memberId);
    } catch {
      // ignore storage errors
    }
    setCurrentMemberId(memberId);
    setIsMemberModalOpen(false);
  }, []);

  useEffect(() => {
    if (
      activeTab !== "discover" ||
      !discoverHasMore ||
      isDiscoverLoading ||
      isDiscoverLoadingMore
    ) {
      return;
    }

    const sentinel = loadMoreRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchRecommendationsPage({
            offset: discoverNextOffset,
            filter: discoverFilter,
            categories: discoverTagCategories,
            append: true,
          });
        }
      },
      { rootMargin: "120px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    activeTab,
    discoverHasMore,
    discoverNextOffset,
    discoverFilter,
    discoverTagCategories,
    isDiscoverLoading,
    isDiscoverLoadingMore,
    fetchRecommendationsPage,
  ]);

  const handleTabChange = (nextTab: ActiveTab) => {
    if (nextTab === activeTab) return;
    setIsTabSwitching(true);
    setActiveTab(nextTab);
    if (nextTab === "played") {
      setShowComingSoon(false);
      setVoteFilter("all");
      setSortBy((prev) => (prev === "popular" ? "newest" : prev));
    }
    if (nextTab === "discover" && !hasLoadedDiscover && !isDiscoverLoading) {
      void fetchRecommendationsPage({
        offset: 0,
        filter: discoverFilter,
        categories: discoverTagCategories,
        append: false,
      });
    }
    // レイアウトシフトのない短いスケルトン切替演出
    setTimeout(() => {
      setIsTabSwitching(false);
    }, 180);
  };

  const handleChangeDiscoverFilter = (nextFilter: DiscoverFilterOption) => {
    if (nextFilter === discoverFilter) return;
    setDiscoverFilter(nextFilter);
    void fetchRecommendationsPage({
      offset: 0,
      filter: nextFilter,
      categories: discoverTagCategories,
      append: false,
    });
  };

  const handleToggleDiscoverTagCategory = (categoryId: TagCategoryId) => {
    const next = discoverTagCategories.includes(categoryId)
      ? discoverTagCategories.filter((id) => id !== categoryId)
      : [...discoverTagCategories, categoryId];
    setDiscoverTagCategories(next);
    void fetchRecommendationsPage({
      offset: 0,
      filter: discoverFilter,
      categories: next,
      append: false,
    });
  };

  const handleClearDiscoverTagCategories = () => {
    if (discoverTagCategories.length === 0) return;
    setDiscoverTagCategories([]);
    void fetchRecommendationsPage({
      offset: 0,
      filter: discoverFilter,
      categories: [],
      append: false,
    });
  };

  const handleResetAllDiscoverFilters = () => {
    setDiscoverFilter("all");
    setDiscoverTagCategories([]);
    void fetchRecommendationsPage({
      offset: 0,
      filter: "all",
      categories: [],
      append: false,
    });
  };

  const handleGameAdded = (newGame: GameItem) => {
    setGames((prev) => [newGame, ...prev]);
    setRecommendations((prev) => {
      const exists = prev.some((r) => r.steamAppId === newGame.steamAppId);
      if (exists) {
        setDiscoverNextOffset((o) => Math.max(0, o - 1));
      }
      return prev.filter((r) => r.steamAppId !== newGame.steamAppId);
    });
    if (newGame.status !== activeTab) {
      setActiveTab(newGame.status);
    }
  };

  const handleQuickAddFromDiscover = async (item: RecommendationItem) => {
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steamAppId: item.steamAppId,
          status: "wishlist",
          memo: "",
          memberIds: [...ALL_MEMBER_IDS],
          votedByMemberId: currentMemberId ?? undefined,
        }),
      });

      if (res.status === 409) {
        setRecommendations((prev) =>
          prev.filter((r) => r.steamAppId !== item.steamAppId)
        );
        setDiscoverNextOffset((o) => Math.max(0, o - 1));
        notify("info", `「${item.title}」はすでにリストに登録されています`);
        return;
      }

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "追加に失敗しました");
      }

      const data = (await res.json()) as { game: GameItem };
      setGames((prev) => [data.game, ...prev]);
      setRecommendations((prev) =>
        prev.filter((r) => r.steamAppId !== item.steamAppId)
      );
      setDiscoverNextOffset((o) => Math.max(0, o - 1));
      notify("success", `「${item.title}」をやりたいに追加しました`);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "やりたいへの追加に失敗しました"
      );
      throw err;
    }
  };

  const handleDismissDiscover = async (
    item: RecommendationItem,
    reason: DismissReason
  ) => {
    const prevList = recommendations;
    const prevOffset = discoverNextOffset;
    const prevDismissedCount = dismissedCount;
    setRecommendations((prev) =>
      prev.filter((r) => r.steamAppId !== item.steamAppId)
    );
    setDiscoverNextOffset((o) => Math.max(0, o - 1));
    setDismissedCount((c) => c + 1);

    try {
      const res = await fetch("/api/recommendations/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steamAppId: item.steamAppId, reason }),
      });
      if (!res.ok) throw new Error("Dismiss failed");
      notify(
        "info",
        reason === "played"
          ? `「${item.title}」を非表示（もう遊んだ）に移動しました`
          : `「${item.title}」を非表示（興味なし）に移動しました`
      );
    } catch {
      setRecommendations(prevList);
      setDiscoverNextOffset(prevOffset);
      setDismissedCount(prevDismissedCount);
      notify("error", "非表示の保存に失敗しました");
      throw new Error("Dismiss failed");
    }
  };

  const handleRefreshDiscover = async () => {
    if (isRefreshingDiscover) return;
    setIsRefreshingDiscover(true);
    try {
      const params = new URLSearchParams({ filter: discoverFilter });
      if (discoverTagCategories.length > 0) {
        params.set("categories", discoverTagCategories.join(","));
      }
      const res = await fetch(
        `/api/recommendations/refresh?${params.toString()}`,
        {
          method: "POST",
        }
      );
      if (!res.ok) throw new Error("Refresh failed");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
        totalCount?: number;
        hasMore?: boolean;
        nextOffset?: number;
        categoryCounts?: Record<TagCategoryId, number>;
        dismissedCount?: number;
      };
      const items = data.recommendations ?? [];
      setRecommendations(items);
      if (data.categoryCounts) {
        setDiscoverCategoryCounts(data.categoryCounts);
      }
      if (typeof data.dismissedCount === "number") {
        setDismissedCount(data.dismissedCount);
      }
      setDiscoverHasMore(Boolean(data.hasMore));
      setDiscoverNextOffset(data.nextOffset ?? items.length);
      setHasLoadedDiscover(true);
      notify("success", "KNSMの好みに合わせておすすめを再計算しました");
    } catch {
      notify("error", "おすすめの再計算に失敗しました");
    } finally {
      setIsRefreshingDiscover(false);
    }
  };

  const handleRestoreDismissed = async (item: DismissedRecommendationItem) => {
    try {
      const params = new URLSearchParams({
        steamAppId: String(item.steamAppId),
        filter: discoverFilter,
      });
      if (discoverTagCategories.length > 0) {
        params.set("categories", discoverTagCategories.join(","));
      }
      const res = await fetch(
        `/api/recommendations/dismiss?${params.toString()}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) throw new Error("Restore failed");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
        totalCount?: number;
        hasMore?: boolean;
        nextOffset?: number;
        categoryCounts?: Record<TagCategoryId, number>;
        dismissedCount?: number;
      };
      const items = data.recommendations ?? [];
      setRecommendations(items);
      if (data.categoryCounts) {
        setDiscoverCategoryCounts(data.categoryCounts);
      }
      if (typeof data.dismissedCount === "number") {
        setDismissedCount(data.dismissedCount);
      }
      setDiscoverHasMore(Boolean(data.hasMore));
      setDiscoverNextOffset(data.nextOffset ?? items.length);
      setHasLoadedDiscover(true);
      notify("success", `「${item.title}」をおすすめ候補に戻しました`);
    } catch {
      notify("error", "おすすめへの復元に失敗しました");
      throw new Error("Restore failed");
    }
  };

  const handleResetAllDismissed = async () => {
    try {
      const params = new URLSearchParams({
        filter: discoverFilter,
      });
      if (discoverTagCategories.length > 0) {
        params.set("categories", discoverTagCategories.join(","));
      }
      const res = await fetch(
        `/api/recommendations/dismiss?${params.toString()}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) throw new Error("Reset failed");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
        totalCount?: number;
        hasMore?: boolean;
        nextOffset?: number;
        categoryCounts?: Record<TagCategoryId, number>;
        dismissedCount?: number;
      };
      const items = data.recommendations ?? [];
      setRecommendations(items);
      if (data.categoryCounts) {
        setDiscoverCategoryCounts(data.categoryCounts);
      }
      setDismissedCount(data.dismissedCount ?? 0);
      setDiscoverHasMore(Boolean(data.hasMore));
      setDiscoverNextOffset(data.nextOffset ?? items.length);
      setHasLoadedDiscover(true);
      notify("success", "非表示リストをすべてリセットしました");
    } catch {
      notify("error", "非表示リストのリセットに失敗しました");
      throw new Error("Reset failed");
    }
  };

  const handleMoveDismissedToWishlist = async (
    item: DismissedRecommendationItem
  ) => {
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steamAppId: item.steamAppId,
          status: "wishlist",
          memo: "",
          memberIds: [...ALL_MEMBER_IDS],
          votedByMemberId: currentMemberId ?? undefined,
        }),
      });

      if (res.status !== 409 && !res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "やりたいへの移動に失敗しました");
      }

      // 非表示リストからも解除（おすすめ再計算は不要なので skipRefresh=true）
      await fetch(
        `/api/recommendations/dismiss?steamAppId=${item.steamAppId}&skipRefresh=true`,
        { method: "DELETE" }
      );
      setDismissedCount((c) => Math.max(0, c - 1));

      if (res.status === 409) {
        notify("info", `「${item.title}」はすでにリストに登録されています`);
        return;
      }

      const data = (await res.json()) as { game: GameItem };
      setGames((prev) => [data.game, ...prev]);
      notify("success", `「${item.title}」をやりたいに移動しました`);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "やりたいへの移動に失敗しました"
      );
      throw err;
    }
  };

  const handleToggleVote = async (game: GameItem) => {
    if (!currentMemberId) {
      setIsMemberModalOpen(true);
      return;
    }

    const prevVotedIds = game.votedMemberIds ?? [];
    const currentSet = new Set(prevVotedIds);
    if (currentSet.has(currentMemberId)) {
      currentSet.delete(currentMemberId);
    } else {
      currentSet.add(currentMemberId);
    }
    const nextVotedIds = ALL_MEMBER_IDS.filter((id) => currentSet.has(id));

    setGames((prev) =>
      prev.map((g) =>
        g.id === game.id
          ? {
              ...g,
              votedMemberIds: nextVotedIds,
              isFavorite: nextVotedIds.length > 0,
            }
          : g
      )
    );

    try {
      const res = await fetch(`/api/games/${game.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: currentMemberId }),
      });
      if (!res.ok) throw new Error("Vote update failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id ? mergeServerGamePreservingTiers(g, data.game) : g
        )
      );
    } catch {
      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id
            ? {
                ...g,
                votedMemberIds: prevVotedIds,
                isFavorite: game.isFavorite,
              }
            : g
        )
      );
      notify("error", "投票の更新に失敗しました");
    }
  };

  const handleToggleStatus = async (game: GameItem) => {
    const nextStatus: GameStatus =
      game.status === "wishlist" ? "played" : "wishlist";
    setGames((prev) =>
      prev.map((g) => (g.id === game.id ? { ...g, status: nextStatus } : g))
    );

    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id ? mergeServerGamePreservingTiers(g, data.game) : g
        )
      );
      if (nextStatus === "wishlist" && selectedPlayedGameId === game.id) {
        setSelectedPlayedGameId(null);
      }
      notify(
        "success",
        nextStatus === "played"
          ? `「${game.title}」をプレイ済みに移動しました`
          : `「${game.title}」をやりたいに戻しました`
      );
    } catch {
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, status: game.status } : g))
      );
      notify("error", "リストの移動に失敗しました");
    }
  };

  const handleSaveEdit = async (
    id: number,
    memo: string,
    maxPlayers: number | null,
    memberIds: string[]
  ) => {
    try {
      const payload = currentMemberId
        ? {
            memberMemo: { memberId: currentMemberId, text: memo },
            maxPlayers,
            memberIds,
          }
        : { memo, maxPlayers, memberIds };
      const res = await fetch(`/api/games/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Save failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) =>
        prev.map((g) =>
          g.id === id ? mergeServerGamePreservingTiers(g, data.game) : g
        )
      );
      notify("success", "ゲーム情報を更新しました");
    } catch {
      notify("error", "更新に失敗しました");
      throw new Error("Save failed");
    }
  };

  const handleConfirmDelete = async (game: GameItem) => {
    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      setGames((prev) => prev.filter((g) => g.id !== game.id));
      if (selectedPlayedGameId === game.id) {
        setSelectedPlayedGameId(null);
      }
      notify("success", `「${game.title}」を削除しました`);
    } catch {
      notify("error", "削除に失敗しました");
      throw new Error("Delete failed");
    }
  };

  const handleToggleMemberFilter = (memberId: string) => {
    setActiveFilterMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleToggleTagCategory = useCallback((categoryId: TagCategoryId) => {
    setSelectedTagCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  }, []);

  const handleClearTagCategories = useCallback(() => {
    setSelectedTagCategories([]);
  }, []);

  const handleGamesTierChange = useCallback((updates: TierUpdateItem[]) => {
    if (updates.length === 0) return;
    const updateMap = new Map(updates.map((u) => [u.id, u]));
    setGames((prev) =>
      prev.map((g) => {
        const u = updateMap.get(g.id);
        return u ? { ...g, tier: u.tier, tierOrder: u.tierOrder } : g;
      })
    );
  }, []);

  const handleMemberTiersChange = useCallback(
    (memberId: string, updates: TierUpdateItem[]) => {
      if (updates.length === 0) return;
      const updateMap = new Map(updates.map((u) => [u.id, u]));
      setGames((prev) =>
        prev.map((g) => {
          const u = updateMap.get(g.id);
          if (!u) return g;
          const nextMemberTiers = buildNormalizedMemberTiers(g.memberTiers).map(
            (entry) =>
              entry.memberId === memberId
                ? {
                    ...entry,
                    tier: u.tier,
                    tierOrder: u.tierOrder,
                    score: tierToScore(u.tier),
                  }
                : entry
          );
          return {
            ...g,
            ...recalculateGameTierSummary(g, nextMemberTiers),
          };
        })
      );
    },
    []
  );

  const handlePlayedModalTierUpdated = useCallback(
    (gameId: number, memberId: string, tier: GameTier | null) => {
      setGames((prev) =>
        prev.map((g) => {
          if (g.id !== gameId) return g;
          const nextMemberTiers = buildNormalizedMemberTiers(g.memberTiers).map(
            (entry) =>
              entry.memberId === memberId
                ? {
                    ...entry,
                    tier,
                    score: tierToScore(tier),
                  }
                : entry
          );
          return {
            ...g,
            ...recalculateGameTierSummary(g, nextMemberTiers),
          };
        })
      );
    },
    []
  );

  const selectedPlayedGame = useMemo(
    () =>
      selectedPlayedGameId !== null
        ? games.find((g) => g.id === selectedPlayedGameId) ?? null
        : null,
    [games, selectedPlayedGameId]
  );

  const wishlistGames = useMemo(
    () => games.filter((g) => g.status === "wishlist"),
    [games]
  );
  const playedGames = useMemo(
    () => games.filter((g) => g.status === "played"),
    [games]
  );

  const wishlistCount = wishlistGames.length;
  const comingSoonCount = useMemo(
    () => wishlistGames.filter((g) => g.comingSoon).length,
    [wishlistGames]
  );
  const playedCount = playedGames.length;

  const tabGames = useMemo(
    () =>
      games.filter((g) => {
        if (activeTab === "discover") return false;
        if (g.status !== activeTab) return false;
        if (activeTab === "wishlist" && showComingSoon) {
          return g.comingSoon;
        }
        return true;
      }),
    [games, activeTab, showComingSoon]
  );

  const filteredGames = useMemo(() => {
    const result = tabGames.filter((g) => {
      if (activeTab === "wishlist") {
        if (voteFilter === "mine") {
          if (!currentMemberId || !(g.votedMemberIds ?? []).includes(currentMemberId)) {
            return false;
          }
        } else if (voteFilter === "popular") {
          if ((g.votedMemberIds ?? []).length < 2) {
            return false;
          }
        }
        if (onlyDiscount && (g.comingSoon || g.discountPercent <= 0)) return false;
      }
      const isMemberFiltering = activeFilterMemberIds.length > 0;
      if (isMemberFiltering) {
        const gameMemberSet = new Set(g.memberIds ?? ALL_MEMBER_IDS);
        const matchesExactMembers =
          gameMemberSet.size === activeFilterMemberIds.length &&
          activeFilterMemberIds.every((mid) => gameMemberSet.has(mid));
        if (!matchesExactMembers) return false;
      }
      if (minPlayersFilter !== null) {
        if (g.maxPlayers === null) return false;
        if (minPlayersFilter === 4) {
          if (g.maxPlayers < 4) return false;
        } else {
          if (g.maxPlayers !== minPlayersFilter) return false;
        }
      }
      if (onlyMac && !g.supportsMac) {
        return false;
      }
      if (
        activeTab === "wishlist" &&
        selectedTagCategories.length > 0 &&
        !matchesSelectedTagCategories(g, selectedTagCategories)
      ) {
        return false;
      }
      if (searchQuery.trim() && !matchesGameSearch(g, searchQuery)) {
        return false;
      }
      return true;
    });

    const getComparablePrice = (g: GameItem, highFallback: number) => {
      if (g.comingSoon) return highFallback;
      if (g.isFree) return 0;
      return g.priceFinal ?? highFallback;
    };

    return [...result].sort((a, b) => {
      if (a.comingSoon !== b.comingSoon) {
        return a.comingSoon ? 1 : -1;
      }
      if (a.comingSoon && b.comingSoon) {
        const rankA = getComingSoonRank(a.releaseDateText);
        const rankB = getComingSoonRank(b.releaseDateText);
        if (rankA !== rankB) return rankA - rankB;
        return a.releaseDateText.localeCompare(b.releaseDateText, "ja");
      }

      switch (sortBy) {
        case "popular": {
          const va = (a.votedMemberIds ?? []).length;
          const vb = (b.votedMemberIds ?? []).length;
          if (vb !== va) return vb - va;
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
        case "price_asc": {
          const pa = getComparablePrice(a, Number.MAX_SAFE_INTEGER);
          const pb = getComparablePrice(b, Number.MAX_SAFE_INTEGER);
          return pa - pb;
        }
        case "price_desc": {
          const pa = getComparablePrice(a, -1);
          const pb = getComparablePrice(b, -1);
          return pb - pa;
        }
        case "discount_desc": {
          const da = a.comingSoon ? -1 : a.discountPercent;
          const db = b.comingSoon ? -1 : b.discountPercent;
          return db - da;
        }
        case "newest":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
  }, [
    tabGames,
    activeTab,
    voteFilter,
    currentMemberId,
    onlyDiscount,
    activeFilterMemberIds,
    minPlayersFilter,
    onlyMac,
    selectedTagCategories,
    searchQuery,
    sortBy,
  ]);

  const isMemberFiltering = activeFilterMemberIds.length > 0;

  const hasActiveFilters =
    (activeTab === "wishlist" && (voteFilter !== "all" || onlyDiscount)) ||
    isMemberFiltering ||
    minPlayersFilter !== null ||
    onlyMac ||
    searchQuery.trim().length > 0 ||
    (activeTab === "wishlist" && selectedTagCategories.length > 0);

  return (
    <div className="min-h-screen bg-[#F3F7FD]">
      {/* 常時表示クイック追加バー */}
      <QuickAddBar
        activeTab={activeTab}
        members={members}
        currentMemberId={currentMemberId}
        onOpenMemberSelect={() => setIsMemberModalOpen(true)}
        isMemberLoading={isInitialLoading}
        bgmSuspended={
          selectedDiscoverItem !== null || previewWishlistGameId !== null
        }
        onGameAdded={handleGameAdded}
        onNotify={notify}
      />

      {/* メインコンテンツ */}
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
        {isInitialLoading ? (
          <FullPageSkeleton />
        ) : (
          <div className="space-y-5">
            <FilterBar
              activeTab={activeTab}
              onTabChange={handleTabChange}
              wishlistCount={wishlistCount}
              playedCount={playedCount}
              voteFilter={voteFilter}
              onChangeVoteFilter={setVoteFilter}
              onlyDiscount={onlyDiscount}
              onToggleDiscount={() => setOnlyDiscount((v) => !v)}
              sortBy={sortBy}
              onSortChange={setSortBy}
              members={members}
              activeFilterMemberIds={activeFilterMemberIds}
              onToggleMemberFilter={handleToggleMemberFilter}
              minPlayersFilter={minPlayersFilter}
              onChangeMinPlayers={setMinPlayersFilter}
              onlyMac={onlyMac}
              onToggleOnlyMac={() => setOnlyMac((v) => !v)}
              showComingSoon={showComingSoon}
              onToggleComingSoon={() => setShowComingSoon((v) => !v)}
              comingSoonCount={comingSoonCount}
              wishlistGames={wishlistGames}
              selectedTagCategories={selectedTagCategories}
              onToggleTagCategory={handleToggleTagCategory}
              onClearTagCategories={handleClearTagCategories}
              playedViewMode={playedViewMode}
              onChangePlayedViewMode={setPlayedViewMode}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              discoverFilter={discoverFilter}
              onChangeDiscoverFilter={handleChangeDiscoverFilter}
              discoverTagCategories={discoverTagCategories}
              discoverCategoryCounts={discoverCategoryCounts}
              onToggleDiscoverTagCategory={handleToggleDiscoverTagCategory}
              onClearDiscoverTagCategories={handleClearDiscoverTagCategories}
              onRefreshDiscover={handleRefreshDiscover}
              isRefreshingDiscover={isRefreshingDiscover}
              onOpenDismissedList={() => setIsDismissedModalOpen(true)}
              dismissedCount={dismissedCount}
            />

            {activeTab === "discover" ? (
              isTabSwitching || isDiscoverLoading ? (
                <CardGridSkeleton count={8} gridClassName={DISCOVER_GRID_CLASS} />
              ) : recommendations.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D3E2F4] bg-white/85 px-6 py-16 text-center shadow-[0_6px_24px_-6px_rgba(120,165,215,0.12)]">
                  <Sparkles className="mb-2 h-6 w-6 text-[#6FAEF6]" />
                  <p className="text-sm font-medium text-[#5B7896]">
                    {discoverFilter !== "all" || discoverTagCategories.length > 0
                      ? "この条件に一致するおすすめゲームがありません"
                      : "現在表示できるおすすめゲームがありません。「再計算」または「非表示一覧」をお試しください。"}
                  </p>
                  {(discoverFilter !== "all" ||
                    discoverTagCategories.length > 0) && (
                    <button
                      type="button"
                      onClick={handleResetAllDiscoverFilters}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#DCE8F6] bg-white px-4 py-2 text-xs font-semibold text-[#3B5B7C] shadow-2xs hover:bg-[#F3F8FE]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      すべて表示に戻す
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className={DISCOVER_GRID_CLASS}>
                    {recommendations.map((item) => (
                      <DiscoverCard
                        key={item.steamAppId}
                        item={item}
                        onSelect={setSelectedDiscoverItem}
                      />
                    ))}
                  </div>

                  {isDiscoverLoadingMore && (
                    <CardGridSkeleton
                      count={4}
                      gridClassName={DISCOVER_GRID_CLASS}
                    />
                  )}

                  {discoverHasMore ? (
                    <div
                      ref={loadMoreRef}
                      className="flex h-10 items-center justify-center text-xs text-[#8BA4BF]"
                      aria-hidden="true"
                    >
                      {isDiscoverLoadingMore ? "さらに読み込み中..." : ""}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-xs font-medium text-[#8BA4BF]">
                      すべて表示しました
                    </p>
                  )}
                </div>
              )
            ) : isTabSwitching ? (
              <CardGridSkeleton
                count={Math.max(4, Math.min(8, tabGames.length || 4))}
              />
            ) : activeTab === "played" && playedViewMode === "tier" ? (
              playedGames.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D3E2F4] bg-white/85 px-6 py-16 text-center shadow-[0_6px_24px_-6px_rgba(120,165,215,0.12)]">
                  <p className="text-sm font-medium text-[#5B7896]">
                    プレイ済みのゲームはまだありません。
                  </p>
                </div>
              ) : (
                <TierBoard
                  games={playedGames}
                  members={members}
                  onGamesTierChange={handleGamesTierChange}
                  currentMemberId={currentMemberId}
                  onMemberTiersChange={handleMemberTiersChange}
                  onSelectGame={(g) => setSelectedPlayedGameId(g.id)}
                  onNotify={notify}
                />
              )
            ) : filteredGames.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D3E2F4] bg-white/85 px-6 py-16 text-center shadow-[0_6px_24px_-6px_rgba(120,165,215,0.12)]">
                <p className="text-sm font-medium text-[#5B7896]">
                  {hasActiveFilters
                    ? "条件に一致するゲームがありません"
                    : activeTab === "wishlist"
                    ? "まだゲームがありません。上のバーからURLまたはゲーム名で追加してください。"
                    : "プレイ済みのゲームはまだありません。"}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoteFilter("all");
                      setOnlyDiscount(false);
                      setActiveFilterMemberIds([]);
                      setMinPlayersFilter(null);
                      setOnlyMac(false);
                      setSearchQuery("");
                      if (activeTab === "wishlist") {
                        setSelectedTagCategories([]);
                      }
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#DCE8F6] bg-white px-4 py-2 text-xs font-semibold text-[#3B5B7C] shadow-2xs hover:bg-[#F3F8FE]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    フィルターをリセット
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {filteredGames.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    members={members}
                    currentMemberId={currentMemberId}
                    onToggleVote={handleToggleVote}
                    onToggleStatus={handleToggleStatus}
                    onEdit={setEditingGame}
                    onDelete={setDeletingGame}
                    onOpenPreview={
                      activeTab === "wishlist"
                        ? (g) => setPreviewWishlistGameId(g.id)
                        : activeTab === "played"
                        ? (g) => setSelectedPlayedGameId(g.id)
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <DiscoverDetailModal
        target={(() => {
          if (selectedDiscoverItem) {
            return {
              kind: "discover",
              item: selectedDiscoverItem,
            } satisfies DetailModalTarget;
          }
          if (previewWishlistGameId !== null) {
            const found = games.find((g) => g.id === previewWishlistGameId);
            if (found) {
              return {
                kind: "wishlist",
                game: found,
              } satisfies DetailModalTarget;
            }
          }
          return null;
        })()}
        members={members}
        currentMemberId={currentMemberId}
        onClose={() => {
          setSelectedDiscoverItem(null);
          setPreviewWishlistGameId(null);
        }}
        onAddToWishlist={handleQuickAddFromDiscover}
        onDismiss={handleDismissDiscover}
        onToggleVote={handleToggleVote}
        onToggleStatus={handleToggleStatus}
        onEditGame={setEditingGame}
      />

      <PlayedGameModal
        game={selectedPlayedGame}
        members={members}
        currentMemberId={currentMemberId}
        onClose={() => setSelectedPlayedGameId(null)}
        onTierUpdated={handlePlayedModalTierUpdated}
        onEdit={(g) => {
          setSelectedPlayedGameId(null);
          setEditingGame(g);
        }}
        onNotify={notify}
      />

      <DismissedListModal
        isOpen={isDismissedModalOpen}
        onClose={() => setIsDismissedModalOpen(false)}
        onRestoreToDiscover={handleRestoreDismissed}
        onMoveToWishlist={handleMoveDismissedToWishlist}
        onResetAll={handleResetAllDismissed}
        onCountChange={setDismissedCount}
      />

      <EditGameModal
        game={editingGame}
        members={members}
        currentMemberId={currentMemberId}
        onClose={() => setEditingGame(null)}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmModal
        game={deletingGame}
        onClose={() => setDeletingGame(null)}
        onConfirm={handleConfirmDelete}
      />

      <MemberSelectModal
        isOpen={isMemberModalOpen}
        members={members}
        currentMemberId={currentMemberId}
        canClose={currentMemberId !== null}
        onSelect={handleSelectMember}
        onClose={() => setIsMemberModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
