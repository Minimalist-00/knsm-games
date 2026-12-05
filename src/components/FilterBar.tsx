"use client";

import { useState } from "react";
import {
  Heart,
  Percent,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Bookmark,
  Users,
  Clock,
  SlidersHorizontal,
  Sparkles,
  RefreshCw,
  EyeOff,
  LayoutGrid,
  Trophy,
} from "lucide-react";
import type {
  ActiveTab,
  GameItem,
  MemberProfile,
  SortOption,
  VoteFilterOption,
} from "@/types/game";
import type { TagCategoryId } from "@/lib/tag-categories";
import { MemberAvatar } from "./MemberAvatar";
import { AppleLogoIcon } from "./PlatformIcons";
import { TagCategoryFilter } from "./TagCategoryFilter";
import { GameSearchInput } from "./GameSearchInput";

export type PlayerCountFilterOption = null | 2 | 3 | 4;
export type DiscoverFilterOption = "all" | "recent" | "discount";
export type PlayedViewMode = "list" | "tier";

const PLAYER_FILTER_CHOICES: Array<{ value: 2 | 3 | 4; label: string }> = [
  { value: 2, label: "2人" },
  { value: 3, label: "3人" },
  { value: 4, label: "4人" },
];

const VOTE_FILTER_CHOICES: Array<{ value: VoteFilterOption; label: string }> = [
  { value: "all", label: "すべて" },
  { value: "mine", label: "自分" },
  { value: "popular", label: "2人以上" },
];

interface FilterBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  wishlistCount: number;
  playedCount: number;
  voteFilter: VoteFilterOption;
  onChangeVoteFilter: (value: VoteFilterOption) => void;
  onlyDiscount: boolean;
  onToggleDiscount: () => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  members: MemberProfile[];
  activeFilterMemberIds: string[];
  onToggleMemberFilter: (memberId: string) => void;
  minPlayersFilter: PlayerCountFilterOption;
  onChangeMinPlayers: (value: PlayerCountFilterOption) => void;
  onlyMac: boolean;
  onToggleOnlyMac: () => void;
  showComingSoon: boolean;
  onToggleComingSoon: () => void;
  comingSoonCount: number;
  // やりたい限定 タグカテゴリ絞り込み
  wishlistGames: GameItem[];
  selectedTagCategories: TagCategoryId[];
  onToggleTagCategory: (id: TagCategoryId) => void;
  onClearTagCategories: () => void;
  // プレイ済み限定 一覧 / Tier表 切替
  playedViewMode: PlayedViewMode;
  onChangePlayedViewMode: (mode: PlayedViewMode) => void;
  // キーワード検索（やりたい・プレイ済み一覧）
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  // Discover 用コントロール
  discoverFilter: DiscoverFilterOption;
  onChangeDiscoverFilter: (value: DiscoverFilterOption) => void;
  discoverTagCategories: TagCategoryId[];
  discoverCategoryCounts: Partial<Record<TagCategoryId, number>> | null;
  onToggleDiscoverTagCategory: (id: TagCategoryId) => void;
  onClearDiscoverTagCategories: () => void;
  onRefreshDiscover: () => void;
  isRefreshingDiscover: boolean;
  onOpenDismissedList: () => void;
  dismissedCount: number;
}

