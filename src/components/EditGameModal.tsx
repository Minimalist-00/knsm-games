"use client";

import { useState, useEffect } from "react";
import {
  X,
  Loader2,
  MessageSquareText,
  Trash2,
  Users,
  Minus,
  Plus,
} from "lucide-react";
import type { GameItem, MemberProfile } from "@/types/game";
import {
  ALL_MEMBER_IDS,
  MEMBERS,
  getMemberCommentStyle,
} from "@/lib/members";
import { MemberAvatar } from "./MemberAvatar";

interface EditGameModalProps {
  game: GameItem | null;
  members: MemberProfile[];
  currentMemberId: string | null;
  onClose: () => void;
  onSave: (
    id: number,
    memo: string,
    maxPlayers: number | null,
    memberIds: string[]
  ) => Promise<void>;
}

export function EditGameModal({
  game,
  members,
  currentMemberId,
  onClose,
  onSave,
}: EditGameModalProps) {
  const [memo, setMemo] = useState("");
  const [maxPlayers, setMaxPlayers] = useState<number | null>(null);
  const [memberIds, setMemberIds] = useState<string[]>([...ALL_MEMBER_IDS]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (game) {
      const myMemo = currentMemberId
        ? game.memberMemos?.[currentMemberId] ?? ""
        : game.memo;
      setMemo(myMemo);
      setMaxPlayers(game.maxPlayers ?? null);
      setMemberIds(game.memberIds ?? [...ALL_MEMBER_IDS]);
    }
  }, [game, currentMemberId]);

  if (!game) return null;

  const currentMemberCfg = currentMemberId
    ? MEMBERS.find((m) => m.id === currentMemberId) ?? null
    : null;
  const currentMemberProfile = currentMemberId
    ? members.find((m) => m.id === currentMemberId) ?? null
    : null;
  const myCommentStyle = currentMemberId
    ? getMemberCommentStyle(currentMemberId)
    : null;

  const otherComments = MEMBERS.filter((cfg) => cfg.id !== currentMemberId)
    .map((cfg) => {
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
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  const toggleMember = (id: string) => {
    setMemberIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSave(game.id, memo, maxPlayers, memberIds);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3550]/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#E2ECF7] bg-white p-6 shadow-[0_20px_48px_-12px_rgba(60,105,160,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3
              id="edit-modal-title"
              className="text-base font-bold text-[#2B4865]"
            >
              ゲーム情報を編集
            </h3>
            <p className="mt-0.5 text-xs text-[#6B84A0]">{game.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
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

          {/* 最大プレイ人数 */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]">
              <Users className="h-3.5 w-3.5 text-[#7CB9F7]" />
              最大プレイ人数
            </label>
            <div className="flex items-center gap-2">
              <div className="inline-flex h-10 items-center rounded-2xl border border-[#D8E6F6] bg-[#FAFDFE] px-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMaxPlayers((prev) =>
                      prev === null ? null : prev <= 1 ? null : prev - 1
                    )
                  }
                  disabled={maxPlayers === null}
                  aria-label="最大人数を減らす"
                  className="flex h-7 w-7 items-center justify-center rounded-xl text-[#4A6887] transition hover:bg-[#EAF3FE] disabled:opacity-30"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[72px] text-center text-sm font-semibold text-[#2B4865]">
                  {maxPlayers === null ? "未設定" : `${maxPlayers}人`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMaxPlayers((prev) =>
                      prev === null ? 4 : Math.min(16, prev + 1)
                    )
                  }
                  disabled={maxPlayers !== null && maxPlayers >= 16}
                  aria-label="最大人数を増やす"
                  className="flex h-7 w-7 items-center justify-center rounded-xl text-[#4A6887] transition hover:bg-[#EAF3FE] disabled:opacity-30"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              {maxPlayers !== null && (
                <button
                  type="button"
                  onClick={() => setMaxPlayers(null)}
                  className="text-xs font-medium text-[#6B84A0] underline underline-offset-2 hover:text-[#2B4865]"
                >
                  未設定に戻す
                </button>
              )}
            </div>
          </div>

          {/* 他メンバーのコメント（読み取り専用） */}
          {otherComments.length > 0 && (
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]">
                <MessageSquareText className="h-3.5 w-3.5 text-[#7CB9F7]" />
                みんなのコメント
              </span>
              <div className="space-y-1.5">
                {otherComments.map((entry) => (
                  <div
                    key={entry.memberId}
                    className="flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs leading-relaxed"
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
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 text-[11px] font-bold opacity-80">
                        {entry.name}
                      </span>
                      <span className="break-all [line-break:anywhere]">
                        {entry.text}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 自分の一言メモ */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-memo"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]"
            >
              {currentMemberCfg && myCommentStyle ? (
                <>
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-[9px] font-bold"
                    style={{
                      boxShadow: `0 0 0 1.5px ${myCommentStyle.ring}`,
                      color: myCommentStyle.ring,
                    }}
                  >
                    {currentMemberProfile?.avatarUrl ? (
                      <img
                        src={currentMemberProfile.avatarUrl}
                        alt={currentMemberCfg.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{currentMemberCfg.name.slice(0, 1)}</span>
                    )}
                  </span>
                  <span>{currentMemberCfg.name}の一言メモ</span>
                </>
              ) : (
                <>
                  <MessageSquareText className="h-3.5 w-3.5 text-[#7CB9F7]" />
                  <span>一言メモ</span>
                </>
              )}
            </label>
            <textarea
              id="edit-memo"
              rows={3}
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
              placeholder="セール待ち、週末に4人でやりたい、など（空にすると自分のメモを削除）"
              className="w-full rounded-2xl border p-3.5 text-base placeholder:text-[#96ADC6] focus:bg-white focus:outline-none focus:ring-2 sm:text-sm"
              style={
                myCommentStyle
                  ? {
                      backgroundColor: myCommentStyle.bg,
                      borderColor: myCommentStyle.border,
                      color: myCommentStyle.text,
                    }
                  : {
                      backgroundColor: "#FAFDFE",
                      borderColor: "#D8E6F6",
                      color: "#2B4865",
                    }
              }
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-full border border-[#DCE8F6] bg-white px-4 text-xs font-semibold text-[#5B7896] hover:bg-[#F3F8FE]"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#8BC4FC] to-[#6FAEF6] px-5 text-xs font-semibold text-white shadow-[0_4px_12px_-2px_rgba(111,174,246,0.55)] transition hover:from-[#79B9FB] hover:to-[#5EA2F3] active:scale-[0.98] disabled:from-[#C7DCF2] disabled:to-[#C7DCF2]"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              保存する
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteConfirmModalProps {
  game: GameItem | null;
  onClose: () => void;
  onConfirm: (game: GameItem) => Promise<void>;
}

export function DeleteConfirmModal({
  game,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!game) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirm(game);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3550]/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-[#E2ECF7] bg-white p-6 shadow-[0_20px_48px_-12px_rgba(60,105,160,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
            <Trash2 className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="delete-modal-title"
              className="text-base font-bold text-[#2B4865]"
            >
              ゲームを削除しますか？
            </h3>
            <p className="text-xs leading-relaxed text-[#6B84A0]">
              「{game.title}」をリストから削除します。この操作は取り消せません。
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-full border border-[#DCE8F6] bg-white px-4 text-xs font-semibold text-[#5B7896] hover:bg-[#F3F8FE]"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-500 px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-600 active:scale-[0.98] disabled:bg-rose-200"
          >
            {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            削除する
          </button>
        </div>
      </div>
    </div>
  );
}
