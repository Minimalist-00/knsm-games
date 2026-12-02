"use client";

import { useState } from "react";
import type { MemberProfile } from "@/types/game";

interface MemberAvatarProps {
  member: MemberProfile;
  size?: "xs" | "sm" | "md";
  active: boolean;
  onClick?: () => void;
  title?: string;
  readOnly?: boolean;
}

export function MemberAvatar({
  member,
  size = "sm",
  active,
  onClick,
  title,
  readOnly = false,
}: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const sizeClass =
    size === "md"
      ? "h-8 w-8 text-[11px]"
      : size === "xs"
      ? "h-5 w-5 text-[9px]"
      : "h-7 w-7 text-[10px]";

  const stateClass = active
    ? "opacity-100 grayscale-0 ring-2 ring-[#7CB9F7] shadow-2xs"
    : "opacity-30 grayscale ring-1 ring-[#D4E2F2] hover:opacity-65";

  const initial = (member.name || member.id).slice(0, 1).toUpperCase();

  const inner =
    member.avatarUrl && !imgError ? (
      <img
        src={member.avatarUrl}
        alt={member.name}
        onError={() => setImgError(true)}
        className="h-full w-full object-cover"
        loading="lazy"
      />
    ) : (
      <span>{initial}</span>
    );

  if (readOnly || !onClick) {
    return (
      <span
        title={title ?? member.name}
        aria-label={title ?? member.name}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] font-bold text-[#3B5B7C] ${sizeClass} ${
          active
            ? "opacity-100 ring-1.5 ring-[#8EC5FC]"
            : "opacity-30 grayscale ring-1 ring-[#D4E2F2]"
        }`}
      >
        {inner}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? member.name}
      aria-label={title ?? member.name}
      aria-pressed={active}
      className={`relative inline-flex shrink-0 touch-manipulation select-none items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] font-bold text-[#3B5B7C] transition-all duration-150 active:scale-90 ${sizeClass} ${stateClass}`}
    >
      {inner}
    </button>
  );
}
