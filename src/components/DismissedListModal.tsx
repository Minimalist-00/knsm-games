"use client";

import { useEffect, useMemo, useState } from "react";
import {
  X,
  EyeOff,
  RotateCcw,
  Plus,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import {
  formatJpy,
  type DismissReason,
  type DismissedRecommendationItem,
} from "@/types/game";

interface DismissedListModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRestoreToDiscover: (item: DismissedRecommendationItem) => Promise<void>;
  onMoveToWishlist: (item: DismissedRecommendationItem) => Promise<void>;
  onResetAll: () => Promise<void>;
  onCountChange?: (count: number) => void;
}

type ReasonFilter = "all" | DismissReason;

export function DismissedListModal({
  isOpen,
  onClose,
  onRestoreToDiscover,
  onMoveToWishlist,
  onResetAll,
  onCountChange,
}: DismissedListModalProps) {
  const [items, setItems] = useState<DismissedRecommendationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonFilter, setReasonFilter] = useState<ReasonFilter>("all");
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
  const [busyAction, setBusyAction] = useState<{
    appId: number;
    kind: "restore" | "wishlist";
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setReasonFilter("all");
    setConfirmResetAll(false);

    fetch("/api/recommendations/dismiss", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load");
        const data = (await res.json()) as {
          items?: DismissedRecommendationItem[];
        };
        if (!cancelled) {
          const loaded = data.items ?? [];
          setItems(loaded);
          onCountChange?.(loaded.length);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("非表示一覧の読み込みに失敗しました");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, onCountChange]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyAction && !isResettingAll) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, busyAction, isResettingAll, onClose]);

  const counts = useMemo(() => {
    let played = 0;
    let notInterested = 0;
    for (const item of items) {
      if (item.reason === "played") played++;
      else notInterested++;
    }
    return { all: items.length, played, notInterested };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (reasonFilter === "all") return items;
    return items.filter((item) => item.reason === reasonFilter);
  }, [items, reasonFilter]);

  if (!isOpen) return null;

  const isAnyBusy = Boolean(busyAction) || isResettingAll;

  const handleRestore = async (item: DismissedRecommendationItem) => {
    if (isAnyBusy) return;
    setBusyAction({ appId: item.steamAppId, kind: "restore" });
    try {
      await onRestoreToDiscover(item);
      setItems((prev) => {
        const next = prev.filter((i) => i.steamAppId !== item.steamAppId);
        onCountChange?.(next.length);
        return next;
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleMoveToWishlist = async (item: DismissedRecommendationItem) => {
    if (isAnyBusy) return;
    setBusyAction({ appId: item.steamAppId, kind: "wishlist" });
    try {
      await onMoveToWishlist(item);
      setItems((prev) => {
        const next = prev.filter((i) => i.steamAppId !== item.steamAppId);
        onCountChange?.(next.length);
        return next;
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmResetAll = async () => {
    if (isAnyBusy) return;
    setIsResettingAll(true);
    try {
      await onResetAll();
      setItems([]);
      onCountChange?.(0);
      setConfirmResetAll(false);
    } finally {
      setIsResettingAll(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3550]/45 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dismissed-list-title"
      onClick={() => {
        if (!isAnyBusy) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DCE8F6] bg-white shadow-[0_24px_60px_-12px_rgba(30,53,80,0.3)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EDF3FA] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF5FC] text-[#5B7896]">
              <EyeOff className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="dismissed-list-title"
                className="text-base font-bold text-[#2B4865]"
              >
                非表示一覧
              </h2>
              <p className="text-xs text-[#6B84A0]">
                「戻す」でおすすめ候補に復元できます
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isAnyBusy}
            aria-label="閉じる"
            className="rounded-full p-1.5 text-[#8BA4BF] transition hover:bg-[#EFF5FC] hover:text-[#2B4865] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 切り替えフィルター */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EDF3FA] bg-[#FAFDFE] px-5 py-2.5 sm:px-6">
          {(
            [
              { id: "all", label: "すべて", count: counts.all },
              { id: "played", label: "もう遊んだ", count: counts.played },
              {
                id: "not_interested",
                label: "興味なし",
                count: counts.notInterested,
              },
            ] as const
          ).map((tab) => {
            const active = reasonFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReasonFilter(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-[#EAF3FE] text-[#2B5D95] shadow-2xs ring-1 ring-[#8EC5FC]"
                    : "bg-white text-[#5B7896] ring-1 ring-[#DCE8F6] hover:text-[#2B4865]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    active
                      ? "bg-white text-[#2B5D95]"
                      : "bg-[#EFF5FC] text-[#6B84A0]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 本文 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-[#6B84A0]">
              <Loader2 className="h-6 w-6 animate-spin text-[#69ABF5]" />
              <span>読み込み中...</span>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-8 text-center text-xs font-medium text-rose-600">
              {error}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D3E2F4] bg-[#FAFDFE] px-6 py-12 text-center">
              <EyeOff className="h-6 w-6 text-[#9BB2CA]" />
              <p className="text-sm font-medium text-[#5B7896]">
                {items.length === 0
                  ? "非表示にしたゲームはありません"
                  : "該当するゲームはありません"}
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredItems.map((item) => {
                const isRestoring =
                  busyAction?.appId === item.steamAppId &&
                  busyAction.kind === "restore";
                const isMoving =
                  busyAction?.appId === item.steamAppId &&
                  busyAction.kind === "wishlist";
                const hasDiscount =
                  !item.isFree &&
                  item.discountPercent > 0 &&
                  item.priceInitial !== null &&
                  item.priceFinal !== null &&
                  item.priceFinal < item.priceInitial;
                const isPlayedReason = item.reason === "played";

                return (
                  <li
                    key={item.steamAppId}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E2ECF7] bg-[#FAFDFE] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <a
                        href={item.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EAF1FA] sm:w-28"
                      >
                        <img
                          src={item.headerImage}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
                        />
                      </a>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              isPlayedReason
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-100 text-slate-600"
                            }`}
                          >
                            {isPlayedReason ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <EyeOff className="h-3 w-3" />
                            )}
                            <span>
                              {isPlayedReason ? "もう遊んだ" : "興味なし"}
                            </span>
                          </span>
                        </div>

                        <a
                          href={item.storeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1 text-sm font-bold text-[#2B4865] transition hover:text-[#4A89DC]"
                        >
                          <span className="truncate">{item.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-[#8BA4BF]" />
                        </a>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {item.isFree ? (
                            <span className="font-bold text-emerald-600">
                              無料
                            </span>
                          ) : hasDiscount ? (
                            <>
                              <span className="text-[#90A6BF] line-through">
                                {formatJpy(item.priceInitial!)}
                              </span>
                              <span className="font-bold text-emerald-600">
                                {formatJpy(item.priceFinal!)}
                              </span>
                              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                -{item.discountPercent}%
                              </span>
                            </>
                          ) : item.priceFinal !== null ? (
                            <span className="font-semibold text-[#3B5B7C]">
                              {formatJpy(item.priceFinal)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* アクションボタン */}
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestore(item)}
                        disabled={isAnyBusy}
                        className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#DCE8F6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#F3F8FE] active:scale-[0.98] disabled:opacity-50 sm:flex-none"
                      >
                        {isRestoring ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        <span>戻す</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveToWishlist(item)}
                        disabled={isAnyBusy}
                        className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50 sm:flex-none"
                      >
                        {isMoving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        <span>やりたいへ</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* フッター（すべてリセット） */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF3FA] bg-[#FAFDFE] px-5 py-3 sm:px-6">
            {confirmResetAll ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-rose-600">
                  非表示（{items.length}件）をすべておすすめ候補に戻しますか？
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(false)}
                    disabled={isResettingAll}
                    className="rounded-full border border-[#DCE8F6] bg-white px-3 py-1 text-xs font-medium text-[#5B7896] transition hover:bg-[#F3F8FE] disabled:opacity-50"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmResetAll}
                    disabled={isResettingAll}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-3.5 py-1 text-xs font-bold text-white transition hover:bg-rose-600 disabled:opacity-50"
                  >
                    {isResettingAll ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                    <span>リセットする</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex w-full items-center justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(true)}
                  disabled={isAnyBusy}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#8BA4BF] transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>すべてリセット</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
