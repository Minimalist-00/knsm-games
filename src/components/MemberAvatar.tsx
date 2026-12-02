"use client";

import { useState } from "react";
import type { MemberProfile } from "@/types/game";

interface MemberAvatarProps {
  member: MemberProfile;
  size?: "sm" | "md";
  active: boolean;
  onClick?: () => void;
  title?: string;
}

export function MemberAvatar({
  member,
  size = "sm",
  active,
  onClick,
  title,
}: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const sizeClass =
    size === "md" ? "h-7 w-7 text-[11px]" : "h-6 w-6 text-[10px]";

  const stateClass = active
    ? "opacity-100 grayscale-0 ring-2 ring-[#7CB9F7] shadow-2xs"
    : "opacity-30 grayscale ring-1 ring-[#D4E2F2] hover:opacity-65";

  const initial = (member.name || member.id).slice(0, 1).toUpperCase();

  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? member.name}
      aria-label={title ?? member.name}
      aria-pressed={active}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] font-bold text-[#3B5B7C] transition-all duration-150 active:scale-90 ${sizeClass} ${stateClass}`}
    >
      {member.avatarUrl && !imgError ? (
        <img
          src={member.avatarUrl}
          alt={member.name}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span>{initial}</span>
      )}
    </button>
  );
}
