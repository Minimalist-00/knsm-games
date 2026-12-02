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
import type { GameItem } from "@/types/game";

interface EditGameModalProps {
  game: GameItem | null;
  onClose: () => void;
  onSave: (
    id: number,
    memo: string,
    maxPlayers: number | null
  ) => Promise<void>;
}

export function EditGameModal({ game, onClose, onSave }: EditGameModalProps) {
  const [memo, setMemo] = useState("");
  const [maxPlayers, setMaxPlayers] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (game) {
      setMemo(game.memo);
      setMaxPlayers(game.maxPlayers ?? null);
    }
  }, [game]);

  if (!game) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave(game.id, memo, maxPlayers);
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
              メモ・最大人数を編集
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

          <div className="space-y-1.5">
            <label
              htmlFor="edit-memo"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6887]"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#7CB9F7]" />
              一言メモ
            </label>
            <textarea
              id="edit-memo"
              rows={3}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="セール待ち、週末に4人でやりたい、など"
              className="w-full rounded-2xl border border-[#D8E6F6] bg-[#FAFDFE] p-3.5 text-sm text-[#2B4865] placeholder:text-[#96ADC6] focus:border-[#7CB9F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7CB9F7]/25"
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
