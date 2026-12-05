"use client";

import { useEffect, useRef, useState } from "react";
import {
  X,
  Sparkles,
  Plus,
  EyeOff,
  ExternalLink,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  Play,
  Clock,
  ChevronDown,
  ChevronUp,
  Heart,
  CheckCircle2,
  Pencil,
  Calendar,
  MessageSquareText,
  Smile,
} from "lucide-react";
import {
  formatJpy,
  type DismissReason,
  type GameItem,
  type MemberProfile,
  type RecommendationItem,
  type SteamPreviewData,
  type SteamPreviewReview,
} from "@/types/game";
import {
  MEMBERS,
  getMemberColor,
  getMemberCommentStyle,
} from "@/lib/members";
import { HlsVideoPlayer } from "./HlsVideoPlayer";
import { ReviewSummaryBadge } from "./ReviewSummaryBadge";

export type DetailModalTarget =
  | { kind: "discover"; item: RecommendationItem }
  | { kind: "wishlist"; game: GameItem };

interface DiscoverDetailModalProps {
  target: DetailModalTarget | null;
  members?: MemberProfile[];
  currentMemberId?: string | null;
  onClose: () => void;
  onAddToWishlist: (item: RecommendationItem) => Promise<void> | void;
  onDismiss: (item: RecommendationItem, reason: DismissReason) => Promise<void>;
  onToggleVote?: (game: GameItem) => void;
  onToggleStatus?: (game: GameItem) => Promise<void> | void;
  onEditGame?: (game: GameItem) => void;
}

type MediaSelection =
  | { kind: "movie"; index: number }
  | { kind: "screenshot"; index: number };

