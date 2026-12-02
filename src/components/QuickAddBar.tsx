"use client";

import { useState, useEffect, useRef } from "react";
import {
  Search,
  Plus,
  Loader2,
  X,
  Link as LinkIcon,
  Users,
  StickyNote,
  Gamepad2,
} from "lucide-react";
import {
  formatJpy,
  type GameItem,
  type GameStatus,
  type SteamSearchCandidate,
} from "@/types/game";

interface QuickAddBarProps {
  activeTab: GameStatus;
  onGameAdded: (game: GameItem) => void;
  onNotify: (type: "success" | "error" | "info", message: string) => void;
}

function extractAppIdClient(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const id = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
  const match = trimmed.match(/store\.steampowered\.com\/app\/(\d+)/i);
  if (match?.[1]) {
    const id = Number.parseInt(match[1], 10);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
  return null;
}

export function QuickAddBar({
  activeTab,
  onGameAdded,
  onNotify,
}: QuickAddBarProps) {
  const [query, setQuery] = useState("");
  const [selectedCandidate, setSelectedCandidate] =
    useState<SteamSearchCandidate | null>(null);
  const [memo, setMemo] = useState("");
  const [playerCount, setPlayerCount] = useState("");
  const [targetStatus, setTargetStatus] = useState<GameStatus>(activeTab);

  const [candidates, setCandidates] = useState<SteamSearchCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  // タブ切り替え時に追加先も自動同期
  useEffect(() => {
    setTargetStatus(activeTab);
  }, [activeTab]);

  // 外側クリックでドロップダウンを閉じる
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const detectedAppId = extractAppIdClient(query);

  // ゲーム名インクリメンタル検索
  useEffect(() => {
    const trimmed = query.trim();

    if (!trimmed || detectedAppId !== null || selectedCandidate) {
      setCandidates([]);
      setIsSearching(false);
      setShowDropdown(false);
      return;
    }

    if (trimmed.length < 2) {
      setCandidates([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsSearching(true);
      setShowDropdown(true);

      try {
        const res = await fetch(
          `/api/steam/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Search failed");
        const data = (await res.json()) as { items?: SteamSearchCandidate[] };
        setCandidates(data.items ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setCandidates([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, detectedAppId, selectedCandidate]);

  const handleSelectCandidate = (candidate: SteamSearchCandidate) => {
    setSelectedCandidate(candidate);
    setQuery(candidate.name);
    setShowDropdown(false);
  };

  const handleClearSelection = () => {
    setSelectedCandidate(null);
    setQuery("");
    setCandidates([]);
    setShowDropdown(false);
  };

  const canSubmit = Boolean(selectedCandidate || detectedAppId) && !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      if (query.trim() && candidates.length > 0) {
        // 候補があるのに未選択なら最初の候補を表示促す
        setShowDropdown(true);
        onNotify("info", "検索候補からゲームを選択してください");
      } else if (query.trim()) {
        onNotify("info", "Steam URLを貼るか、検索候補からゲームを選択してください");
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = selectedCandidate
        ? {
            steamAppId: selectedCandidate.appId,
            status: targetStatus,
            memo,
            playerCount,
          }
        : {
            input: query.trim(),
            status: targetStatus,
            memo,
            playerCount,
          };

      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        game?: GameItem;
        error?: string;
      };

      if (!res.ok) {
        onNotify(
          res.status === 409 ? "info" : "error",
          data.error || "ゲームの追加に失敗しました"
        );
        return;
      }

      if (data.game) {
        onGameAdded(data.game);
        const listLabel =
          data.game.status === "played" ? "プレイ済み" : "やりたいゲーム";
        onNotify("success", `「${data.game.title}」を${listLabel}に追加しました`);
        setQuery("");
        setSelectedCandidate(null);
        setMemo("");
        setPlayerCount("");
        setCandidates([]);
        setShowDropdown(false);
      }
    } catch {
      onNotify("error", "通信エラーが発生しました");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      ref={containerRef}
      className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF8F5]/95 backdrop-blur-md"
    >
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* 1行目: ブランドロゴ + Steam URL/ゲーム名入力 + 追加先切替 + 追加ボタン */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="flex items-center justify-between lg:shrink-0">
              <div className="flex items-center gap-2 pr-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <span className="text-base font-bold tracking-tight text-stone-800">
                  KNSM Games
                </span>
              </div>

              {/* モバイル用 追加先スイッチ */}
              <div className="flex rounded-xl border border-stone-200 bg-white p-0.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setTargetStatus("wishlist")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    targetStatus === "wishlist"
                      ? "bg-amber-600 text-white"
                      : "text-stone-600 hover:text-stone-800"
                  }`}
                >
                  やりたい
                </button>
                <button
                  type="button"
                  onClick={() => setTargetStatus("played")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    targetStatus === "played"
                      ? "bg-stone-800 text-white"
                      : "text-stone-600 hover:text-stone-800"
                  }`}
                >
                  プレイ済み
                </button>
              </div>
            </div>

            {/* 検索 / URL 入力欄 */}
            <div className="relative flex-1">
              <div className="relative flex items-center">
                <div className="pointer-events-none absolute left-3.5 text-stone-400">
                  {detectedAppId ? (
                    <LinkIcon className="h-4 w-4 text-amber-600" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </div>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (selectedCandidate) {
                      setSelectedCandidate(null);
                    }
                  }}
                  onFocus={() => {
                    if (candidates.length > 0 && !selectedCandidate) {
                      setShowDropdown(true);
                    }
                  }}
                  placeholder="Steam URL またはゲーム名で検索..."
                  aria-label="Steam URLまたはゲーム名"
                  className={`h-11 w-full rounded-xl border border-stone-200 bg-white pl-10 text-sm text-stone-800 placeholder:text-stone-400 shadow-2xs transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 ${
                    query ? "pr-24" : "pr-4"
                  }`}
                />

                <div className="absolute right-2 flex items-center gap-1.5">
                  {detectedAppId && !selectedCandidate && (
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 border border-amber-200/80">
                      AppID: {detectedAppId}
                    </span>
                  )}
                  {selectedCandidate && (
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200/80">
                      選択済
                    </span>
                  )}
                  {isSearching && (
                    <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  )}
                  {query && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
                      aria-label="入力をクリア"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Steam 検索候補ドロップダウン */}
              {showDropdown && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl shadow-stone-900/10">
                  {isSearching ? (
                    <div className="space-y-2 p-3">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="flex items-center gap-3">
                          <div className="h-10 w-24 shrink-0 rounded-lg skeleton-shimmer" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3.5 w-2/3 rounded skeleton-shimmer" />
                            <div className="h-3 w-1/4 rounded skeleton-shimmer" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : candidates.length === 0 ? (
                    <div className="px-4 py-5 text-center text-sm text-stone-500">
                      該当するSteamゲームが見つかりませんでした
                    </div>
                  ) : (
                    <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto">
                      {candidates.map((item) => (
                        <li key={item.appId}>
                          <button
                            type="button"
                            onClick={() => handleSelectCandidate(item)}
                            className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-amber-50/70"
                          >
                            <img
                              src={item.tinyImage}
                              alt={item.name}
                              className="h-10 w-24 shrink-0 rounded-lg bg-stone-100 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-stone-800">
                                {item.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                                {item.priceFinal !== null ? (
                                  item.priceFinal === 0 ? (
                                    <span className="font-medium text-stone-700">
                                      無料
                                    </span>
                                  ) : (
                                    <>
                                      <span className="font-semibold text-stone-700">
                                        {formatJpy(item.priceFinal)}
                                      </span>
                                      {item.discountPercent > 0 && (
                                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                          -{item.discountPercent}%
                                        </span>
                                      )}
                                    </>
                                  )
                                ) : (
                                  <span>詳細取得時に価格確認</span>
                                )}
                              </div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* PC用 追加先スイッチ */}
            <div className="hidden rounded-xl border border-stone-200 bg-white p-1 lg:flex lg:shrink-0">
              <button
                type="button"
                onClick={() => setTargetStatus("wishlist")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  targetStatus === "wishlist"
                    ? "bg-amber-600 text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-800"
                }`}
              >
                やりたい
              </button>
              <button
                type="button"
                onClick={() => setTargetStatus("played")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  targetStatus === "played"
                    ? "bg-stone-800 text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-800"
                }`}
              >
                プレイ済み
              </button>
            </div>

            {/* 追加ボタン (PC) */}
            <button
              type="submit"
              disabled={!canSubmit}
              className="hidden h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-300 lg:inline-flex"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>追加</span>
            </button>
          </div>

          {/* 2行目: メモ・プレイ人数（開いた瞬間にすぐ入力可能）+ モバイル用追加ボタン */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <StickyNote className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="一言メモ（例：セール来たら4人で買いたい！）"
                aria-label="一言メモ"
                className="h-9 w-full rounded-xl border border-stone-200/90 bg-white pl-8 pr-3 text-sm text-stone-700 placeholder:text-stone-400 transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1 sm:w-44 sm:flex-none">
                <Users className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={playerCount}
                  onChange={(e) => setPlayerCount(e.target.value)}
                  placeholder="人数（例: 1〜4人）"
                  aria-label="プレイ人数"
                  className="h-9 w-full rounded-xl border border-stone-200/90 bg-white pl-8 pr-3 text-sm text-stone-700 placeholder:text-stone-400 transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-300 lg:hidden"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>追加</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