export function FilterBar({
  activeTab,
  onTabChange,
  wishlistCount,
  playedCount,
  voteFilter,
  onChangeVoteFilter,
  onlyDiscount,
  onToggleDiscount,
  sortBy,
  onSortChange,
  members,
  activeFilterMemberIds,
  onToggleMemberFilter,
  minPlayersFilter,
  onChangeMinPlayers,
  onlyMac,
  onToggleOnlyMac,
  showComingSoon,
  onToggleComingSoon,
  comingSoonCount,
  wishlistGames,
  selectedTagCategories,
  onToggleTagCategory,
  onClearTagCategories,
  playedViewMode,
  onChangePlayedViewMode,
  searchQuery = "",
  onSearchChange,
  discoverFilter,
  onChangeDiscoverFilter,
  discoverTagCategories,
  discoverCategoryCounts,
  onToggleDiscoverTagCategory,
  onClearDiscoverTagCategories,
  onRefreshDiscover,
  isRefreshingDiscover,
  onOpenDismissedList,
  dismissedCount,
}: FilterBarProps) {
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isDiscoverFilterPanelOpen, setIsDiscoverFilterPanelOpen] =
    useState(false);

  const handleCycleVoteFilter = () => {
    if (voteFilter === "all") {
      onChangeVoteFilter("mine");
    } else if (voteFilter === "mine") {
      onChangeVoteFilter("popular");
    } else {
      onChangeVoteFilter("all");
    }
  };

  const isMemberFiltering = activeFilterMemberIds.length > 0;

  const advancedFilterCount =
    (isMemberFiltering ? 1 : 0) +
    (minPlayersFilter !== null ? 1 : 0) +
    (onlyMac ? 1 : 0) +
    (activeTab === "wishlist" && showComingSoon ? 1 : 0) +
    (activeTab === "wishlist" ? selectedTagCategories.length : 0);

  const hasAdvancedFilter = advancedFilterCount > 0;
  const isPlayedTierMode = activeTab === "played" && playedViewMode === "tier";

  return (
    <div className="space-y-2.5">
      {/* 上段: タブ切替 + コントロール */}
      <div
        className={`flex flex-col gap-2.5 ${
          activeTab === "discover"
            ? "lg:flex-row lg:items-center lg:justify-between"
            : "xl:flex-row xl:items-center xl:justify-between"
        }`}
      >
        {/* 左側グループ: リストタブ + プレイ済み時のみ 一覧/Tier表 スイッチを固定位置に配置 */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-all sm:flex-none sm:px-4 sm:text-sm ${
                activeTab === "wishlist"
                  ? "bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] text-white shadow-[0_4px_12px_-3px_rgba(111,174,246,0.55)]"
                  : "text-[#65809C] hover:bg-[#F3F8FE] hover:text-[#2B4865]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>やりたい</span>
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] sm:text-xs ${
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
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-all sm:flex-none sm:px-4 sm:text-sm ${
                activeTab === "played"
                  ? "bg-[#3A5A7C] text-white shadow-xs"
                  : "text-[#65809C] hover:bg-[#F3F8FE] hover:text-[#2B4865]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>プレイ済み</span>
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] sm:text-xs ${
                  activeTab === "played"
                    ? "bg-white/20 text-white"
                    : "bg-[#EFF5FC] text-[#5B7896]"
                }`}
              >
                {playedCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "discover"}
              onClick={() => onTabChange("discover")}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-all sm:flex-none sm:px-4 sm:text-sm ${
                activeTab === "discover"
                  ? "bg-gradient-to-r from-[#5B9FEF] to-[#4A89DC] text-white shadow-[0_4px_12px_-3px_rgba(74,137,220,0.5)]"
                  : "text-[#65809C] hover:bg-[#F3F8FE] hover:text-[#2B4865]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>おすすめ</span>
            </button>
          </div>

          {/* プレイ済みタブ限定: 一覧 / Tier表 切り替えスイッチ（左側に固定配置） */}
          {activeTab === "played" && (
            <div
              className="inline-flex h-9 w-fit shrink-0 items-center gap-0.5 self-start rounded-full border border-[#DCE8F6] bg-white p-0.5 shadow-2xs sm:self-auto"
              role="group"
              aria-label="プレイ済み表示切り替え"
            >
              <button
                type="button"
                data-testid="played-view-list"
                onClick={() => onChangePlayedViewMode("list")}
                aria-pressed={playedViewMode === "list"}
                className={`inline-flex h-7.5 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition sm:px-3 ${
                  playedViewMode === "list"
                    ? "bg-[#3A5A7C] text-white shadow-2xs"
                    : "text-[#5B7896] hover:text-[#2B4865]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>一覧</span>
              </button>
              <button
                type="button"
                data-testid="played-view-tier"
                onClick={() => onChangePlayedViewMode("tier")}
                aria-pressed={playedViewMode === "tier"}
                className={`inline-flex h-7.5 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition sm:px-3 ${
                  playedViewMode === "tier"
                    ? "bg-[#3A5A7C] text-white shadow-2xs"
                    : "text-[#5B7896] hover:text-[#2B4865]"
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Tier表</span>
              </button>
            </div>
          )}
        </div>

        {/* 右側コントロール */}
        {activeTab === "discover" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-1 lg:justify-end">
            {/* 簡易フィルターチップ */}
            <div
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white p-1"
              role="group"
              aria-label="おすすめフィルター"
            >
              {(
                [
                  { id: "all", label: "すべて" },
                  { id: "recent", label: "最近の新作" },
                  { id: "discount", label: "割引中" },
                ] as const
              ).map((chip) => {
                const active = discoverFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => onChangeDiscoverFilter(chip.id)}
                    aria-pressed={active}
                    className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                        : "text-[#5B7896] hover:text-[#2B4865]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* 絞り込み & 再計算 & 非表示をリセット */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="discover-filter-toggle"
                onClick={() => setIsDiscoverFilterPanelOpen((prev) => !prev)}
                aria-expanded={isDiscoverFilterPanelOpen}
                className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition active:scale-[0.98] ${
                  isDiscoverFilterPanelOpen || discoverTagCategories.length > 0
                    ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                    : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>絞り込み</span>
                {discoverTagCategories.length > 0 && (
                  <span
                    data-testid="discover-filter-active-badge"
                    className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#4A89DC] px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {discoverTagCategories.length}
                  </span>
                )}
                {isDiscoverFilterPanelOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onRefreshDiscover}
                disabled={isRefreshingDiscover}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-3 text-xs font-medium text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#F3F8FE] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isRefreshingDiscover ? "animate-spin" : ""
                  }`}
                />
                <span>{isRefreshingDiscover ? "計算中..." : "再計算"}</span>
              </button>

              <button
                type="button"
                onClick={onOpenDismissedList}
                data-testid="open-dismissed-list-btn"
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border bg-white px-3 text-xs font-medium transition hover:border-[#8EC5FC] hover:bg-[#F3F8FE] hover:text-[#2B4865] ${
                  dismissedCount > 0
                    ? "border-[#DCE8F6] text-[#3B5B7C]"
                    : "border-[#E6EEF8] text-[#8BA4BF]"
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>非表示一覧</span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${
                    dismissedCount > 0
                      ? "bg-[#EFF5FC] text-[#3B5B7C]"
                      : "bg-[#F3F7FD] text-[#8BA4BF]"
                  }`}
                >
                  {dismissedCount}
                </span>
              </button>
            </div>
          </div>
        ) : !isPlayedTierMode ? (
          /* 既存 やりたい / プレイ済み 用検索 & フィルター & ソートコントロール */
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between xl:justify-end">
            {onSearchChange && (
              <div className="w-full md:w-56 lg:w-64">
                <GameSearchInput
                  value={searchQuery}
                  onChange={onSearchChange}
                />
              </div>
            )}
            <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
            {/* やりたい投票フィルター（「やりたい」タブのみ：押すたびに すべて → 自分の♡ → 2人以上♡） */}
            {activeTab === "wishlist" && (
              <button
                type="button"
                onClick={handleCycleVoteFilter}
                aria-pressed={voteFilter !== "all"}
                aria-label="やりたい投票で絞り込み"
                title={
                  voteFilter === "all"
                    ? "クリックで「自分の♡」→「2人以上♡」に切り替え"
                    : voteFilter === "mine"
                    ? "自分がやりたいゲームを表示中（もう一度押すと2人以上♡）"
                    : "2人以上がやりたいゲームを表示中（もう一度押すと解除）"
                }
                className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] sm:px-3.5 ${
                  voteFilter === "mine"
                    ? "border-rose-300 bg-rose-50 text-rose-600 shadow-2xs"
                    : voteFilter === "popular"
                    ? "border-orange-300 bg-orange-50 text-orange-600 shadow-2xs"
                    : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
                }`}
              >
                <Heart
                  className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${
                    voteFilter === "mine"
                      ? "fill-rose-500 text-rose-500"
                      : voteFilter === "popular"
                      ? "fill-orange-500 text-orange-500"
                      : ""
                  }`}
                />
                <span className="hidden sm:inline">
                  {voteFilter === "popular" ? "2人以上" : "自分がやりたい"}
                </span>
                {voteFilter !== "all" && (
                  <span className="text-[11px] font-bold sm:hidden">
                    {voteFilter === "popular" ? "2+" : "自分"}
                  </span>
                )}
              </button>
            )}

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

                {/* 絞り込みパネル開閉ボタン（固定テキスト「絞り込み」＋適用数バッジ） */}
                <button
                  type="button"
                  data-testid="filter-panel-toggle"
                  onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                  aria-expanded={isFilterPanelOpen}
                  className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] sm:gap-1.5 sm:px-3.5 ${
                    isFilterPanelOpen || hasAdvancedFilter
                      ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                      : "border-[#DCE8F6] bg-white text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>絞り込み</span>
                  {advancedFilterCount > 0 && (
                    <span
                      data-testid="filter-active-badge"
                      className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#4A89DC] px-1 text-[10px] font-bold leading-none text-white"
                    >
                      {advancedFilterCount}
                    </span>
                  )}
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
                  {activeTab === "wishlist" && (
                    <option value="popular">人気順（♡が多い順）</option>
                  )}
                  <option value="price_asc">価格が安い順</option>
                  <option value="price_desc">価格が高い順</option>
                  <option value="discount_desc">割引率が高い順</option>
                </select>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* 開閉式 絞り込みパネル（やりたい・プレイ済み一覧のみ） */}
      {activeTab !== "discover" && !isPlayedTierMode && isFilterPanelOpen && (
        <div className="space-y-3 rounded-2xl border border-[#E2ECF7] bg-white px-3.5 py-3 shadow-[0_6px_20px_-6px_rgba(120,165,215,0.16)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
          {/* メンバーアバター絞り込み */}
          <div
            data-testid="filter-members"
            className="flex items-center gap-2.5"
            aria-label="参加メンバーで絞り込み"
          >
            <span className="text-[11px] font-semibold text-[#6B84A0]">
              メンバー
            </span>
            <div className="flex items-center gap-2.5">
              {members.map((member) => {
                const isOn = activeFilterMemberIds.includes(member.id);
                return (
                  <MemberAvatar
                    key={member.id}
                    member={member}
                    size="md"
                    active={isOn}
                    onClick={() => onToggleMemberFilter(member.id)}
                    title={`${member.name}: ${
                      isOn ? "選択中（クリックで解除）" : "クリックで絞り込み"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* プレイ人数3択 + Mac対応トグル + 発売前トグル */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "wishlist" && (
              <div
                className="inline-flex h-8 items-center gap-0.5 rounded-full border border-[#DCE8F6] bg-[#FAFDFE] p-0.5"
                role="group"
                aria-label="やりたい投票で絞り込み"
              >
                <Heart className="ml-2 mr-1 h-3.5 w-3.5 text-rose-400" />
                {VOTE_FILTER_CHOICES.map((choice) => {
                  const active = voteFilter === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      onClick={() => onChangeVoteFilter(choice.value)}
                      aria-pressed={active}
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "bg-rose-500 text-white shadow-2xs"
                          : "text-[#5B7896] hover:text-[#2B4865]"
                      }`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            )}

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

            <button
              type="button"
              onClick={onToggleOnlyMac}
              aria-pressed={onlyMac}
              className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.98] ${
                onlyMac
                  ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B5D95] shadow-2xs"
                  : "border-[#DCE8F6] bg-[#FAFDFE] text-[#5B7896] hover:border-[#A8CCF5] hover:text-[#2B4865]"
              }`}
            >
              <AppleLogoIcon className="h-3.5 w-3.5" />
              <span>Mac対応</span>
            </button>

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

          {/* 「やりたい」タブ限定: カテゴライズ済みタグフィルター */}
          {activeTab === "wishlist" && (
            <TagCategoryFilter
              games={wishlistGames}
              selectedCategories={selectedTagCategories}
              onToggleCategory={onToggleTagCategory}
              onClearCategories={onClearTagCategories}
            />
          )}
        </div>
      )}

      {/* 開閉式 絞り込みパネル（おすすめタブ用: 共通 TagCategoryFilter を再利用） */}
      {activeTab === "discover" && isDiscoverFilterPanelOpen && (
        <div className="rounded-2xl border border-[#E2ECF7] bg-white px-3.5 py-3 shadow-[0_6px_20px_-6px_rgba(120,165,215,0.16)]">
          <TagCategoryFilter
            counts={discoverCategoryCounts}
            selectedCategories={discoverTagCategories}
            onToggleCategory={onToggleDiscoverTagCategory}
            onClearCategories={onClearDiscoverTagCategories}
          />
        </div>
      )}
    </div>
  );
}
