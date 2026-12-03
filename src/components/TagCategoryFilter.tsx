"use client";

import { useMemo } from "react";
import { Tag, X } from "lucide-react";
import {
  TAG_CATEGORIES,
  countGamesByTagCategory,
  type TagCategoryId,
  type TaggableGame,
} from "@/lib/tag-categories";

export interface TagCategoryFilterProps {
  games?: TaggableGame[];
  counts?: Partial<Record<TagCategoryId, number>> | null;
  selectedCategories: TagCategoryId[];
  onToggleCategory: (id: TagCategoryId) => void;
  onClearCategories: () => void;
  title?: string;
}

export function TagCategoryFilter({
  games,
  counts,
  selectedCategories,
  onToggleCategory,
  onClearCategories,
  title = "タグで絞り込み",
}: TagCategoryFilterProps) {
  const categoryCounts = useMemo(() => {
    if (counts) return counts;
    return countGamesByTagCategory(games ?? []);
  }, [counts, games]);
  const hasSelection = selectedCategories.length > 0;

  return (
    <section
      data-testid="tag-category-filter"
      aria-label="タグカテゴリで絞り込み"
      className="rounded-2xl border border-[#E2ECF7] bg-[#F3F7FD]/70 px-3 py-2.5 sm:px-3.5"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B7896]">
          <Tag className="h-3.5 w-3.5 text-[#7CB9F7]" aria-hidden="true" />
          <span>{title}</span>
        </div>

        {hasSelection && (
          <button
            type="button"
            onClick={onClearCategories}
            className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5B7896] transition hover:border-[#A8CCF5] hover:bg-[#EAF3FE] hover:text-[#2B4865]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span>クリア</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {TAG_CATEGORIES.map((category) => {
          const isSelected = selectedCategories.includes(category.id);
          const count = categoryCounts[category.id] ?? 0;
          const isZero = count === 0;

          return (
            <button
              key={category.id}
              type="button"
              data-testid={`tag-category-${category.id}`}
              aria-pressed={isSelected}
              onClick={() => onToggleCategory(category.id)}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-[0.98] sm:text-xs ${
                isSelected
                  ? "border-[#7CB9F7] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs ring-1 ring-[#7CB9F7]/30"
                  : isZero
                    ? "border-[#E2ECF7] bg-white/80 text-[#5B7896] opacity-45 hover:border-[#A8CCF5] hover:opacity-75"
                    : "border-[#DCE8F6] bg-white text-[#2B4865] hover:border-[#A8CCF5] hover:bg-[#F3F7FD]"
              }`}
            >
              <span>{category.label}</span>
              <span
                className={`tabular-nums text-[10px] sm:text-[11px] ${
                  isSelected ? "text-[#2B5D95]/80" : "text-[#5B7896]"
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
