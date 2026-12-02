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
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* リストタブ */}
        <div
          className="inline-flex w-full rounded-2xl border border-stone-200 bg-white p-1 shadow-2xs sm:w-auto"
          role="tablist"
          aria-label="ゲームリスト切替"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "wishlist"}
            onClick={() => onTabChange("wishlist")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-all sm:flex-none ${
              activeTab === "wishlist"
                ? "bg-amber-600 text-white shadow-xs"
                : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-800"
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span>やりたい</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs ${
                activeTab === "wishlist"
                  ? "bg-white/20 text-white"
                  : "bg-stone-100 text-stone-600"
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
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-all sm:flex-none ${
              activeTab === "played"
                ? "bg-stone-800 text-white shadow-xs"
                : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-800"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>プレイ済み</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs ${
                activeTab === "played"
                  ? "bg-white/20 text-white"
                  : "bg-stone-100 text-stone-600"
              }`}
            >
              {playedCount}
            </span>
          </button>
        </div>

        {/* フィルター & ソートコントロール */}
        <div className="flex flex-wrap items-center gap-2">
          {/* お気に入りトグル */}
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={onlyFavorite}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
              onlyFavorite
                ? "border-amber-300 bg-amber-50 text-amber-800 shadow-2xs"
                : "border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-800"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                onlyFavorite ? "fill-amber-500 text-amber-500" : ""
              }`}
            />
            <span>お気に入り</span>
          </button>

          {/* 割引中のみトグル */}
          <button
            type="button"
            onClick={onToggleDiscount}
            aria-pressed={onlyDiscount}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
              onlyDiscount
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 shadow-2xs"
                : "border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-800"
            }`}
          >
            <Percent className="h-3.5 w-3.5" />
            <span>割引中</span>
          </button>

          {/* タグパネル開閉ボタン */}
          <button
            type="button"
            onClick={() => setIsTagPanelOpen((prev) => !prev)}
            aria-expanded={isTagPanelOpen}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
              isTagPanelOpen || selectedTags.length > 0
                ? "border-amber-300 bg-amber-50 text-amber-800 shadow-2xs"
                : "border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-800"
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
          <div className="relative ml-auto flex items-center sm:ml-0">
            <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-stone-400" />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="並び替え"
              className="h-9 appearance-none [-webkit-appearance:none] [-moz-appearance:none] rounded-xl border border-stone-200 bg-white pl-8 pr-8 text-xs font-medium leading-9 text-stone-700 transition hover:border-stone-300 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="newest">追加日新しい順</option>
              <option value="price_asc">価格が安い順</option>
              <option value="price_desc">価格が高い順</option>
              <option value="discount_desc">割引率が高い順</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-stone-400" />
          </div>
        </div>
      </div>

      {/* 選択中タグのクイック表示（パネルが閉じている時でも確認・解除可能） */}
      {selectedTags.length > 0 && !isTagPanelOpen && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-500">絞り込み中:</span>
          {selectedTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onToggleTag(tag)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-amber-700"
            >
              <span>{tag}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearTags}
            className="ml-1 text-xs font-medium text-stone-500 underline underline-offset-2 hover:text-stone-800"
          >
            すべて解除
          </button>
        </div>
      )}

      {/* 開閉式タグ一覧パネル */}
      {isTagPanelOpen && (
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">
              ジャンル・カテゴリで絞り込み
            </span>
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={onClearTags}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800"
              >
                <X className="h-3 w-3" />
                選択を解除
              </button>
            )}
          </div>

          {availableTags.length === 0 ? (
            <p className="text-xs text-stone-400">
              表示できるタグがまだありません
            </p>
          ) : (
            <div className="space-y-3">
              {genreTags.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-stone-400">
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
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "bg-amber-600 text-white shadow-2xs"
                              : "bg-stone-100 text-stone-700 hover:bg-stone-200/80"
                          }`}
                        >
                          <span>{tag.label}</span>
                          <span
                            className={`text-[10px] ${
                              active ? "text-amber-100" : "text-stone-400"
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
                  <p className="mb-1.5 text-[11px] font-medium text-stone-400">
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
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "bg-amber-600 text-white shadow-2xs"
                              : "bg-stone-100 text-stone-700 hover:bg-stone-200/80"
                          }`}
                        >
                          <span>{tag.label}</span>
                          <span
                            className={`text-[10px] ${
                              active ? "text-amber-100" : "text-stone-400"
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
