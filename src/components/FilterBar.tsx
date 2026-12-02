"use client";

import { useState } from "react";
import {
  Star,
  Percent,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
  Bookmark,
  Users,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import type {
  GameStatus,
  MemberProfile,
  OsFilterOption,
  SortOption,
} from "@/types/game";
import { MemberAvatar } from "./MemberAvatar";
import { AppleLogoIcon, WindowsLogoIcon } from "./PlatformIcons";

export type PlayerCountFilterOption = null | 2 | 3 | 4;

const PLAYER_FILTER_CHOICES: Array<{ value: 2 | 3 | 4; label: string }> = [
  { value: 2, label: "2人〜4人" },
  { value: 3, label: "3人〜4人" },
  { value: 4, label: "4人" },
];

const ALL_MEMBER_IDS = ["member_1", "member_2", "member_3", "member_4"];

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
  members: MemberProfile[];
  activeFilterMemberIds: string[];
  onToggleMemberFilter: (memberId: string) => void;
  onResetMemberFilter: () => void;
  minPlayersFilter: PlayerCountFilterOption;
  onChangeMinPlayers: (value: PlayerCountFilterOption) => void;
  osFilter: OsFilterOption;
  onChangeOsFilter: (value: OsFilterOption) => void;
  showComingSoon: boolean;
  onToggleComingSoon: () => void;
  comingSoonCount: number;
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
  members,
  activeFilterMemberIds,
  onToggleMemberFilter,
  onResetMemberFilter,
  minPlayersFilter,
  onChangeMinPlayers,
  osFilter,
  onChangeOsFilter,
  showComingSoon,
  onToggleComingSoon,
  comingSoonCount,
}: FilterBarProps) {
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  const isMemberFiltering =
    activeFilterMemberIds.length > 0 &&
    activeFilterMemberIds.length < ALL_MEMBER_IDS.length;

  const activeAdvancedFilterCount =
    (isMemberFiltering ? 1 : 0) +
    (minPlayersFilter !== null ? 1 : 0) +
    (osFilter !== "all" ? 1 : 0) +
    (activeTab === "wishlist" && showComingSoon ? 1 : 0);

  return (
    <div className="space-y-2.5">
      {/* 上段: タブ切替 + 1行フィルター & ソート */}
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

        {/* フィルター & ソートコントロール（常に1行） */}
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
          {/* お気に入りトグル */}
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

          {/* 割引中のみトグル */}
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

          {/* 絞り込みパネル開閉ボタン（メンバー・人数・OS・発売前を格納） */}
          <button
            type="button"
            onClick={() => setIsFilterPanelOpen((prev) => !prev)}
            aria-expanded={isFilterPanelOpen}
            className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] sm:gap-1.5 sm:px-3.5 ${
              isFilterPanelOpen || activeAdvancedFilterCount > 0
                ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              絞り込み
              {activeAdvancedFilterCount > 0
                ? ` (${activeAdvancedFilterCount})`
                : ""}
            </span>
            {isFilterPanelOpen ? (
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

      {/* 開閉式 絞り込みパネル（メンバー・人数3択・OS・発売前） */}
      {isFilterPanelOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2ECF7] bg-white px-3.5 py-2.5 shadow-[0_6px_20px_-6px_rgba(120,165,215,0.16)]">
          {/* メンバーアバター絞り込み（初期全員ON・クリックでOFF） */}
          <div
            data-testid="filter-members"
            className="flex items-center gap-2"
            aria-label="参加メンバーで絞り込み"
          >
            <span className="text-[11px] font-semibold text-[#6B84A0]">
              メンバー
            </span>
            <div className="flex items-center gap-1.5">
              {members.map((member) => {
                const isOn = activeFilterMemberIds.includes(member.id);
                return (
                  <MemberAvatar
                    key={member.id}
                    member={member}
                    size="md"
                    active={isOn}
                    onClick={() => onToggleMemberFilter(member.id)}
                    title={`${member.name}: ${isOn ? "ON（クリックで除外）" : "OFF（除外中）"}`}
                  />
                );
              })}
            </div>
            {isMemberFiltering && (
              <button
                type="button"
                onClick={onResetMemberFilter}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#EFF5FC] px-2 py-0.5 text-[11px] font-medium text-[#4A77A8] hover:bg-[#DCEBFC]"
                aria-label="メンバーを全員ONに戻す"
              >
                <X className="h-3 w-3" />
                <span>全員ON</span>
              </button>
            )}
          </div>

          {/* プレイ人数3択 + OS絞り込み + 発売前トグル */}
          <div className="flex flex-wrap items-center gap-2">
            {/* プレイ人数 3択チップ（再クリックで解除） */}
            <div
              className="inline-flex h-8 items-center gap-0.5 rounded-full border border-[#DCE8F6] bg-[#FAFDFE] p-0.5"
              role="group"
              aria-label="プレイ人数で絞り込み"
            >
              <Users className="ml-2 mr-1 h-3.5 w-3.5 text-[#6B9AD0]" />
              {PLAYER_FILTER_CHOICES.map((choice) => {
                const active = minPlayersFilter === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() =>
                      onChangeMinPlayers(active ? null : choice.value)
                    }
                    aria-pressed={active}
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? "bg-[#7CB9F7] text-white shadow-2xs"
                        : "text-[#5B7896] hover:text-[#2B4865]"
                    }`}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>

            {/* OS 絞り込み（全OS / Mac対応 / Winのみ） */}
            <div
              className="inline-flex h-8 items-center rounded-full border border-[#DCE8F6] bg-[#FAFDFE] p-0.5"
              role="group"
              aria-label="対応OSで絞り込み"
            >
              <button
                type="button"
                onClick={() => onChangeOsFilter("all")}
                aria-pressed={osFilter === "all"}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  osFilter === "all"
                    ? "bg-[#7CB9F7] text-white shadow-2xs"
                    : "text-[#5B7896] hover:text-[#2B4865]"
                }`}
              >
                全OS
              </button>
              <button
                type="button"
                onClick={() => onChangeOsFilter("mac")}
                aria-pressed={osFilter === "mac"}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  osFilter === "mac"
                    ? "bg-[#7CB9F7] text-white shadow-2xs"
                    : "text-[#5B7896] hover:text-[#2B4865]"
                }`}
              >
                <AppleLogoIcon className="h-3 w-3" />
                <span>Mac対応</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeOsFilter("windows_only")}
                aria-pressed={osFilter === "windows_only"}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  osFilter === "windows_only"
                    ? "bg-[#7CB9F7] text-white shadow-2xs"
                    : "text-[#5B7896] hover:text-[#2B4865]"
                }`}
              >
                <WindowsLogoIcon className="h-3 w-3" />
                <span>Winのみ</span>
              </button>
            </div>

            {activeTab === "wishlist" && (
              <button
                type="button"
                onClick={onToggleComingSoon}
                aria-pressed={showComingSoon}
                className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] ${
                  showComingSoon
                    ? "border-amber-300 bg-amber-50 text-amber-700 shadow-2xs"
                    : "border-[#DCE8F6] bg-[#FAFDFE] text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>発売前</span>
                {comingSoonCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                      showComingSoon
                        ? "bg-amber-200/70 text-amber-800"
                        : "bg-[#EFF5FC] text-[#5B7896]"
                    }`}
                  >
                    {comingSoonCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