export function DiscoverDetailModal({
  target,
  members = [],
  currentMemberId = null,
  onClose,
  onAddToWishlist,
  onDismiss,
  onToggleVote,
  onToggleStatus,
  onEditGame,
}: DiscoverDetailModalProps) {
  const [preview, setPreview] = useState<SteamPreviewData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mediaSelection, setMediaSelection] = useState<MediaSelection>({
    kind: "screenshot",
    index: 0,
  });
  const [expandedReviews, setExpandedReviews] = useState<
    Record<string, boolean>
  >({});
  const [isAboutExpanded, setIsAboutExpanded] = useState(false);
  const [isAboutOverflowing, setIsAboutOverflowing] = useState(false);
  const aboutContentRef = useRef<HTMLDivElement | null>(null);
  const [busyAction, setBusyAction] = useState<
    "add" | "played" | "not_interested" | null
  >(null);
  const [isMovingStatus, setIsMovingStatus] = useState(false);

  const steamAppId =
    target?.kind === "discover"
      ? target.item.steamAppId
      : target?.kind === "wishlist"
      ? target.game.steamAppId
      : null;

  useEffect(() => {
    if (!steamAppId) {
      setPreview(null);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setPreview(null);
    setExpandedReviews({});
    setIsAboutExpanded(false);
    setIsAboutOverflowing(false);

    fetch(`/api/steam/preview/${steamAppId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("詳細情報の取得に失敗しました");
        return (await res.json()) as { preview: SteamPreviewData };
      })
      .then((data) => {
        if (cancelled) return;
        setPreview(data.preview);
        if (data.preview.movies.length > 0) {
          setMediaSelection({ kind: "movie", index: 0 });
        } else {
          setMediaSelection({ kind: "screenshot", index: 0 });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "詳細情報の取得に失敗しました"
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [steamAppId]);

  useEffect(() => {
    const el = aboutContentRef.current;
    if (!el) {
      setIsAboutOverflowing(false);
      return;
    }

    const measure = () => {
      setIsAboutOverflowing(el.scrollHeight > 424);
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [preview?.aboutTheGameHtml, preview?.aboutTheGame]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const isDiscover = target.kind === "discover";
  const discoverItem = target.kind === "discover" ? target.item : null;
  const wishlistGame = target.kind === "wishlist" ? target.game : null;

  const title = discoverItem ? discoverItem.title : wishlistGame!.title;
  const headerImage = discoverItem
    ? discoverItem.headerImage
    : wishlistGame!.headerImage;
  const storeUrl = discoverItem
    ? discoverItem.storeUrl
    : wishlistGame!.storeUrl;
  const isFree = discoverItem ? discoverItem.isFree : wishlistGame!.isFree;
  const comingSoon = wishlistGame ? wishlistGame.comingSoon : false;
  const priceInitial = discoverItem
    ? discoverItem.priceInitial
    : wishlistGame!.priceInitial;
  const priceFinal = discoverItem
    ? discoverItem.priceFinal
    : wishlistGame!.priceFinal;
  const discountPercent = discoverItem
    ? discoverItem.discountPercent
    : wishlistGame!.discountPercent;
  const releaseDateText = discoverItem
    ? discoverItem.releaseDateText || preview?.releaseDateText || ""
    : preview?.releaseDateText ||
      (wishlistGame!.releaseDateText !== "None"
        ? wishlistGame!.releaseDateText
        : "");

  const displayMatchScore =
    discoverItem?.matchScore ?? preview?.matchScore ?? null;

  const displayReviewSummaryJa =
    preview?.reviewSummary?.reviewSummaryJa ??
    wishlistGame?.reviewSummary ??
    null;

  const displayReviewPercent =
    preview?.reviewSummary?.reviewPercent ??
    (preview?.reviewSummary && preview.reviewSummary.totalReviews > 0
      ? Math.round(
          (preview.reviewSummary.totalPositive /
            preview.reviewSummary.totalReviews) *
            100
        )
      : null) ??
    wishlistGame?.reviewPercent ??
    discoverItem?.reviewScorePercent ??
    null;

  const displayReviewCount =
    (preview?.reviewSummary && preview.reviewSummary.totalReviews > 0
      ? preview.reviewSummary.totalReviews
      : null) ??
    wishlistGame?.reviewCount ??
    discoverItem?.reviewCount ??
    null;

  const positiveReviews: SteamPreviewReview[] =
    preview?.positiveReviews ??
    (preview?.reviews ?? []).filter((r) => r.votedUp).slice(0, 5);
  const negativeReviews: SteamPreviewReview[] =
    preview?.negativeReviews ??
    (preview?.reviews ?? []).filter((r) => !r.votedUp).slice(0, 3);
  const hasAnyReviews = positiveReviews.length > 0 || negativeReviews.length > 0;

  const formatReviewPlaytime = (rev: SteamPreviewReview) => {
    if (typeof rev.playtimeMinutes === "number" && Number.isFinite(rev.playtimeMinutes)) {
      return `${(rev.playtimeMinutes / 60).toFixed(1)}時間`;
    }
    return `${rev.playtimeHours.toFixed(1)}時間`;
  };

  const renderReviewCard = (rev: SteamPreviewReview) => {
    const isLong = rev.review.length > 180;
    const isExpanded = Boolean(expandedReviews[rev.recommendationId]);
    const shownText =
      isLong && !isExpanded ? `${rev.review.slice(0, 180)}…` : rev.review;

    return (
      <div
        key={rev.recommendationId}
        className={`rounded-2xl border p-3.5 ${
          rev.votedUp
            ? "border-[#DCEBFA] bg-[#FAFDFE]"
            : "border-rose-100 bg-rose-50/35"
        }`}
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              rev.votedUp
                ? "bg-sky-100 text-sky-700"
                : "bg-rose-100 text-rose-700"
            }`}
          >
            {rev.votedUp ? (
              <ThumbsUp className="h-3 w-3" />
            ) : (
              <ThumbsDown className="h-3 w-3" />
            )}
            {rev.votedUp ? "おすすめ" : "おすすめしない"}
          </span>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#6B84A0]">
            {rev.votesUp > 0 && (
              <span className="inline-flex items-center gap-1">
                <ThumbsUp className="h-3 w-3 text-[#5D9FE9]" />
                参考になった {rev.votesUp.toLocaleString()}件
              </span>
            )}
            {rev.votesFunny > 0 && (
              <span className="inline-flex items-center gap-1">
                <Smile className="h-3 w-3 text-amber-500" />
                面白い {rev.votesFunny.toLocaleString()}件
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              プレイ時間 {formatReviewPlaytime(rev)}
            </span>
          </div>
        </div>

        <p className="whitespace-pre-line break-words text-xs leading-relaxed text-[#2B4865]">
          {shownText}
        </p>

        {isLong && (
          <button
            type="button"
            onClick={() =>
              setExpandedReviews((prev) => ({
                ...prev,
                [rev.recommendationId]: !isExpanded,
              }))
            }
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#4A89DC] hover:underline"
          >
            {isExpanded ? (
              <>
                折りたたむ
                <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                続きを読む
                <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  const hasDiscount =
    !comingSoon &&
    !isFree &&
    discountPercent > 0 &&
    priceInitial !== null &&
    priceFinal !== null &&
    priceFinal < priceInitial;

  const displayTags = Array.from(
    new Set(
      discoverItem
        ? [...discoverItem.genres, ...discoverItem.tags]
        : [
            ...(preview?.genres ?? wishlistGame!.genres),
            ...wishlistGame!.categories,
          ]
    )
  ).slice(0, 10);

  const handleAdd = async () => {
    if (!discoverItem || busyAction) return;
    setBusyAction("add");
    try {
      await onAddToWishlist(discoverItem);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDismiss = async (reason: DismissReason) => {
    if (!discoverItem || busyAction) return;
    setBusyAction(reason);
    try {
      await onDismiss(discoverItem, reason);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleMoveToPlayed = async () => {
    if (!wishlistGame || !onToggleStatus || isMovingStatus) return;
    setIsMovingStatus(true);
    try {
      await onToggleStatus(wishlistGame);
      onClose();
    } finally {
      setIsMovingStatus(false);
    }
  };

  const movies = preview?.movies ?? [];
  const screenshots = preview?.screenshots ?? [];
  const activeMovie =
    mediaSelection.kind === "movie" ? movies[mediaSelection.index] : null;
  const activeScreenshot =
    mediaSelection.kind === "screenshot"
      ? screenshots[mediaSelection.index]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E3550]/45 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discover-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#DCE8F6] bg-white shadow-[0_24px_60px_-12px_rgba(30,53,80,0.38)] sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="relative z-10 flex items-start justify-between gap-3 border-b border-[#EDF3FA] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              {displayMatchScore !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#5B9FEF] to-[#4A89DC] px-2.5 py-0.5 text-xs font-bold text-white">
                  <Sparkles className="h-3 w-3" />
                  おすすめ {displayMatchScore}%
                </span>
              )}

              {(displayReviewSummaryJa || displayReviewPercent !== null) && (
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  {displayReviewSummaryJa && (
                    <ReviewSummaryBadge
                      reviewSummary={displayReviewSummaryJa}
                      reviewPercent={displayReviewPercent}
                      reviewCount={displayReviewCount}
                      variant="pill"
                    />
                  )}
                  {displayReviewPercent !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF5FC] px-2.5 py-0.5 text-xs font-semibold text-[#3B5B7C]">
                      {!displayReviewSummaryJa && (
                        <ThumbsUp className="h-3 w-3 text-[#5D9FE9]" />
                      )}
                      {displayReviewSummaryJa
                        ? `${displayReviewPercent}%`
                        : `Steam好評率 ${displayReviewPercent}%`}
                      {displayReviewCount
                        ? `（${displayReviewCount.toLocaleString("ja-JP")}件）`
                        : ""}
                    </span>
                  )}
                </div>
              )}

              {wishlistGame?.comingSoon && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
                  <Calendar className="h-3 w-3" />
                  発売前
                </span>
              )}

              {releaseDateText && (
                <span className="text-xs text-[#6B84A0]">
                  発売: {releaseDateText}
                </span>
              )}
            </div>

            <h2
              id="discover-modal-title"
              className="text-base font-bold text-[#2B4865] sm:text-xl"
            >
              {title}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {wishlistGame && onToggleVote && (() => {
              const isVotedByMe = Boolean(
                currentMemberId &&
                  (wishlistGame.votedMemberIds ?? []).includes(currentMemberId)
              );
              const myColor = currentMemberId
                ? getMemberColor(currentMemberId)
                : "#F43F5E";
              return (
                <button
                  type="button"
                  onClick={() => onToggleVote(wishlistGame)}
                  aria-label={
                    isVotedByMe
                      ? `${wishlistGame.title}のやりたい投票を取り消す`
                      : `${wishlistGame.title}にやりたい投票する`
                  }
                  aria-pressed={isVotedByMe}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-90 ${
                    isVotedByMe
                      ? "bg-white shadow-2xs"
                      : "border-[#DCE8F6] bg-white text-[#8BA4BF] hover:text-rose-400"
                  }`}
                  style={
                    isVotedByMe
                      ? { borderColor: myColor, color: myColor }
                      : undefined
                  }
                >
                  <Heart
                    className="h-4 w-4"
                    style={
                      isVotedByMe
                        ? { fill: myColor, color: myColor }
                        : undefined
                    }
                  />
                </button>
              );
            })()}

            <button
              type="button"
              onClick={onClose}
              aria-label="モーダルを閉じる"
              className="rounded-full p-1.5 text-[#8BA4BF] transition hover:bg-[#EFF5FC] hover:text-[#2B4865]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* スクロール可能な本文 */}
        <div className="relative z-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* サマリー帯（おすすめ理由 or やりたいメモ・価格） */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE8F6] bg-[#F6FAFF] px-4 py-3 sm:flex-row sm:items-center">
            {discoverItem ? (
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D9FE9]">
                  KNSMへのおすすめ理由
                </p>
                <p className="text-sm font-semibold text-[#2B4865]">
                  {discoverItem.reason}
                </p>
              </div>
            ) : (
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-1.5">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-[#5D9FE9]" />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D9FE9]">
                    KNSM メモ
                  </p>
                </div>
                {(() => {
                  const entries = MEMBERS.map((cfg) => {
                    const text = (
                      wishlistGame!.memberMemos?.[cfg.id] ?? ""
                    ).trim();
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

                  if (entries.length === 0) {
                    return (
                      <p className="text-sm font-medium text-[#7A92AD]">
                        メモはまだありません
                      </p>
                    );
                  }

                  return (
                    <div className="space-y-1.5">
                      {entries.map((entry) => (
                        <div
                          key={entry.memberId}
                          className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs leading-relaxed"
                          style={{
                            backgroundColor: entry.style.bg,
                            borderColor: entry.style.border,
                            color: entry.style.text,
                          }}
                        >
                          <span
                            title={entry.name}
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-[9px] font-bold"
                            style={{
                              boxShadow: `0 0 0 1.5px ${entry.style.ring}`,
                              color: entry.style.ring,
                            }}
                          >
                            {entry.avatarUrl ? (
                              <img
                                src={entry.avatarUrl}
                                alt={entry.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{entry.name.slice(0, 1)}</span>
                            )}
                          </span>
                          <p className="flex-1 break-all [line-break:anywhere]">
                            {entry.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="shrink-0 text-left sm:text-right">
              {comingSoon ? (
                <span className="text-sm font-bold text-amber-600">
                  発売予定: {releaseDateText || "未定"}
                </span>
              ) : isFree ? (
                <span className="text-base font-bold text-emerald-600">
                  無料
                </span>
              ) : hasDiscount ? (
                <div className="flex items-baseline gap-2 sm:justify-end">
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-bold text-white">
                    -{discountPercent}%
                  </span>
                  <span className="text-xs text-[#90A6BF] line-through">
                    {formatJpy(priceInitial!)}
                  </span>
                  <span className="text-base font-bold text-emerald-600">
                    {formatJpy(priceFinal!)}
                  </span>
                </div>
              ) : priceFinal !== null ? (
                <span className="text-base font-bold text-[#2B4865]">
                  {formatJpy(priceFinal)}
                </span>
              ) : (
                <span className="text-xs font-medium text-[#8BA4BF]">
                  価格情報なし
                </span>
              )}
            </div>
          </div>

          {/* メディアビューア */}
          <div className="space-y-2.5">
            {isLoading ? (
              <div className="aspect-video w-full rounded-2xl skeleton-shimmer" />
            ) : activeMovie ? (
              <HlsVideoPlayer
                title={activeMovie.name || title}
                poster={activeMovie.thumbnail || headerImage}
                mp4Url={activeMovie.mp4Url}
                webmUrl={activeMovie.webmUrl}
                hlsUrl={activeMovie.hlsUrl}
                storeUrl={storeUrl}
              />
            ) : activeScreenshot ? (
              <div className="overflow-hidden rounded-2xl bg-[#16273B]">
                <img
                  src={activeScreenshot.full}
                  alt={`${title} スクリーンショット`}
                  className="aspect-video w-full object-contain"
                />
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl bg-[#EAF1FA]">
                <img
                  src={headerImage}
                  alt={title}
                  className="aspect-video w-full object-cover"
                />
              </div>
            )}

            {/* 動画・スクショ切替サムネストリップ */}
            {!isLoading && (movies.length > 0 || screenshots.length > 0) && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {movies.slice(0, 4).map((movie, idx) => {
                  const selected =
                    mediaSelection.kind === "movie" &&
                    mediaSelection.index === idx;
                  return (
                    <button
                      key={`movie-${movie.id}-${idx}`}
                      type="button"
                      onClick={() =>
                        setMediaSelection({ kind: "movie", index: idx })
                      }
                      className={`relative h-14 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-16 sm:w-28 ${
                        selected
                          ? "border-[#5B9FEF] ring-2 ring-[#5B9FEF]/30"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={movie.thumbnail || headerImage}
                        alt={movie.name}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#2B4865] shadow-xs">
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </span>
                      </span>
                    </button>
                  );
                })}

                {screenshots.slice(0, 10).map((ss, idx) => {
                  const selected =
                    mediaSelection.kind === "screenshot" &&
                    mediaSelection.index === idx;
                  return (
                    <button
                      key={`ss-${ss.id}-${idx}`}
                      type="button"
                      onClick={() =>
                        setMediaSelection({ kind: "screenshot", index: idx })
                      }
                      className={`h-14 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-16 sm:w-28 ${
                        selected
                          ? "border-[#5B9FEF] ring-2 ring-[#5B9FEF]/30"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={ss.thumbnail}
                        alt={`スクリーンショット ${idx + 1}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {loadError && <p className="text-xs text-rose-500">{loadError}</p>}
          </div>

          {/* ジャンル・タグ */}
          {displayTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {displayTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[#DCE8F6] bg-[#FAFDFE] px-2.5 py-0.5 text-xs font-medium text-[#46678A]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Steam公式の日本語説明文（画像・GIF対応） */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#2B4865]">ゲーム概要</h3>
            {isLoading ? (
              <div className="space-y-2">
                <div className="h-4 w-full rounded skeleton-shimmer" />
                <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                <div className="h-4 w-2/3 rounded skeleton-shimmer" />
              </div>
            ) : (
              <div className="space-y-3">
                {(preview?.shortDescription || discoverItem?.shortDescription) && (
                  <p className="rounded-2xl border border-[#E6EFF9] bg-[#F8FBFF] px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[#2B4865] sm:text-sm">
                    {preview?.shortDescription || discoverItem?.shortDescription}
                  </p>
                )}

                {preview?.aboutTheGameHtml ? (
                  <div>
                    <div className="relative">
                      <div
                        ref={aboutContentRef}
                        className={`steam-about-html transition-all ${
                          isAboutOverflowing && !isAboutExpanded
                            ? "max-h-[420px] overflow-hidden"
                            : ""
                        }`}
                        dangerouslySetInnerHTML={{
                          __html: preview.aboutTheGameHtml,
                        }}
                      />

                      {isAboutOverflowing && !isAboutExpanded && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white via-white/85 to-transparent"
                        />
                      )}
                    </div>

                    {isAboutOverflowing && (
                      <div className="mt-2.5 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setIsAboutExpanded((prev) => !prev)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-[#FAFDFE] px-4 py-1.5 text-xs font-semibold text-[#4A89DC] transition hover:border-[#8EC5FC] hover:bg-[#EFF5FE]"
                        >
                          {isAboutExpanded ? (
                            <>
                              説明を閉じる
                              <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              説明をすべて読む
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#3B5B7C] sm:text-sm">
                    {preview?.aboutTheGame ||
                      preview?.shortDescription ||
                      discoverItem?.shortDescription ||
                      "説明文が取得できませんでした。"}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Steam上位レビュー（日本語：好評5件＋不評3件） */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#2B4865]">
                Steam日本語レビュー
              </h3>
              {(displayReviewSummaryJa || displayReviewPercent !== null) && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {displayReviewSummaryJa && (
                    <ReviewSummaryBadge
                      reviewSummary={displayReviewSummaryJa}
                      reviewPercent={displayReviewPercent}
                      reviewCount={displayReviewCount}
                      variant="pill"
                    />
                  )}
                  {displayReviewPercent !== null && (
                    <span className="font-semibold text-[#3B5B7C]">
                      {displayReviewPercent}%
                      {displayReviewCount
                        ? `（${displayReviewCount.toLocaleString("ja-JP")}件・グローバル）`
                        : ""}
                    </span>
                  )}
                </div>
              )}
            </div>

            {isLoading ? (
              <div className="space-y-2.5">
                <div className="h-20 w-full rounded-2xl skeleton-shimmer" />
                <div className="h-20 w-full rounded-2xl skeleton-shimmer" />
              </div>
            ) : hasAnyReviews ? (
              <div className="space-y-4">
                {/* 好評レビュー（最大5件） */}
                {positiveReviews.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700">
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>好評レビュー（{positiveReviews.length}件）</span>
                    </div>
                    <div className="space-y-2.5">
                      {positiveReviews.map((rev) => renderReviewCard(rev))}
                    </div>
                  </div>
                )}

                {/* 不評レビュー（最大3件） */}
                {negativeReviews.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                      <ThumbsDown className="h-3.5 w-3.5" />
                      <span>不評レビュー（{negativeReviews.length}件）</span>
                    </div>
                    <div className="space-y-2.5">
                      {negativeReviews.map((rev) => renderReviewCard(rev))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-[#DCE8F6] px-4 py-4 text-center text-xs text-[#6B84A0]">
                日本語の参考レビューがまだ見つかりませんでした。
              </p>
            )}
          </section>
        </div>

        {/* 固定フッターアクション */}
        {isDiscover ? (
          <div className="flex flex-col gap-2.5 border-t border-[#EDF3FA] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={handleAdd}
                disabled={Boolean(busyAction)}
                className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-5 py-2.5 text-xs font-bold text-white shadow-[0_6px_16px_-4px_rgba(111,174,246,0.6)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60 sm:w-auto sm:text-sm"
              >
                {busyAction === "add" ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0" />
                )}
                <span>やりたいに追加</span>
              </button>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <button
                  type="button"
                  onClick={() => handleDismiss("played")}
                  disabled={Boolean(busyAction)}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100/80 active:scale-[0.98] disabled:opacity-60 sm:px-4 sm:text-sm"
                >
                  {busyAction === "played" ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>もう遊んだ</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDismiss("not_interested")}
                  disabled={Boolean(busyAction)}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 active:scale-[0.98] disabled:opacity-60 sm:px-4 sm:text-sm"
                >
                  {busyAction === "not_interested" ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <EyeOff className="h-4 w-4 shrink-0" />
                  )}
                  <span>興味なし</span>
                </button>
              </div>
            </div>

            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 whitespace-nowrap py-0.5 text-xs font-medium text-[#5B7896] transition hover:text-[#2B4865] sm:rounded-full sm:border sm:border-[#DCE8F6] sm:bg-[#FAFDFE] sm:px-3.5 sm:py-2 sm:font-semibold sm:text-[#3B5B7C] sm:hover:border-[#8EC5FC] sm:hover:bg-[#EFF5FE]"
            >
              <span>Steamで詳細を見る</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col gap-2 border-t border-[#EDF3FA] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5">
            <div className="flex items-center gap-2">
              {onToggleStatus && (
                <button
                  type="button"
                  onClick={handleMoveToPlayed}
                  disabled={isMovingStatus}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-4 py-2.5 text-xs font-bold text-white shadow-[0_6px_16px_-4px_rgba(111,174,246,0.6)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60 sm:flex-none sm:px-5 sm:text-sm"
                >
                  {isMovingStatus ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>プレイ済みに移動</span>
                </button>
              )}

              {onEditGame && wishlistGame && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditGame(wishlistGame);
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCE8F6] bg-white px-4 py-2.5 text-xs font-semibold text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#EFF5FE] active:scale-[0.98] sm:text-sm"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" />
                  <span>編集</span>
                </button>
              )}
            </div>

            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 whitespace-nowrap py-0.5 text-xs font-medium text-[#5B7896] transition hover:text-[#2B4865] sm:rounded-full sm:border sm:border-[#DCE8F6] sm:bg-[#FAFDFE] sm:px-3.5 sm:py-2 sm:font-semibold sm:text-[#3B5B7C] sm:hover:border-[#8EC5FC] sm:hover:bg-[#EFF5FE]"
            >
              <span>Steamで詳細を見る</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
