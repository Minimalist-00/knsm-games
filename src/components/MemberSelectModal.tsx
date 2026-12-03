"use client";

import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import type { MemberProfile } from "@/types/game";
import { MEMBERS, getMemberColor } from "@/lib/members";

interface MemberSelectModalProps {
  isOpen: boolean;
  members: MemberProfile[];
  currentMemberId: string | null;
  canClose: boolean;
  onSelect: (memberId: string) => void;
  onClose?: () => void;
}

const MEMBER_THEME: Record<
  string,
  {
    bgGradient: string;
    borderColor: string;
    glowColor: string;
    badgeBg: string;
    labelText: string;
  }
> = {
  member_1: {
    bgGradient: "linear-gradient(145deg, #EFF6FF 0%, #DBEAFE 100%)",
    borderColor: "rgba(59, 130, 246, 0.35)",
    glowColor: "rgba(59, 130, 246, 0.32)",
    badgeBg: "#3B82F6",
    labelText: "#1D4ED8",
  },
  member_3: {
    bgGradient: "linear-gradient(145deg, #FFF7ED 0%, #FFEDD5 100%)",
    borderColor: "rgba(249, 115, 22, 0.35)",
    glowColor: "rgba(249, 115, 22, 0.32)",
    badgeBg: "#F97316",
    labelText: "#C2410C",
  },
  member_2: {
    bgGradient: "linear-gradient(145deg, #F0FDF4 0%, #DCFCE7 100%)",
    borderColor: "rgba(34, 197, 94, 0.35)",
    glowColor: "rgba(34, 197, 94, 0.32)",
    badgeBg: "#22C55E",
    labelText: "#15803D",
  },
  member_4: {
    bgGradient: "linear-gradient(145deg, #FEF2F2 0%, #FEE2E2 100%)",
    borderColor: "rgba(239, 68, 68, 0.35)",
    glowColor: "rgba(239, 68, 68, 0.32)",
    badgeBg: "#EF4444",
    labelText: "#B91C1C",
  },
};

function MemberPanelAvatar({
  member,
  color,
}: {
  member: MemberProfile;
  color: string;
}) {
  const [imgError, setImgError] = useState(false);
  const initial = (member.name || member.id).slice(0, 1);

  return (
    <div
      className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-white text-2xl font-bold shadow-md transition-transform duration-300 ease-out group-hover:scale-110 sm:h-24 sm:w-24"
      style={{
        boxShadow: `0 0 0 3px ${color}, 0 8px 20px -4px ${color}55`,
        color,
      }}
    >
      {member.avatarUrl && !imgError ? (
        <img
          src={member.avatarUrl}
          alt={member.name}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export function MemberSelectModal({
  isOpen,
  members,
  currentMemberId,
  canClose,
  onSelect,
  onClose,
}: MemberSelectModalProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;

    // iOS Safari のステータスバー＆下部アドレスバー裏の白い切れ目を防ぐため
    // theme-color と html/body 背景色を暗幕合成色（#7B8796）に一時的に合わせる
    const MODAL_BAR_COLOR = "#7B8796";
    document.body.style.overflow = "hidden";
    document.documentElement.style.backgroundColor = MODAL_BAR_COLOR;
    document.body.style.backgroundColor = MODAL_BAR_COLOR;

    let metaTheme = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]'
    );
    const createdMeta = !metaTheme;
    const prevThemeColor = metaTheme?.getAttribute("content") ?? null;
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.name = "theme-color";
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute("content", MODAL_BAR_COLOR);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        if (createdMeta) {
          metaTheme.remove();
        } else if (prevThemeColor !== null) {
          metaTheme.setAttribute("content", prevThemeColor);
        }
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !canClose || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, canClose, onClose]);

  if (!isOpen) return null;

  // KNSM順（けい → のりすけ → せろり → まつしろ）で必ず4人を並べる
  const orderedMembers: MemberProfile[] = MEMBERS.map((cfg) => {
    const found = members.find((m) => m.id === cfg.id);
    return (
      found ?? {
        id: cfg.id,
        name: cfg.name,
        color: cfg.color,
        avatarUrl: null,
        profileUrl: "",
      }
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex min-h-[100dvh] items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-select-title"
      onClick={() => {
        if (canClose && onClose) onClose();
      }}
    >
      {/* iOS Safari のアドレスバー裏・セーフエリアまで途切れずに覆う背景ぼかしレイヤー */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-[100lvh] w-screen bg-[#182B42]/55 backdrop-blur-sm"
      />
      <div
        className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-[#DCE8F6] bg-white p-5 shadow-[0_24px_60px_-12px_rgba(24,43,66,0.35)] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {canClose && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8BA4BF] transition hover:bg-[#EFF5FC] hover:text-[#2B4865]"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mb-5 text-center">
          <p className="text-xs font-bold tracking-wider text-[#69ABF5]">
            KNSM NextPlay
          </p>
          <h2
            id="member-select-title"
            className="mt-1 text-xl font-bold text-[#2B4865] sm:text-2xl"
          >
            あなたは誰？
          </h2>
          <p className="mt-1 text-xs text-[#6B84A0]">
            メンバーを選ぶと「やりたい♡投票」がすぐ使えるよ
          </p>
        </div>

        {/* 2×2 の4等分グリッド（左上:けい / 右上:のりすけ / 左下:せろり / 右下:まつしろ） */}
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
          {orderedMembers.map((member) => {
            const color = member.color || getMemberColor(member.id);
            const theme = MEMBER_THEME[member.id] ?? MEMBER_THEME.member_1;
            const isSelected = currentMemberId === member.id;
            const isHovered = hoveredId === member.id;

            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onSelect(member.id)}
                onMouseEnter={() => setHoveredId(member.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="group relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 px-3 py-5 transition-all duration-300 ease-out hover:scale-105 active:scale-95 focus:outline-none sm:py-6"
                style={{
                  background: theme.bgGradient,
                  borderColor: isSelected || isHovered ? color : theme.borderColor,
                  boxShadow:
                    isHovered || isSelected
                      ? `0 14px 28px -8px ${theme.glowColor}, 0 0 0 2px ${color}33`
                      : "0 4px 12px -4px rgba(30, 53, 80, 0.08)",
                }}
              >
                {isSelected && (
                  <span
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-xs"
                    style={{ backgroundColor: theme.badgeBg }}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                    選択中
                  </span>
                )}

                <MemberPanelAvatar member={member} color={color} />

                <span
                  className="text-base font-bold tracking-tight transition-transform duration-300 group-hover:scale-105 sm:text-lg"
                  style={{ color: theme.labelText }}
                >
                  {member.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
