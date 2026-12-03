"use client";

import { useState } from "react";
import { Sparkles, Plus, EyeOff, Loader2, ThumbsUp } from "lucide-react";
import { formatJpy, type RecommendationItem } from "@/types/game";

interface DiscoverCardProps {
  item: RecommendationItem;
  onSelect: (item: RecommendationItem) => void;
  onAddToWishlist: (item: RecommendationItem) => Promise<void> | void;
  onDismiss: (item: RecommendationItem) => Promise<void>;
}

export function DiscoverCard({
  item,
  onSelect,
  onAddToWishlist,
  onDismiss,
}: DiscoverCardProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);

  const hasDiscount =
    !item.isFree &&
    item.discountPercent > 0 &&
    item.priceInitial !== null &&
    item.priceFinal !== null &&
    item.priceFinal < item.priceInitial;

  const displayTags = (
    item.tags.length > 0 ? item.tags : item.genres
  )
    .filter(
      (t) =>
        !["オンライン協力プレイ", "マルチプレイヤー", "協力プレイ"].includes(t)
    )
    .slice(0, 3);

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAdding || isDismissing) return;
    setIsAdding(true);
    try {
      await onAddToWishlist(item);
    } finally {
      setIsAdding(false);
    }
  };

  const handleDismiss = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAdding || isDismissing) return;
    setIsDismissing(true);
    try {
      await onDismiss(item);
    } finally {
      setIsDismissing(false);
    }
  };

  return (
    <article
      data-testid={`discover-card-${item.steamAppId}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E2ECF7] bg-white shadow-[0_6px_20px_-6px_rgba(120,165,215,0.16)] transition-all duration-200 hover:border-[#C5DDF7] hover:shadow-[0_12px_28px_-6px_rgba(105,160,220,0.24)] sm:rounded-3xl"
    >
      {/* 上部: サムネイル (クリックで詳細モーダル) */}
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-label={`${item.title} の詳細を見る`}
        className="relative block aspect-video w-full overflow-hidden bg-[#EAF1FA] text-left"
      >
        <img
          src={item.headerImage}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E3550]/30 via-transparent to-[#1E3550]/20 opacity-75 transition-opacity group-hover:opacity-90" />

        {/* 左上: おすすめ度バッジ */}
        <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#5B9FEF] to-[#4A89DC] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
          <Sparkles className="h-3 w-3" />
          おすすめ {item.matchScore}%
        </span>

        {/* 右上: 割引バッジ */}
        {hasDiscount && (
          <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs sm:right-2.5 sm:top-2.5 sm:text-xs">
            {item.discountPercent}% OFF
          </span>
        )}

        {/* 右下: Steam好評率 */}
        {item.reviewScorePercent !== null && (
          <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#1E3550]/70 px-2 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-xs">
            <ThumbsUp className="h-2.5 w-2.5 text-sky-300" />
            好評 {item.reviewScorePercent}%
          </span>
        )}
      </button>

      {/* 本文 */}
      <div className="flex flex-1 flex-col gap-2 px-3 pb-3 pt-2.5 sm:px-3.5 sm:pb-3.5">
        {/* タイトル ＋ 日本円価格 (クリックで詳細モーダル) */}
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="space-y-1 text-left"
        >
          <h2 className="line-clamp-2 text-sm font-bold leading-snug text-[#2B4865] transition-colors group-hover:text-[#4A89DC] sm:text-[15px]">
            {item.title}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {item.isFree ? (
              <span className="text-xs font-bold text-emerald-600 sm:text-sm">
                無料
              </span>
            ) : hasDiscount ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-[#90A6BF] line-through sm:text-xs">
                  {formatJpy(item.priceInitial!)}
                </span>
                <span className="text-xs font-bold text-emerald-600 sm:text-sm">
                  {formatJpy(item.priceFinal!)}
                </span>
              </div>
            ) : item.priceFinal !== null ? (
              <span className="text-xs font-bold text-[#2B4865] sm:text-sm">
                {formatJpy(item.priceFinal)}
              </span>
            ) : (
              <span className="text-xs font-medium text-[#8BA4BF]">
                価格情報なし
              </span>
            )}
          </div>
        </button>

        {/* 短いおすすめ理由 (最大2行) */}
        <div className="rounded-xl bg-[#EFF5FE] px-2.5 py-1.5 text-[11px] leading-relaxed text-[#355A82] sm:text-xs">
          <p className="line-clamp-2">{item.reason}</p>
        </div>

        {/* タグ 2〜3個 */}
        {displayTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {displayTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-[#E2ECF7] bg-[#FAFDFE] px-2 py-0.5 text-[10px] font-medium text-[#5B7896]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* 下部ミニボタン: ＋やりたい / 興味なし */}
        <div className="mt-auto flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={handleAdd}
            disabled={isAdding || isDismissing}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
          >
            {isAdding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>やりたい</span>
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            disabled={isAdding || isDismissing}
            aria-label={`${item.title} を興味なしにする`}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE8F6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#65809C] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-[0.98] disabled:opacity-60"
          >
            {isDismissing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            <span>興味なし</span>
          </button>
        </div>
      </div>
    </article>
  );
}
