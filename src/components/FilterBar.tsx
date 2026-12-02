"use client";

import { useState } from "react";
import {
  Star,
  Tag,
  Percent,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
  Bookmark,
} from "lucide-react";
import type { GameStatus, SortOption } from "@/types/game";

export interface TagCount {
  label: string;
  count: number;
  kind: "genre" | "category";
}

interface FilterBarProps {
  activeTab: GameStatus;
  onTabChange: (tab: GameStatus) => void;
  wishlistCount: number;
  playedCount: number;
  onlyFavorite: boolean;
  onToggleFavorite: () => void;
  onlyDiscount: boolean;
  onToggleDiscount: () => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  availableTags: TagCount[];
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
}

export function FilterBar({
  activeTab,
  onTabChange,
  wishlistCount,
  playedCount,
  onlyFavorite,
  onToggleFavorite,
  onlyDiscount,
  onToggleDiscount,
  sortBy,
  onSortChange,
  availableTags,
  selectedTags,
  onToggleTag,
  onClearTags,
}: FilterBarProps) {
  const [isTagPanelOpen, setIsTagPanelOpen] = useState(false);

  const genreTags = availableTags.filter((t) => t.kind === "genre");
  const categoryTags = availableTags.filter((t) => t.kind === "category");

  return (
    <div className="space-y-3">
      {/* 上段: タブ切替 + フィルター & ソート */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {/* リストタブ */}
        <div
          className="inline-flex w-full shrink-0 rounded-full border border-[#E2ECF7] bg-white p-1 shadow-[0_4px_16px_-4px_rgba(120,165,215,0.14)] sm:w-auto"
          role="tablist"
          aria-label="ゲームリスト切替"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "wishlist"}
            onClick={() => onTabChange("wishlist")}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-all sm:flex-none ${
              activeTab === "wishlist"
                ? "bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] text-white shadow-[0_4px_12px_-3px_rgba(111,174,246,0.55)]"
                : "text-[#65809C] hover:bg-[#F3F8FE] hover:text-[#2B4865]"
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span>やりたい</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs ${
                activeTab === "wishlist"
                  ? "bg-white/25 text-white"
                  : "bg-[#EFF5FC] text-[#5B7896]"
              }`}
            >
              {wishlistCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "played"}
            onClick={() => onTabChange("played")}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-all sm:flex-none ${
              activeTab === "played"
                ? "bg-[#3A5A7C] text-white shadow-xs"
                : "text-[#65809C] hover:bg-[#F3F8FE] hover:text-[#2B4865]"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>プレイ済み</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs ${
                activeTab === "played"
                  ? "bg-white/20 text-white"
                  : "bg-[#EFF5FC] text-[#5B7896]"
              }`}
            >
              {playedCount}
            </span>
          </button>
        </div>

        {/* フィルター & ソートコントロール（常に1行に収める） */}
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
          {/* お気に入りトグル（スマホは星アイコンのみ / iPad・PCは文字付き） */}
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={onlyFavorite}
            aria-label="お気に入りで絞り込み"
            title="お気に入り"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border text-xs font-medium transition active:scale-[0.98] sm:w-auto sm:px-3.5 ${
              onlyFavorite
                ? "border-[#F4C46D] bg-[#FFF9EC] text-[#9A6712] shadow-2xs"
                : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
            }`}
          >
            <Star
              className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${
                onlyFavorite ? "fill-amber-400 text-amber-400" : ""
              }`}
            />
            <span className="hidden sm:inline">お気に入り</span>
          </button>

          {/* 割引中のみトグル（スマホは%アイコンのみ / iPad・PCは文字付き） */}
          <button
            type="button"
            onClick={onToggleDiscount}
            aria-pressed={onlyDiscount}
            aria-label="割引中で絞り込み"
            title="割引中"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border text-xs font-medium transition active:scale-[0.98] sm:w-auto sm:px-3.5 ${
              onlyDiscount
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 shadow-2xs"
                : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
            }`}
          >
            <Percent className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">割引中</span>
          </button>

          {/* タグパネル開閉ボタン */}
          <button
            type="button"
            onClick={() => setIsTagPanelOpen((prev) => !prev)}
            aria-expanded={isTagPanelOpen}
            className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] sm:gap-1.5 sm:px-3.5 ${
              isTagPanelOpen || selectedTags.length > 0
                ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>
              タグ
              {selectedTags.length > 0 ? ` (${selectedTags.length})` : ""}
            </span>
            {isTagPanelOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {/* ソート */}
          <div className="relative ml-auto flex min-w-0 shrink items-center lg:ml-0">
            <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8BA4BF] sm:left-3" />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="並び替え"
              className="h-9 max-w-full rounded-full border border-[#DCE8F6] bg-white pl-7 pr-2.5 text-xs font-medium text-[#2B4865] transition hover:border-[#A8CCF5] focus:border-[#7CB9F7] focus:outline-none focus:ring-2 focus:ring-[#7CB9F7]/25 sm:pl-8 sm:pr-3.5"
            >
              <option value="newest">追加日新しい順</option>
              <option value="price_asc">価格が安い順</option>
              <option value="price_desc">価格が高い順</option>
              <option value="discount_desc">割引率が高い順</option>
            </select>
          </div>
        </div>
      </div>

      {/* 選択中タグのクイック表示 */}
      {selectedTags.length > 0 && !isTagPanelOpen && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[#6B84A0]">絞り込み中:</span>
          {selectedTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onToggleTag(tag)}
              className="inline-flex items-center gap-1 rounded-full bg-[#7CB9F7] px-3 py-1 text-xs font-medium text-white shadow-2xs transition hover:bg-[#66AAF4]"
            >
              <span>#{tag}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearTags}
            className="ml-1 text-xs font-medium text-[#6B84A0] underline underline-offset-2 hover:text-[#2B4865]"
          >
            すべて解除
          </button>
        </div>
      )}

      {/* 開閉式タグ一覧パネル */}
      {isTagPanelOpen && (
        <div className="rounded-3xl border border-[#E2ECF7] bg-white p-4 shadow-[0_6px_24px_-6px_rgba(120,165,215,0.16)]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[#2B4865]">
              ジャンル・カテゴリで絞り込み
            </span>
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={onClearTags}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4A89D1] hover:text-[#2B5D95]"
              >
                <X className="h-3 w-3" />
                選択を解除
              </button>
            )}
          </div>

          {availableTags.length === 0 ? (
            <p className="text-xs text-[#8BA4BF]">
              表示できるタグがまだありません
            </p>
          ) : (
            <div className="space-y-3">
              {genreTags.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#7A92AD]">
                    ジャンル
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {genreTags.map((tag) => {
                      const active = selectedTags.includes(tag.label);
                      return (
                        <button
                          key={`genre-${tag.label}`}
                          type="button"
                          onClick={() => onToggleTag(tag.label)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-[#7CB9F7] bg-[#7CB9F7] text-white shadow-2xs"
                              : "border-[#DCE8F6] bg-white text-[#3B5B7C] hover:border-[#8EC5FC] hover:bg-[#F4F9FF]"
                          }`}
                        >
                          <span>#{tag.label}</span>
                          <span
                            className={`text-[10px] ${
                              active ? "text-white/85" : "text-[#8BA4BF]"
                            }`}
                          >
                            {tag.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {categoryTags.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#7A92AD]">
                    カテゴリ
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {categoryTags.map((tag) => {
                      const active = selectedTags.includes(tag.label);
                      return (
                        <button
                          key={`cat-${tag.label}`}
                          type="button"
                          onClick={() => onToggleTag(tag.label)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-[#7CB9F7] bg-[#7CB9F7] text-white shadow-2xs"
                              : "border-[#DCE8F6] bg-white text-[#3B5B7C] hover:border-[#8EC5FC] hover:bg-[#F4F9FF]"
                          }`}
                        >
                          <span>#{tag.label}</span>
                          <span
                            className={`text-[10px] ${
                              active ? "text-white/85" : "text-[#8BA4BF]"
                            }`}
                          >
                            {tag.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
