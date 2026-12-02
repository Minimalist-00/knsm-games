"use client";

import {
  Star,
  ExternalLink,
  Users,
  Calendar,
  Pencil,
  Trash2,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { formatJpy, type GameItem } from "@/types/game";

interface GameCardProps {
  game: GameItem;
  selectedTags: string[];
  onToggleFavorite: (game: GameItem) => void;
  onToggleStatus: (game: GameItem) => void;
  onEdit: (game: GameItem) => void;
  onDelete: (game: GameItem) => void;
  onTagClick: (tag: string) => void;
}

export function GameCard({
  game,
  selectedTags,
  onToggleFavorite,
  onToggleStatus,
  onEdit,
  onDelete,
  onTagClick,
}: GameCardProps) {
  // ジャンルを優先し、カテゴリと合わせて最大4チップ表示
  const displayTags = Array.from(
    new Set([...(game.genres ?? []), ...(game.categories ?? [])])
  ).slice(0, 4);

  const hasDiscount =
    !game.comingSoon &&
    !game.isFree &&
    game.discountPercent > 0 &&
    game.priceInitial !== null &&
    game.priceFinal !== null;

  return (
    <article
      data-testid={`game-card-${game.steamAppId}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs transition-all duration-200 hover:border-stone-300 hover:shadow-md hover:shadow-stone-900/5"
    >
      {/* 上部: サムネイル (クリックでSteamストアを新規タブで開く) */}
      <div className="relative aspect-[460/215] w-full overflow-hidden bg-stone-100">
        <a
          href={game.storeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${game.title} のSteamストアページを開く`}
          className="block h-full w-full"
        >
          <img
            src={game.headerImage}
            alt={game.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/15 opacity-70 transition-opacity group-hover:opacity-90" />
          <span className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white/95 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
            Steam
            <ExternalLink className="h-3 w-3" />
          </span>
        </a>

        {/* 左上バッジ: 割引中 / 発売前 */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {game.comingSoon && (
            <span className="rounded-lg bg-amber-600/95 px-2 py-0.5 text-xs font-bold text-white shadow-xs backdrop-blur-xs">
              発売前
            </span>
          )}
          {hasDiscount && (
            <span className="rounded-lg bg-emerald-600/95 px-2 py-0.5 text-xs font-bold text-white shadow-xs backdrop-blur-xs">
              {game.discountPercent}% OFF
            </span>
          )}
        </div>

        {/* 右上: お気に入りトグル */}
        <button
          type="button"
          onClick={() => onToggleFavorite(game)}
          aria-label={
            game.isFavorite
              ? `${game.title}のお気に入りを解除`
              : `${game.title}をお気に入りに追加`
          }
          aria-pressed={game.isFavorite}
          className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-xs transition active:scale-90 ${
            game.isFavorite
              ? "bg-white/95 text-amber-500 shadow-xs"
              : "bg-black/40 text-white/90 hover:bg-black/60"
          }`}
        >
          <Star
            className={`h-4 w-4 ${game.isFavorite ? "fill-amber-500" : ""}`}
          />
        </button>
      </div>

      {/* 中段 & 下段 */}
      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        {/* タイトル & 価格/発売日 */}
        <div className="space-y-1">
          <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-stone-800">
            {game.title}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {game.comingSoon ? (
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>発売日: {game.releaseDateText || "None"}</span>
              </div>
            ) : game.isFree ? (
              <span className="text-sm font-bold text-emerald-700">無料</span>
            ) : hasDiscount ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-stone-400 line-through">
                  {formatJpy(game.priceInitial!)}
                </span>
                <span className="text-sm font-bold text-emerald-700">
                  {formatJpy(game.priceFinal!)}
                </span>
              </div>
            ) : game.priceFinal !== null ? (
              <span className="text-sm font-bold text-stone-800">
                {formatJpy(game.priceFinal)}
              </span>
            ) : (
              <span className="text-xs font-medium text-stone-400">
                価格未定
              </span>
            )}

            {game.playerCount && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                <Users className="h-3 w-3 text-stone-500" />
                {game.playerCount}
              </span>
            )}
          </div>
        </div>

        {/* 一言メモ (クリックで即編集) */}
        <button
          type="button"
          onClick={() => onEdit(game)}
          className={`w-full rounded-xl px-2.5 py-2 text-left text-xs leading-relaxed transition ${
            game.memo
              ? "bg-stone-50 text-stone-700 hover:bg-amber-50/70"
              : "border border-dashed border-stone-200 text-stone-400 hover:border-amber-300 hover:bg-amber-50/40 hover:text-stone-600"
          }`}
        >
          {game.memo ? (
            <p className="line-clamp-2">{game.memo}</p>
          ) : (
            <span>メモ・人数を追加...</span>
          )}
        </button>

        {/* タグチップ */}
        {displayTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {displayTags.map((tag) => {
              const isSelected = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick(tag)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                    isSelected
                      ? "bg-amber-600 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200/80"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {/* 下部アクション */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
          <button
            type="button"
            onClick={() => onToggleStatus(game)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
              game.status === "wishlist"
                ? "bg-stone-100 text-stone-700 hover:bg-amber-100 hover:text-amber-800"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
            }`}
          >
            {game.status === "wishlist" ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>プレイ済みに移動</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>やりたいに戻す</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(game)}
              aria-label={`${game.title}を編集`}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 active:scale-95"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(game)}
              aria-label={`${game.title}を削除`}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
