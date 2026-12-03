"use client";

import { Minus, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";

export interface ReviewSummaryBadgeProps {
  reviewSummary: string | null;
  reviewPercent?: number | null;
  reviewCount?: number | null;
  variant?: "overlay" | "pill";
  className?: string;
}

type ReviewTone = "overwhelmingly_positive" | "positive" | "mixed" | "negative";

const REVIEW_TONE_MAP: Record<string, ReviewTone> = {
  圧倒的に好評: "overwhelmingly_positive",
  非常に好評: "positive",
  好評: "positive",
  やや好評: "positive",
  賛否両論: "mixed",
  やや不評: "negative",
  不評: "negative",
  非常に不評: "negative",
  圧倒的に不評: "negative",
};

const PILL_TONE_CLASS_MAP: Record<ReviewTone, string> = {
  overwhelmingly_positive:
    "border-sky-300 bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
  positive: "border-teal-200 bg-teal-50/90 text-teal-700",
  mixed: "border-amber-200 bg-amber-50 text-amber-700",
  negative: "border-rose-200 bg-rose-50 text-rose-700",
};

const OVERLAY_TONE_CLASS_MAP: Record<ReviewTone, string> = {
  overwhelmingly_positive:
    "bg-[#1E3550]/75 text-white/95 ring-1 ring-sky-300/45 backdrop-blur-xs",
  positive: "bg-[#1E3550]/70 text-white/95 backdrop-blur-xs",
  mixed: "bg-[#1E3550]/75 text-white/95 ring-1 ring-amber-300/35 backdrop-blur-xs",
  negative: "bg-[#1E3550]/75 text-white/95 ring-1 ring-rose-300/40 backdrop-blur-xs",
};

function buildReviewTooltip(
  summary: string,
  reviewPercent?: number | null,
  reviewCount?: number | null
): string {
  const hasPercent =
    typeof reviewPercent === "number" && Number.isFinite(reviewPercent);
  const hasCount =
    typeof reviewCount === "number" && Number.isFinite(reviewCount);

  if (hasPercent && hasCount) {
    return `好評率 ${reviewPercent}%（${reviewCount.toLocaleString("ja-JP")}件のレビュー）`;
  }
  if (hasPercent) {
    return `好評率 ${reviewPercent}%`;
  }
  if (hasCount) {
    return `${summary}（${reviewCount.toLocaleString("ja-JP")}件のレビュー）`;
  }
  return summary;
}

function renderToneIcon(tone: ReviewTone, variant: "overlay" | "pill") {
  const iconClass =
    variant === "overlay"
      ? tone === "mixed"
        ? "h-2.5 w-2.5 shrink-0 text-amber-300"
        : tone === "negative"
          ? "h-2.5 w-2.5 shrink-0 text-rose-300"
          : "h-2.5 w-2.5 shrink-0 text-sky-300"
      : "h-3 w-3 shrink-0";

  switch (tone) {
    case "overwhelmingly_positive":
      return <Sparkles className={iconClass} aria-hidden="true" />;
    case "positive":
      return <ThumbsUp className={iconClass} aria-hidden="true" />;
    case "mixed":
      return <Minus className={iconClass} aria-hidden="true" />;
    case "negative":
      return <ThumbsDown className={iconClass} aria-hidden="true" />;
  }
}

export function ReviewSummaryBadge({
  reviewSummary,
  reviewPercent,
  reviewCount,
  variant = "overlay",
  className = "",
}: ReviewSummaryBadgeProps) {
  const normalized = reviewSummary?.trim() ?? "";
  if (!normalized) return null;

  const tone = REVIEW_TONE_MAP[normalized];
  if (!tone) return null;

  const tooltip = buildReviewTooltip(normalized, reviewPercent, reviewCount);
  const styleClass =
    variant === "overlay"
      ? `px-2 py-0.5 text-[10px] font-medium leading-tight ${OVERLAY_TONE_CLASS_MAP[tone]}`
      : `border px-2 py-0.5 text-[10px] font-medium leading-tight sm:text-[11px] ${PILL_TONE_CLASS_MAP[tone]}`;

  return (
    <span
      title={tooltip}
      aria-label={`${normalized}${tooltip !== normalized ? ` ${tooltip}` : ""}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full ${styleClass} ${className}`.trim()}
    >
      {renderToneIcon(tone, variant)}
      <span>{normalized}</span>
    </span>
  );
}
