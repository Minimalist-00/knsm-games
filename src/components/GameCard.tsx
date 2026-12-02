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
  MessageSquareText,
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
      className="group flex flex-col overflow-hidden rounded-3xl border border-[#E2ECF7] bg-white shadow-[0_6px_24px_-6px_rgba(120,165,215,0.16)] transition-all duration-200 hover:border-[#C5DDF7] hover:shadow-[0_12px_28px_-6px_rgba(105,160,220,0.24)]"
    >
      {/* 上部: サムネイル (クリックでSteamストアを新規タブで開く) */}
      <div className="relative aspect-[460/215] w-full overflow-hidden bg-[#EAF1FA]">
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
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E3550]/25 via-transparent to-[#1E3550]/15 opacity-70 transition-opacity group-hover:opacity-90" />
          <span className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-[#1E3550]/65 px-2.5 py-0.5 text-[11px] font-medium text-white/95 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
            Steam
            <ExternalLink className="h-3 w-3" />
          </span>
        </a>

        {/* 左上バッジ: 割引中 / 発売前 */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {game.comingSoon && (
            <span className="rounded-full bg-amber-500/95 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs backdrop-blur-xs">
              発売前
            </span>
          )}
          {hasDiscount && (
            <span className="rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs backdrop-blur-xs">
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
              ? "bg-white/95 text-amber-400 shadow-xs"
              : "bg-[#1E3550]/45 text-white/90 hover:bg-[#1E3550]/65"
          }`}
        >
          <Star
            className={`h-4 w-4 ${game.isFavorite ? "fill-amber-400" : ""}`}
          />
        </button>
      </div>

      {/* 中段 & 下段 */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* タイトル & 価格/発売日 */}
        <div className="space-y-1">
          <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-[#2B4865]">
            {game.title}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {game.comingSoon ? (
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>発売日: {game.releaseDateText || "None"}</span>
              </div>
            ) : game.isFree ? (
              <span className="text-sm font-bold text-emerald-600">無料</span>
            ) : hasDiscount ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-[#90A6BF] line-through">
                  {formatJpy(game.priceInitial!)}
                </span>
                <span className="text-sm font-bold text-emerald-600">
                  {formatJpy(game.priceFinal!)}
                </span>
              </div>
            ) : game.priceFinal !== null ? (
              <span className="text-sm font-bold text-[#2B4865]">
                {formatJpy(game.priceFinal)}
              </span>
            ) : (
              <span className="text-xs font-medium text-[#8BA4BF]">
                価格未定
              </span>
            )}

            {game.playerCount && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF5FC] px-2.5 py-0.5 text-[11px] font-medium text-[#46678A]">
                <Users className="h-3 w-3 text-[#6B9AD0]" />
                {game.playerCount}
              </span>
            )}
          </div>
        </div>

        {/* 一言メモ: 左アクセントライン＋アイコン＋淡いアイスブルー背景でタグと明確に区別 */}
        <button
          type="button"
          onClick={() => onEdit(game)}
          className={`group/memo flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-xs leading-relaxed transition ${
            game.memo
              ? "border-l-[3px] border-l-[#7CB9F7] bg-[#F3F8FE] text-[#2B4865] hover:bg-[#EAF3FE]"
              : "border border-dashed border-[#D3E2F4] bg-[#FAFDFE] text-[#8BA4BF] hover:border-[#8EC5FC] hover:bg-[#F3F8FE] hover:text-[#46678A]"
          }`}
        >
          <MessageSquareText
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
              game.memo
                ? "text-[#6EAFF6]"
                : "text-[#A7BCD4] group-hover/memo:text-[#6EAFF6]"
            }`}
          />
          {game.memo ? (
            <p className="line-clamp-2 flex-1">{game.memo}</p>
          ) : (
            <span className="flex-1">メモ・人数を追加...</span>
          )}
        </button>

        {/* タグチップ: 白背景＋繊細なペールブルー枠線＋#記号（参考画像テイスト） */}
        {displayTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {displayTags.map((tag) => {
              const isSelected = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick(tag)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    isSelected
                      ? "border-[#7CB9F7] bg-[#7CB9F7] text-white shadow-2xs"
                      : "border-[#DCE8F6] bg-white text-[#567494] hover:border-[#8EC5FC] hover:bg-[#F4F9FF] hover:text-[#2B4865]"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}

        {/* 下部アクション */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#EDF3FA] pt-2.5">
          <button
            type="button"
            onClick={() => onToggleStatus(game)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
              game.status === "wishlist"
                ? "bg-[#EFF5FC] text-[#3B5B7C] hover:bg-[#DCEBFC] hover:text-[#21456B]"
                : "bg-[#EFF5FC] text-[#3B5B7C] hover:bg-[#DCEBFC]"
            }`}
          >
            {game.status === "wishlist" ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#5D9FE9]" />
                <span>プレイ済みに移動</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5 text-[#5D9FE9]" />
                <span>やりたいに戻す</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(game)}
              aria-label={`${game.title}を編集`}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#8BA4BF] transition hover:bg-[#EFF5FC] hover:text-[#2B4865] active:scale-95"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(game)}
              aria-label={`${game.title}を削除`}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#8BA4BF] transition hover:bg-rose-50 hover:text-rose-500 active:scale-95"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
