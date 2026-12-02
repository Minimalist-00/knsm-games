"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { RotateCcw } from "lucide-react";
import type {
  GameItem,
  GameStatus,
  MemberProfile,
  OsFilterOption,
  SortOption,
  ToastMessage,
} from "@/types/game";
import { QuickAddBar } from "./QuickAddBar";
import { FilterBar } from "./FilterBar";
import { GameCard } from "./GameCard";
import { EditGameModal, DeleteConfirmModal } from "./EditGameModal";
import { FullPageSkeleton, CardGridSkeleton } from "./SkeletonLoader";
import { ToastContainer } from "./ToastContainer";

export function GamesApp() {
  const [games, setGames] = useState<GameItem[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isTabSwitching, setIsTabSwitching] = useState(false);

  const [activeTab, setActiveTab] = useState<GameStatus>("wishlist");
  const [onlyFavorite, setOnlyFavorite] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [minPlayersFilter, setMinPlayersFilter] = useState<number | null>(null);
  const [osFilter, setOsFilter] = useState<OsFilterOption>("all");
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");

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

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  const handleTabChange = (nextTab: GameStatus) => {
    if (nextTab === activeTab) return;
    setIsTabSwitching(true);
    setActiveTab(nextTab);
    if (nextTab === "played") {
      setShowComingSoon(false);
    }
    // レイアウトシフトのない短いスケルトン切替演出
    setTimeout(() => {
      setIsTabSwitching(false);
    }, 180);
  };

  const handleGameAdded = (newGame: GameItem) => {
    setGames((prev) => [newGame, ...prev]);
    if (newGame.status !== activeTab) {
      setActiveTab(newGame.status);
    }
    if (newGame.comingSoon && newGame.status === "wishlist") {
      setShowComingSoon(true);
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
      // ロールバック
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

  const handleToggleMember = async (game: GameItem, memberId: string) => {
    const current = game.memberIds ?? [
      "member_1",
      "member_2",
      "member_3",
      "member_4",
    ];
    const nextMemberIds = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];

    setGames((prev) =>
      prev.map((g) =>
        g.id === game.id ? { ...g, memberIds: nextMemberIds } : g
      )
    );

    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberIds: nextMemberIds }),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) => prev.map((g) => (g.id === game.id ? data.game : g)));
    } catch {
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, memberIds: current } : g))
      );
      notify("error", "参加メンバーの更新に失敗しました");
    }
  };

  const handleSaveEdit = async (
    id: number,
    memo: string,
    maxPlayers: number | null
  ) => {
    try {
      const res = await fetch(`/api/games/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo, maxPlayers }),
      });
      if (!res.ok) throw new Error("Save failed");
      const data = (await res.json()) as { game: GameItem };
      setGames((prev) => prev.map((g) => (g.id === id ? data.game : g)));
      notify("success", "メモ・最大人数を更新しました");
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
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const wishlistCount = useMemo(
    () =>
      games.filter((g) => g.status === "wishlist" && !g.comingSoon).length,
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

  // 現在のタブに属するゲーム（発売前ゲームは原則非表示、showComingSoon ON時に発売前を表示）
  const tabGames = useMemo(
    () =>
      games.filter((g) => {
        if (g.status !== activeTab) return false;
        if (activeTab === "wishlist") {
          return showComingSoon ? g.comingSoon : !g.comingSoon;
        }
        return true;
      }),
    [games, activeTab, showComingSoon]
  );

  // フィルター＆ソート適用
  const filteredGames = useMemo(() => {
    const result = tabGames.filter((g) => {
      if (onlyFavorite && !g.isFavorite) return false;
      if (onlyDiscount && (g.comingSoon || g.discountPercent <= 0)) return false;
      if (selectedMemberIds.length > 0) {
        const gameMembers = g.memberIds ?? [
          "member_1",
          "member_2",
          "member_3",
          "member_4",
        ];
        const matchesAllMembers = selectedMemberIds.every((mid) =>
          gameMembers.includes(mid)
        );
        if (!matchesAllMembers) return false;
      }
      if (minPlayersFilter !== null) {
        if (g.maxPlayers === null || g.maxPlayers < minPlayersFilter) {
          return false;
        }
      }
      if (osFilter === "mac" && !g.supportsMac) {
        return false;
      }
      if (osFilter === "windows_only" && g.supportsMac) {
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
    selectedMemberIds,
    minPlayersFilter,
    osFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    onlyFavorite ||
    onlyDiscount ||
    selectedMemberIds.length > 0 ||
    minPlayersFilter !== null ||
    osFilter !== "all";

  return (
    <div className="min-h-screen bg-[#F3F7FD]">
      {/* 常時表示クイック追加バー */}
      <QuickAddBar
        activeTab={activeTab}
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
              onlyFavorite={onlyFavorite}
              onToggleFavorite={() => setOnlyFavorite((v) => !v)}
              onlyDiscount={onlyDiscount}
              onToggleDiscount={() => setOnlyDiscount((v) => !v)}
              sortBy={sortBy}
              onSortChange={setSortBy}
              members={members}
              selectedMemberIds={selectedMemberIds}
              onToggleMemberFilter={handleToggleMemberFilter}
              onClearMemberFilter={() => setSelectedMemberIds([])}
              minPlayersFilter={minPlayersFilter}
              onChangeMinPlayers={setMinPlayersFilter}
              osFilter={osFilter}
              onChangeOsFilter={setOsFilter}
              showComingSoon={showComingSoon}
              onToggleComingSoon={() => setShowComingSoon((v) => !v)}
              comingSoonCount={comingSoonCount}
            />

            {isTabSwitching ? (
              <CardGridSkeleton count={Math.max(4, Math.min(8, tabGames.length || 4))} />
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
                      setSelectedMemberIds([]);
                      setMinPlayersFilter(null);
                      setOsFilter("all");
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
                    onToggleMember={handleToggleMember}
                    onEdit={setEditingGame}
                    onDelete={setDeletingGame}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <EditGameModal
        game={editingGame}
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
