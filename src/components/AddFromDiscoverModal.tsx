"use client";

import { useEffect, useState } from "react";
import {
  X,
  Loader2,
  MessageSquareText,
  Users,
  Plus,
} from "lucide-react";
import type { MemberProfile, RecommendationItem } from "@/types/game";
import { ALL_MEMBER_IDS } from "@/lib/members";
import { MemberAvatar } from "./MemberAvatar";

interface AddFromDiscoverModalProps {
  item: RecommendationItem | null;
  members: MemberProfile[];
  onClose: () => void;
  onConfirm: (
    item: RecommendationItem,
    memo: string,
    memberIds: string[]
  ) => Promise<void>;
}

export function AddFromDiscoverModal({
  item,
  members,
  onClose,
  onConfirm,
}: AddFromDiscoverModalProps) {
  const [memo, setMemo] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([...ALL_MEMBER_IDS]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (item) {
      setMemo("");
      setMemberIds([...ALL_MEMBER_IDS]);
    }
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [item, isSubmitting, onClose]);

  if (!item) return null;

  const toggleMember = (id: string) => {
    setMemberIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((m) => m !== id);
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm(item, memo.trim(), memberIds);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3550]/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-discover-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#E2ECF7] bg-white p-6 shadow-[0_20px_48px_-12px_rgba(60,105,160,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3
              id="add-discover-modal-title"
              className="text-base font-bold text-[#2B4865]"
            >
              ゲーム情報を入力
            </h3>
            <p className="mt-0.5 text-xs text-[#6B84A0]">{item.title}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            className="rounded-full p-1 text-[#8BA4BF] hover:bg-[#EFF5FC] hover:text-[#2B4865]"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 参加メンバー */}
          {members.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]">
                  <Users className="h-3.5 w-3.5 text-[#7CB9F7]" />
                  参加メンバー
                </span>
                {memberIds.length < ALL_MEMBER_IDS.length && (
                  <button
                    type="button"
                    onClick={() => setMemberIds([...ALL_MEMBER_IDS])}
                    className="text-[11px] font-medium text-[#4A89D1] hover:text-[#2B5D95]"
                  >
                    全員ONにする
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D8E6F6] bg-[#FAFDFE] p-2.5">
                {members.map((member) => {
                  const active = memberIds.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleMember(member.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium transition ${
                        active
                          ? "border-[#8EC5FC] bg-[#EAF3FE] text-[#2B4865]"
                          : "border-[#E2ECF7] bg-white text-[#90A6BF]"
                      }`}
                    >
                      <MemberAvatar
                        member={member}
                        size="xs"
                        active={active}
                        readOnly
                      />
                      <span>{member.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 一言メモ */}
          <div className="space-y-1.5">
            <label
              htmlFor="add-discover-memo"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#7CB9F7]" />
              一言メモ
            </label>
            <textarea
              id="add-discover-memo"
              rows={3}
              autoFocus
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              onKeyDown={(e) => {
                if (
                  (e.ctrlKey || e.metaKey) &&
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="セール待ち、週末に4人でやりたい、など（空欄のままでも追加できます）"
              className="w-full rounded-2xl border border-[#D8E6F6] bg-[#FAFDFE] p-3.5 text-base text-[#2B4865] placeholder:text-[#96ADC6] focus:border-[#7CB9F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7CB9F7]/25 sm:text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-full border border-[#DCE8F6] bg-white px-4 py-2 text-xs font-semibold text-[#5B7896] transition hover:bg-[#F3F8FE] disabled:opacity-60"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-5 py-2 text-xs font-bold text-white shadow-[0_6px_16px_-4px_rgba(111,174,246,0.6)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>やりたいに追加</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
