"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import type {
  ActiveTab,
  GameItem,
  GameStatus,
  MemberProfile,
  RecommendationItem,
  SortOption,
  ToastMessage,
} from "@/types/game";
import { QuickAddBar } from "./QuickAddBar";
import {
  FilterBar,
  type DiscoverFilterOption,
  type PlayerCountFilterOption,
} from "./FilterBar";
import { GameCard } from "./GameCard";
import { DiscoverCard } from "./DiscoverCard";
import {
  DiscoverDetailModal,
  type DetailModalTarget,
} from "./DiscoverDetailModal";
import { EditGameModal, DeleteConfirmModal } from "./EditGameModal";
import { FullPageSkeleton, CardGridSkeleton } from "./SkeletonLoader";
import { ToastContainer } from "./ToastContainer";
import { ALL_MEMBER_IDS } from "@/lib/members";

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

export function GamesApp() {
  const [games, setGames] = useState<GameItem[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isTabSwitching, setIsTabSwitching] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("wishlist");
  const [onlyFavorite, setOnlyFavorite] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [activeFilterMemberIds, setActiveFilterMemberIds] = useState<string[]>(
    []
  );
  const [minPlayersFilter, setMinPlayersFilter] =
    useState<PlayerCountFilterOption>(null);
  const [onlyMac, setOnlyMac] = useState(false);
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");

  // Discover state
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>(
    []
  );
  const [hasLoadedDiscover, setHasLoadedDiscover] = useState(false);
  const [isDiscoverLoading, setIsDiscoverLoading] = useState(false);
  const [discoverFilter, setDiscoverFilter] =
    useState<DiscoverFilterOption>("all");
  const [isRefreshingDiscover, setIsRefreshingDiscover] = useState(false);
  const [isResettingDismissed, setIsResettingDismissed] = useState(false);
  const [selectedDiscoverItem, setSelectedDiscoverItem] =
    useState<RecommendationItem | null>(null);
  const [previewWishlistGameId, setPreviewWishlistGameId] = useState<
    number | null
  >(null);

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

  const fetchRecommendations = useCallback(async () => {
    setIsDiscoverLoading(true);
    try {
      const res = await fetch("/api/recommendations", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch recommendations");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
      };
      setRecommendations(data.recommendations ?? []);
      setHasLoadedDiscover(true);
    } catch {
      notify("error", "おすすめゲームの読み込みに失敗しました");
    } finally {
      setIsDiscoverLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  const handleTabChange = (nextTab: ActiveTab) => {
    if (nextTab === activeTab) return;
    setIsTabSwitching(true);
    setActiveTab(nextTab);
    if (nextTab === "played") {
      setShowComingSoon(false);
    }
    if (nextTab === "discover" && !hasLoadedDiscover && !isDiscoverLoading) {
      void fetchRecommendations();
    }
    // レイアウトシフトのない短いスケルトン切替演出
    setTimeout(() => {
      setIsTabSwitching(false);
    }, 180);
  };

  const handleGameAdded = (newGame: GameItem) => {
    setGames((prev) => [newGame, ...prev]);
    setRecommendations((prev) =>
      prev.filter((r) => r.steamAppId !== newGame.steamAppId)
    );
    if (newGame.status !== activeTab) {
      setActiveTab(newGame.status);
    }
  };

  const handleAddDiscoverToWishlist = async (item: RecommendationItem) => {
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steamAppId: item.steamAppId,
          status: "wishlist",
        }),
      });

      if (res.status === 409) {
        setRecommendations((prev) =>
          prev.filter((r) => r.steamAppId !== item.steamAppId)
        );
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
      notify("success", `「${item.title}」をやりたいに追加しました`);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "やりたいへの追加に失敗しました"
      );
      throw err;
    }
  };

  const handleDismissDiscover = async (item: RecommendationItem) => {
    const prevList = recommendations;
    setRecommendations((prev) =>
      prev.filter((r) => r.steamAppId !== item.steamAppId)
    );

    try {
      const res = await fetch("/api/recommendations/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steamAppId: item.steamAppId }),
      });
      if (!res.ok) throw new Error("Dismiss failed");
      notify("info", `「${item.title}」を非表示にしました`);
    } catch {
      setRecommendations(prevList);
      notify("error", "非表示の保存に失敗しました");
    }
  };

  const handleRefreshDiscover = async () => {
    if (isRefreshingDiscover) return;
    setIsRefreshingDiscover(true);
    try {
      const res = await fetch("/api/recommendations/refresh", {
        method: "POST",
      });
      if (!res.ok) throw new Error("Refresh failed");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
      };
      setRecommendations(data.recommendations ?? []);
      setHasLoadedDiscover(true);
      notify("success", "KNSMの好みに合わせておすすめを再計算しました");
    } catch {
      notify("error", "おすすめの再計算に失敗しました");
    } finally {
      setIsRefreshingDiscover(false);
    }
  };

  const handleResetDismissed = async () => {
    if (isResettingDismissed) return;
    setIsResettingDismissed(true);
    try {
      const res = await fetch("/api/recommendations/dismiss", {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Reset failed");
      const data = (await res.json()) as {
        recommendations?: RecommendationItem[];
      };
      setRecommendations(data.recommendations ?? []);
      setHasLoadedDiscover(true);
      notify("success", "非表示にしたゲームをリセットしました");
    } catch {
      notify("error", "非表示のリセットに失敗しました");
    } finally {
      setIsResettingDismissed(false);
    }
  };

  const handleToggleFavorite = async (game: GameItem) => {
    const nextValue = !game.isFavorite;
    setGames((prev) =>
      prev.map((g) => (g.id === game.id ? { ...g, isFavorite: nextValue } : g))
    );

    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextValue }),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? data.game : g))
      );
    } catch {
      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id ? { ...g, isFavorite: game.isFavorite } : g
        )
      );
      notify("error", "お気に入りの更新に失敗しました");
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
        prev.map((g) => (g.id === game.id ? data.game : g))
      );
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
      const res = await fetch(`/api/games/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo, maxPlayers, memberIds }),
      });
      if (!res.ok) throw new Error("Save failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) => prev.map((g) => (g.id === id ? data.game : g)));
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

  const wishlistCount = useMemo(
    () => games.filter((g) => g.status === "wishlist").length,
    [games]
  );
  const comingSoonCount = useMemo(
    () =>
      games.filter((g) => g.status === "wishlist" && g.comingSoon).length,
    [games]
  );
  const playedCount = useMemo(
    () => games.filter((g) => g.status === "played").length,
    [games]
  );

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
      if (onlyFavorite && !g.isFavorite) return false;
      if (onlyDiscount && (g.comingSoon || g.discountPercent <= 0)) return false;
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
    onlyFavorite,
    onlyDiscount,
    activeFilterMemberIds,
    minPlayersFilter,
    onlyMac,
    sortBy,
  ]);

  const filteredRecommendations = useMemo(() => {
    const oneYearAgoSec = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60;
    return recommendations.filter((item) => {
      if (discoverFilter === "recent") {
        return (
          item.releaseTimestamp !== null &&
          item.releaseTimestamp >= oneYearAgoSec
        );
      }
      if (discoverFilter === "discount") {
        return !item.isFree && item.discountPercent > 0;
      }
      return true;
    });
  }, [recommendations, discoverFilter]);

  const isMemberFiltering = activeFilterMemberIds.length > 0;

  const hasActiveFilters =
    onlyFavorite ||
    onlyDiscount ||
    isMemberFiltering ||
    minPlayersFilter !== null ||
    onlyMac;

  return (
    <div className="min-h-screen bg-[#F3F7FD]">
      {/* 常時表示クイック追加バー */}
      <QuickAddBar
        activeTab={activeTab}
        members={members}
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
              discoverCount={hasLoadedDiscover ? recommendations.length : null}
              onlyFavorite={onlyFavorite}
              onToggleFavorite={() => setOnlyFavorite((v) => !v)}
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
              discoverFilter={discoverFilter}
              onChangeDiscoverFilter={setDiscoverFilter}
              onRefreshDiscover={handleRefreshDiscover}
              isRefreshingDiscover={isRefreshingDiscover}
              onResetDismissed={handleResetDismissed}
              isResettingDismissed={isResettingDismissed}
            />

            {activeTab === "discover" ? (
              isTabSwitching || isDiscoverLoading ? (
                <CardGridSkeleton count={8} />
              ) : filteredRecommendations.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D3E2F4] bg-white/85 px-6 py-16 text-center shadow-[0_6px_24px_-6px_rgba(120,165,215,0.12)]">
                  <Sparkles className="mb-2 h-6 w-6 text-[#6FAEF6]" />
                  <p className="text-sm font-medium text-[#5B7896]">
                    {discoverFilter !== "all"
                      ? "この条件に一致するおすすめゲームがありません"
                      : "現在表示できるおすすめゲームがありません。「再計算」または「非表示をリセット」をお試しください。"}
                  </p>
                  {discoverFilter !== "all" && (
                    <button
                      type="button"
                      onClick={() => setDiscoverFilter("all")}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#DCE8F6] bg-white px-4 py-2 text-xs font-semibold text-[#3B5B7C] shadow-2xs hover:bg-[#F3F8FE]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      すべて表示に戻す
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {filteredRecommendations.map((item) => (
                    <DiscoverCard
                      key={item.steamAppId}
                      item={item}
                      onSelect={setSelectedDiscoverItem}
                      onAddToWishlist={handleAddDiscoverToWishlist}
                      onDismiss={handleDismissDiscover}
                    />
                  ))}
                </div>
              )
            ) : isTabSwitching ? (
              <CardGridSkeleton
                count={Math.max(4, Math.min(8, tabGames.length || 4))}
              />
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
                      setOnlyFavorite(false);
                      setOnlyDiscount(false);
                      setActiveFilterMemberIds([]);
                      setMinPlayersFilter(null);
                      setOnlyMac(false);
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
                    onToggleFavorite={handleToggleFavorite}
                    onToggleStatus={handleToggleStatus}
                    onEdit={setEditingGame}
                    onDelete={setDeletingGame}
                    onOpenPreview={
                      activeTab === "wishlist"
                        ? (g) => setPreviewWishlistGameId(g.id)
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
        onClose={() => {
          setSelectedDiscoverItem(null);
          setPreviewWishlistGameId(null);
        }}
        onAddToWishlist={handleAddDiscoverToWishlist}
        onDismiss={handleDismissDiscover}
        onToggleFavorite={handleToggleFavorite}
        onToggleStatus={handleToggleStatus}
        onEditGame={setEditingGame}
      />

      <EditGameModal
        game={editingGame}
        members={members}
        onClose={() => setEditingGame(null)}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmModal
        game={deletingGame}
        onClose={() => setDeletingGame(null)}
        onConfirm={handleConfirmDelete}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
