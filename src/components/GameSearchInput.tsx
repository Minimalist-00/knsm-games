"use client";

import { Search, X } from "lucide-react";

interface GameSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function GameSearchInput({
  value,
  onChange,
  placeholder = "タイトル・メモ・タグで検索...",
  className = "",
}: GameSearchInputProps) {
  return (
    <div
      className={`relative flex h-9 w-full min-w-0 items-center rounded-full border border-[#DCE8F6] bg-white px-3 text-xs text-[#2B4865] transition hover:border-[#A8CCF5] focus-within:border-[#7CB9F7] focus-within:ring-2 focus-within:ring-[#7CB9F7]/25 ${className}`}
    >
      <Search
        className="mr-2 h-3.5 w-3.5 shrink-0 text-[#8BA4BF]"
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        data-testid="game-search-input"
        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#2B4865] placeholder:font-normal placeholder:text-[#8BA4BF] focus:outline-none"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="検索をクリア"
          data-testid="game-search-clear"
          className="ml-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8BA4BF] transition hover:bg-[#EFF5FC] hover:text-[#2B4865] active:scale-90"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
