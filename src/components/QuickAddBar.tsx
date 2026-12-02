"use client";

import { useState, useEffect, useRef } from "react";
import {
  Search,
  Plus,
  Loader2,
  X,
  Link as LinkIcon,
  MessageSquareText,
  Minus,
  Users,
} from "lucide-react";
import {
  formatJpy,
  type GameItem,
  type GameStatus,
  type MemberProfile,
  type SteamSearchCandidate,
} from "@/types/game";
import { MemberAvatar } from "./MemberAvatar";

const ALL_MEMBER_IDS = ["member_1", "member_2", "member_3", "member_4"];

interface QuickAddBarProps {
  activeTab: GameStatus;
  members: MemberProfile[];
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
  members,
  onGameAdded,
  onNotify,
}: QuickAddBarProps) {
  const [query, setQuery] = useState("");
  const [selectedCandidate, setSelectedCandidate] =
    useState<SteamSearchCandidate | null>(null);
  const [memo, setMemo] = useState("");
  const [maxPlayers, setMaxPlayers] = useState<number | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([
    ...ALL_MEMBER_IDS,
  ]);
  const [targetStatus, setTargetStatus] = useState<GameStatus>(activeTab);

  const [candidates, setCandidates] = useState<SteamSearchCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setTargetStatus(activeTab);
  }, [activeTab]);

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

  const handleToggleMember = (memberId: string) => {
    setSelectedMemberIds((prev) => {
      if (prev.includes(memberId)) {
        // 全員OFFは避け、最後の1人ならそのまま残す
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const canSubmit = Boolean(selectedCandidate || detectedAppId) && !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      if (query.trim() && candidates.length > 0) {
        setShowDropdown(true);
        onNotify("info", "検索候補からゲームを選択してください");
      } else if (query.trim()) {
        onNotify(
          "info",
          "Steam URLを貼るか、検索候補からゲームを選択してください"
        );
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
            memberIds: selectedMemberIds,
            ...(maxPlayers !== null ? { maxPlayers } : {}),
          }
        : {
            input: query.trim(),
            status: targetStatus,
            memo,
            memberIds: selectedMemberIds,
            ...(maxPlayers !== null ? { maxPlayers } : {}),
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
        setMaxPlayers(null);
        setSelectedMemberIds([...ALL_MEMBER_IDS]);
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
    <>
      {/* 固定トップヘッダー（不透明背景） */}
      <header className="sticky top-0 z-30 border-b border-[#E2ECF7] bg-white">
        <div className="mx-auto flex h-13 max-w-7xl items-center justify-between px-4 sm:h-14 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/app-icon.png"
              alt="KNSM NextPlay"
              className="h-8 w-8 shrink-0 rounded-full object-cover shadow-[0_3px_10px_-2px_rgba(105,155,215,0.45)] sm:h-9 sm:w-9"
            />
            <span className="whitespace-nowrap text-base font-bold tracking-tight text-[#2B4865]">
              KNSM NextPlay
            </span>
          </div>

          {/* モバイル用 追加先スイッチ */}
          <div className="flex shrink-0 rounded-full border border-[#DCE8F6] bg-[#F4F8FE] p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => setTargetStatus("wishlist")}
              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                targetStatus === "wishlist"
                  ? "bg-[#7CB9F7] text-white shadow-2xs"
                  : "text-[#65809C] hover:text-[#2B4865]"
              }`}
            >
              やりたい
            </button>
            <button
              type="button"
              onClick={() => setTargetStatus("played")}
              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                targetStatus === "played"
                  ? "bg-[#3A5A7C] text-white shadow-2xs"
                  : "text-[#65809C] hover:text-[#2B4865]"
              }`}
            >
              プレイ済み
            </button>
          </div>
        </div>
      </header>

      {/* クイック追加バー（スクロールと一緒に流れる） */}
      <section ref={containerRef} className="bg-[#F3F7FD]">
        <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-6 sm:pt-4">
          <form
            onSubmit={handleSubmit}
            className="space-y-2.5 rounded-2xl border border-[#E2ECF7] bg-white p-3 shadow-[0_6px_24px_-6px_rgba(120,165,215,0.16)] sm:rounded-3xl sm:p-3.5"
          >
            {/* 1行目: Steam URL/ゲーム名入力 + 追加先切替(PC) + 追加ボタン(PC) */}
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">

            {/* 検索 / URL 入力欄 */}
            <div className="relative flex-1">
              <div className="relative flex items-center">
                <div className="pointer-events-none absolute left-3.5 text-[#8BA4BF]">
                  {detectedAppId ? (
                    <LinkIcon className="h-4 w-4 text-[#69ABF5]" />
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
                  className={`h-11 w-full rounded-2xl border border-[#D8E6F6] bg-[#FAFDFE] pl-10 text-sm text-[#2B4865] placeholder:text-[#96ADC6] transition focus:border-[#7CB9F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7CB9F7]/25 ${
                    query ? "pr-24" : "pr-4"
                  }`}
                />

                <div className="absolute right-2 flex items-center gap-1.5">
                  {detectedAppId && !selectedCandidate && (
                    <span className="rounded-full border border-[#CBE0F7] bg-[#EFF6FE] px-2 py-0.5 text-[11px] font-medium text-[#3A6EA5]">
                      AppID: {detectedAppId}
                    </span>
                  )}
                  {selectedCandidate && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      選択済
                    </span>
                  )}
                  {isSearching && (
                    <Loader2 className="h-4 w-4 animate-spin text-[#69ABF5]" />
                  )}
                  {query && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="rounded-full p-1 text-[#8BA4BF] hover:bg-[#EFF5FC] hover:text-[#2B4865]"
                      aria-label="入力をクリア"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Steam 検索候補ドロップダウン */}
              {showDropdown && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-2xl border border-[#DCE8F6] bg-white shadow-[0_12px_32px_-8px_rgba(90,140,200,0.22)]">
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
                    <div className="px-4 py-5 text-center text-sm text-[#7A92AD]">
                      該当するSteamゲームが見つかりませんでした
                    </div>
                  ) : (
                    <ul className="max-h-80 divide-y divide-[#EFF5FC] overflow-y-auto">
                      {candidates.map((item) => (
                        <li key={item.appId}>
                          <button
                            type="button"
                            onClick={() => handleSelectCandidate(item)}
                            className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-[#F3F8FE]"
                          >
                            <img
                              src={item.tinyImage}
                              alt={item.name}
                              className="h-10 w-24 shrink-0 rounded-lg bg-[#EFF5FC] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[#2B4865]">
                                {item.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2 text-xs text-[#6B84A0]">
                                {item.priceFinal !== null ? (
                                  item.priceFinal === 0 ? (
                                    <span className="font-medium text-emerald-600">
                                      無料
                                    </span>
                                  ) : (
                                    <>
                                      <span className="font-semibold text-[#2B4865]">
                                        {formatJpy(item.priceFinal)}
                                      </span>
                                      {item.discountPercent > 0 && (
                                        <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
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
            <div className="hidden rounded-full border border-[#DCE8F6] bg-[#F4F8FE] p-1 lg:flex lg:shrink-0">
              <button
                type="button"
                onClick={() => setTargetStatus("wishlist")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  targetStatus === "wishlist"
                    ? "bg-[#7CB9F7] text-white shadow-xs"
                    : "text-[#65809C] hover:text-[#2B4865]"
                }`}
              >
                やりたい
              </button>
              <button
                type="button"
                onClick={() => setTargetStatus("played")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  targetStatus === "played"
                    ? "bg-[#3A5A7C] text-white shadow-xs"
                    : "text-[#65809C] hover:text-[#2B4865]"
                }`}
              >
                プレイ済み
              </button>
            </div>

            {/* 追加ボタン (PC) */}
            <button
              type="submit"
              disabled={!canSubmit}
              className="hidden h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-6 text-sm font-semibold text-white shadow-[0_6px_16px_-4px_rgba(111,174,246,0.6)] transition hover:from-[#79B9FB] hover:to-[#5EA2F3] active:scale-[0.98] disabled:cursor-not-allowed disabled:from-[#C7DCF2] disabled:to-[#C7DCF2] disabled:shadow-none lg:inline-flex"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>追加</span>
            </button>
          </div>

          {/* 2行目: 一言メモ（任意）+ 参加メンバー選択 + 最大人数ステッパー + モバイル用追加ボタン */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[140px] flex-1">
              <MessageSquareText className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8BA4BF]" />
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="一言メモ（任意）"
                aria-label="一言メモ"
                className="h-9 w-full rounded-xl border border-[#DCE8F6] bg-[#FAFDFE] pl-8 pr-3 text-sm text-[#2B4865] placeholder:text-[#96ADC6] transition focus:border-[#7CB9F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7CB9F7]/25"
              />
            </div>

            {/* 参加メンバー選択（初期4人全員ON、クリックでOFF/ON） */}
            {members.length > 0 && (
              <div
                data-testid="quick-add-members"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE8F6] bg-[#FAFDFE] px-2"
                aria-label="追加時の参加メンバー選択"
              >
                {members.map((member) => {
                  const active = selectedMemberIds.includes(member.id);
                  return (
                    <MemberAvatar
                      key={member.id}
                      member={member}
                      size="sm"
                      active={active}
                      onClick={() => handleToggleMember(member.id)}
                      title={`${member.name}: ${active ? "参加ON" : "参加OFF"}`}
                    />
                  );
                })}
              </div>
            )}

            {/* 最大プレイ人数ステッパー */}
            <div
              className="inline-flex h-9 shrink-0 items-center rounded-xl border border-[#DCE8F6] bg-[#FAFDFE] px-0.5 sm:px-1"
              aria-label="最大プレイ人数設定"
            >
              <Users className="ml-1 mr-0.5 hidden h-3.5 w-3.5 text-[#8BA4BF] sm:block" />
              <button
                type="button"
                onClick={() =>
                  setMaxPlayers((prev) =>
                    prev === null ? null : prev <= 1 ? null : prev - 1
                  )
                }
                disabled={maxPlayers === null}
                aria-label="最大人数を減らす"
                className="flex h-7 w-6 items-center justify-center rounded-lg text-[#5B7896] transition hover:bg-[#EAF3FE] hover:text-[#2B4865] disabled:opacity-30 sm:w-7"
              >
                <Minus className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
              <span className="min-w-[34px] text-center text-xs font-semibold text-[#2B4865] sm:min-w-[44px]">
                {maxPlayers === null ? "自動" : `${maxPlayers}人`}
              </span>
              <button
                type="button"
                onClick={() =>
                  setMaxPlayers((prev) =>
                    prev === null ? 4 : Math.min(16, prev + 1)
                  )
                }
                disabled={maxPlayers !== null && maxPlayers >= 16}
                aria-label="最大人数を増やす"
                className="flex h-7 w-6 items-center justify-center rounded-lg text-[#5B7896] transition hover:bg-[#EAF3FE] hover:text-[#2B4865] disabled:opacity-30 sm:w-7"
              >
                <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-4 text-sm font-semibold text-white shadow-[0_4px_12px_-2px_rgba(111,174,246,0.55)] transition hover:from-[#79B9FB] hover:to-[#5EA2F3] active:scale-[0.98] disabled:cursor-not-allowed disabled:from-[#C7DCF2] disabled:to-[#C7DCF2] disabled:shadow-none lg:hidden"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>追加</span>
            </button>
          </div>
          </form>
        </div>
      </section>
    </>
  );
}
