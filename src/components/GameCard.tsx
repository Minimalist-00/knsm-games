"use client";

import { useState, useRef, useEffect } from "react";
import {
  Heart,
  ExternalLink,
  Users,
  Calendar,
  Pencil,
  Trash2,
  CheckCircle2,
  RotateCcw,
  MessageSquareText,
  MoreHorizontal,
} from "lucide-react";
import { formatJpy, type GameItem, type MemberProfile } from "@/types/game";
import {
  ALL_MEMBER_IDS,
  MEMBERS,
  getMemberColor,
  getMemberCommentStyle,
} from "@/lib/members";
import { MemberAvatar } from "./MemberAvatar";
import { PlatformIcons } from "./PlatformIcons";
import { ReviewSummaryBadge } from "./ReviewSummaryBadge";
import { TIER_DISPLAY_META } from "@/lib/tier";

interface GameCardProps {
  game: GameItem;
  members: MemberProfile[];
  currentMemberId: string | null;
  onToggleVote: (game: GameItem) => void;
  onToggleStatus: (game: GameItem) => void;
  onEdit: (game: GameItem) => void;
  onDelete: (game: GameItem) => void;
  onOpenPreview?: (game: GameItem) => void;
}

export function GameCard({
  game,
  members,
  currentMemberId,
  onToggleVote,
  onToggleStatus,
  onEdit,
  onDelete,
  onOpenPreview,
}: GameCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const isPlayed = game.status === "played";

  const hasDiscount =
    !isPlayed &&
    !game.comingSoon &&
    !game.isFree &&
    game.discountPercent > 0 &&
    game.priceInitial !== null &&
    game.priceFinal !== null;

  const activeMemberIds = game.memberIds ?? ALL_MEMBER_IDS;
  const activeMembers = members.filter((m) => activeMemberIds.includes(m.id));
  const isAllMembersActive =
    members.length > 0 &&
    ALL_MEMBER_IDS.every((id) => activeMemberIds.includes(id));

  // 「やりたい」は 4人全員ON のとき非表示、1〜3人(例外)のみカード下部に表示。「プレイ済み」はサムネ左下に表示。
  const shouldShowBottomMembers =
    !isPlayed && activeMembers.length > 0 && !isAllMembersActive;

  // やりたい投票（♡）
  const votedMemberIds = game.votedMemberIds ?? [];
  const votedMembers = members
    .filter((m) => votedMemberIds.includes(m.id))
    .slice(0, 4);
  const isVotedByMe = Boolean(
    currentMemberId && votedMemberIds.includes(currentMemberId)
  );
  const myColor = currentMemberId ? getMemberColor(currentMemberId) : "#F43F5E";

  // メンバー別一言メモ（KNSM順）
  const commentEntries = MEMBERS.map((cfg) => {
    const text = (game.memberMemos?.[cfg.id] ?? "").trim();
    if (!text) return null;
    const profile = members.find((m) => m.id === cfg.id);
    return {
      memberId: cfg.id,
      name: profile?.name ?? cfg.name,
      avatarUrl: profile?.avatarUrl ?? null,
      text,
      style: getMemberCommentStyle(cfg.id),
    };
  }).filter((e): e is NonNullable<typeof e> => e !== null);

  return (
    <article
      data-testid={`game-card-${game.steamAppId}`}
      className={`group relative flex flex-col rounded-2xl border border-[#E2ECF7] bg-white shadow-[0_6px_20px_-6px_rgba(120,165,215,0.16)] transition-all duration-200 hover:border-[#C5DDF7] hover:shadow-[0_12px_28px_-6px_rgba(105,160,220,0.24)] sm:rounded-3xl ${
        menuOpen ? "z-20" : "z-0"
      }`}
    >
      {/* 上部: サムネイル (16:9、プレビューハンドラがあれば詳細モーダル、無ければSteamストアを開く) */}
      <div className="relative aspect-video w-full overflow-hidden rounded-t-2xl bg-[#EAF1FA] sm:rounded-t-3xl">
        {onOpenPreview ? (
          <button
            type="button"
            onClick={() => onOpenPreview(game)}
            aria-label={`${game.title} の詳細を見る`}
            className="block h-full w-full text-left"
          >
            <img
              src={game.headerImage}
              alt={game.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E3550]/25 via-transparent to-[#1E3550]/15 opacity-70 transition-opacity group-hover:opacity-90" />
            {!isPlayed && game.reviewSummary && (
              <div className="pointer-events-none absolute bottom-1.5 right-1.5 sm:bottom-2 sm:right-2">
                <ReviewSummaryBadge
                  reviewSummary={game.reviewSummary}
                  reviewPercent={game.reviewPercent}
                  reviewCount={game.reviewCount}
                />
              </div>
            )}
          </button>
        ) : (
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
            <span className="pointer-events-none absolute bottom-2 right-2 hidden items-center gap-1 rounded-full bg-[#1E3550]/65 px-2.5 py-0.5 text-[11px] font-medium text-white/95 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100 sm:flex">
              Steam
              <ExternalLink className="h-3 w-3" />
            </span>
          </a>
        )}

        {/* 左上バッジ: 割引中 / 発売前（プレイ済みでは非表示） */}
        {!isPlayed && (
          <div className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 sm:left-2.5 sm:top-2.5">
            {game.comingSoon && (
              <span className="rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs sm:px-2.5 sm:text-xs">
                発売前
              </span>
            )}
            {hasDiscount && (
              <span className="rounded-full bg-emerald-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs sm:px-2.5 sm:text-xs">
                {game.discountPercent}% OFF
              </span>
            )}
          </div>
        )}

        {/* 右上: やりたい投票（♡）トグル（「やりたい」タブのみ表示） */}
        {!isPlayed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVote(game);
            }}
            aria-label={
              isVotedByMe
                ? `${game.title}のやりたい投票を取り消す`
                : `${game.title}にやりたい投票する`
            }
            aria-pressed={isVotedByMe}
            className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-xs transition active:scale-90 sm:right-2.5 sm:top-2.5 sm:h-8 sm:w-8 ${
              isVotedByMe
                ? "bg-white/95 shadow-xs"
                : "bg-[#1E3550]/45 text-white/90 hover:bg-[#1E3550]/65"
            }`}
            style={isVotedByMe ? { color: myColor } : undefined}
          >
            <Heart
              className="h-3.5 w-3.5 sm:h-4 sm:w-4"
              style={
                isVotedByMe
                  ? { fill: myColor, color: myColor }
                  : undefined
              }
            />
          </button>
        )}

        {/* 左下: 投票メンバーアバターピル（「やりたい」タブかつ1人以上投票時のみ表示） */}
        {!isPlayed && votedMembers.length > 0 && (
          <div
            data-testid={`card-votes-${game.steamAppId}`}
            className="pointer-events-none absolute bottom-1.5 left-1.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 backdrop-blur-sm sm:bottom-2 sm:left-2"
            aria-label={`やりたい投票: ${votedMembers.map((m) => m.name).join("・")}`}
          >
            <Heart className="h-3 w-3 shrink-0 fill-rose-400 text-rose-400" />
            <div className="flex items-center -space-x-1.5">
              {votedMembers.map((member) => {
                const memberColor = member.color || getMemberColor(member.id);
                return (
                  <span
                    key={member.id}
                    title={member.name}
                    className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] text-[9px] font-bold text-[#3B5B7C] sm:h-6 sm:w-6"
                    style={{
                      boxShadow: `0 0 0 2px ${memberColor}`,
                    }}
                  >
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{member.name.slice(0, 1)}</span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 左下: プレイ済み参加メンバーアバターピル（ハートなし、画像内左下に表示） */}
        {isPlayed && activeMembers.length > 0 && (
          <div
            data-testid={`card-members-${game.steamAppId}`}
            className="pointer-events-none absolute bottom-1.5 left-1.5 flex items-center rounded-full bg-black/55 px-1.5 py-1 backdrop-blur-sm sm:bottom-2 sm:left-2 sm:px-2"
            aria-label={`プレイ済みメンバー: ${activeMembers.map((m) => m.name).join("・")}`}
          >
            <div className="flex items-center -space-x-1.5">
              {activeMembers.map((member) => {
                const memberColor = member.color || getMemberColor(member.id);
                return (
                  <span
                    key={member.id}
                    title={member.name}
                    className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] text-[9px] font-bold text-[#3B5B7C] sm:h-6 sm:w-6"
                    style={{
                      boxShadow: `0 0 0 2px ${memberColor}`,
                    }}
                  >
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{member.name.slice(0, 1)}</span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 中段 & 下段 */}
      <div className="flex flex-1 flex-col gap-2 px-2.5 pb-2.5 pt-2 sm:gap-2 sm:px-3.5 sm:pb-3.5 sm:pt-2.5">
        {/* タイトル + OSアイコン（インライン中央揃え）+ 右上「…」メニュー */}
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-1">
            {onOpenPreview ? (
              <button
                type="button"
                onClick={() => onOpenPreview(game)}
                className="flex-1 text-left"
              >
                <h2 className="line-clamp-2 text-[13px] font-bold leading-snug text-[#2B4865] transition-colors group-hover:text-[#4A89DC] sm:text-[15px]">
                  <span>{game.title}</span>
                  <PlatformIcons
                    supportsWindows={game.supportsWindows}
                    supportsMac={game.supportsMac}
                  />
                </h2>
              </button>
            ) : (
              <h2 className="line-clamp-2 flex-1 text-[13px] font-bold leading-snug text-[#2B4865] sm:text-[15px]">
                <span>{game.title}</span>
                <PlatformIcons
                  supportsWindows={game.supportsWindows}
                  supportsMac={game.supportsMac}
                />
              </h2>
            )}

            {/* 右上「…」アクションメニュー */}
            <div ref={menuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                aria-label={`${game.title}のメニューを開く`}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`-mr-1 -mt-0.5 flex h-6 w-6 items-center justify-center rounded-full transition sm:h-7 sm:w-7 ${
                  menuOpen
                    ? "bg-[#EAF3FE] text-[#2B4865]"
                    : "text-[#90A6BF] hover:bg-[#EFF5FC] hover:text-[#2B4865]"
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-30 mt-1 w-40 overflow-hidden rounded-2xl border border-[#DCE8F6] bg-white p-1.5 shadow-[0_12px_32px_-6px_rgba(70,115,170,0.28)] sm:w-44"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onToggleStatus(game);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#2B4865] transition hover:bg-[#F2F7FE]"
                  >
                    {isPlayed ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#5D9FE9]" />
                        <span>やりたいに戻す</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#5D9FE9]" />
                        <span>プレイ済みに移動</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onEdit(game);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#2B4865] transition hover:bg-[#F2F7FE]"
                  >
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-[#7A92AD]" />
                    <span>編集</span>
                  </button>

                  <div className="my-1 border-t border-[#EDF3FA]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onDelete(game);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-rose-500 transition hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>削除</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {isPlayed &&
            game.averageTier &&
            typeof game.averageScore === "number" &&
            (onOpenPreview ? (
              <button
                type="button"
                onClick={() => onOpenPreview(game)}
                data-testid={`card-tier-badge-${game.steamAppId}`}
                className="flex w-full items-center gap-1.5 text-left"
              >
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none shadow-2xs sm:text-[11px]"
                  style={{
                    background: TIER_DISPLAY_META[game.averageTier].bgStyle,
                    color: TIER_DISPLAY_META[game.averageTier].textColor,
                  }}
                >
                  {TIER_DISPLAY_META[game.averageTier].label}
                </span>
                <span className="text-[11px] font-bold text-[#3B5B7C] sm:text-xs">
                  {game.averageScore.toFixed(1)}
                </span>
                {typeof game.ratedCount === "number" && game.ratedCount > 0 && (
                  <span className="text-[10px] font-medium text-[#8BA4BF]">
                    ({game.ratedCount}人)
                  </span>
                )}
              </button>
            ) : (
              <div
                data-testid={`card-tier-badge-${game.steamAppId}`}
                className="flex items-center gap-1.5"
              >
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none shadow-2xs sm:text-[11px]"
                  style={{
                    background: TIER_DISPLAY_META[game.averageTier].bgStyle,
                    color: TIER_DISPLAY_META[game.averageTier].textColor,
                  }}
                >
                  {TIER_DISPLAY_META[game.averageTier].label}
                </span>
                <span className="text-[11px] font-bold text-[#3B5B7C] sm:text-xs">
                  {game.averageScore.toFixed(1)}
                </span>
              </div>
            ))}

          {!isPlayed && (
            <button
              type="button"
              onClick={onOpenPreview ? () => onOpenPreview(game) : undefined}
              className={`flex w-full flex-wrap items-center justify-between gap-1 text-left sm:gap-2 ${
                onOpenPreview ? "cursor-pointer" : "cursor-default"
              }`}
            >
              {game.comingSoon ? (
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 sm:text-xs">
                  <Calendar className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="truncate">
                    発売日: {game.releaseDateText || "None"}
                  </span>
                </div>
              ) : game.isFree ? (
                <span className="text-xs font-bold text-emerald-600 sm:text-sm">
                  無料
                </span>
              ) : hasDiscount ? (
                <div className="flex items-baseline gap-1 sm:gap-1.5">
                  <span className="text-[10px] text-[#90A6BF] line-through sm:text-xs">
                    {formatJpy(game.priceInitial!)}
                  </span>
                  <span className="text-xs font-bold text-emerald-600 sm:text-sm">
                    {formatJpy(game.priceFinal!)}
                  </span>
                </div>
              ) : game.priceFinal !== null ? (
                <span className="text-xs font-bold text-[#2B4865] sm:text-sm">
                  {formatJpy(game.priceFinal)}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#8BA4BF] sm:text-xs">
                  価格未定
                </span>
              )}

              {(game.maxPlayers !== null || game.playerCount) && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EFF5FC] px-1.5 py-0.5 text-[10px] font-medium text-[#46678A] sm:gap-1 sm:px-2.5 sm:text-[11px]">
                  <Users className="h-2.5 w-2.5 text-[#6B9AD0] sm:h-3 sm:w-3" />
                  {game.maxPlayers !== null
                    ? `最大${game.maxPlayers}人`
                    : game.playerCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* 一言メモ (メンバー顔アイコン＋イメージカラーボックス。タップで自分のメモを編集) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(game);
          }}
          className="group/memo flex w-full flex-col gap-1.5 text-left"
        >
          {commentEntries.length > 0 ? (
            commentEntries.map((entry) => (
              <div
                key={entry.memberId}
                className="flex w-full items-center gap-2 rounded-xl border px-2 py-1.5 text-[11px] leading-relaxed transition group-hover/memo:brightness-[0.97] sm:px-2.5 sm:py-2 sm:text-xs"
                style={{
                  backgroundColor: entry.style.bg,
                  borderColor: entry.style.border,
                  color: entry.style.text,
                }}
              >
                <span
                  title={entry.name}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-[9px] font-bold sm:h-6 sm:w-6 sm:text-[10px]"
                  style={{
                    boxShadow: `0 0 0 1.5px ${entry.style.ring}`,
                    color: entry.style.ring,
                  }}
                >
                  {entry.avatarUrl ? (
                    <img
                      src={entry.avatarUrl}
                      alt={entry.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{entry.name.slice(0, 1)}</span>
                  )}
                </span>
                <p className="line-clamp-2 flex-1 break-all [line-break:anywhere]">
                  {entry.text}
                </p>
              </div>
            ))
          ) : (
            <div className="flex w-full items-start gap-1.5 rounded-xl border border-dashed border-[#D3E2F4] bg-[#FAFDFE] px-2 py-1.5 text-[11px] leading-relaxed text-[#8BA4BF] transition group-hover/memo:border-[#8EC5FC] group-hover/memo:bg-[#F3F8FE] group-hover/memo:text-[#46678A] sm:gap-2 sm:px-3 sm:py-2 sm:text-xs">
              <MessageSquareText className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-[#A7BCD4] group-hover/memo:text-[#79B4F4] sm:block" />
              <span className="flex-1">メモを追加...</span>
            </div>
          )}
        </button>

        {/* 参加メンバー表示（「やりたい」で4人未満の例外のみカード下部に表示） */}
        {shouldShowBottomMembers && (
          <div
            data-testid={`card-members-${game.steamAppId}`}
            className="flex items-center gap-1.5 pt-0.5"
            aria-label={`${game.title}の参加メンバー`}
          >
            {activeMembers.map((member) => (
              <MemberAvatar
                key={member.id}
                member={member}
                size="sm"
                active
                readOnly
                title={member.name}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
