"use client";

import { useState, useEffect } from "react";
import { X, Loader2, Users, StickyNote, Trash2 } from "lucide-react";
import type { GameItem } from "@/types/game";

interface EditGameModalProps {
  game: GameItem | null;
  onClose: () => void;
  onSave: (id: number, memo: string, playerCount: string) => Promise<void>;
}

export function EditGameModal({ game, onClose, onSave }: EditGameModalProps) {
  const [memo, setMemo] = useState("");
  const [playerCount, setPlayerCount] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (game) {
      setMemo(game.memo);
      setPlayerCount(game.playerCount);
    }
  }, [game]);

  if (!game) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave(game.id, memo, playerCount);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3
              id="edit-modal-title"
              className="text-base font-bold text-stone-800"
            >
              メモ・プレイ人数を編集
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">{game.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="edit-player-count"
              className="flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <Users className="h-3.5 w-3.5 text-stone-400" />
              プレイ人数
            </label>
            <input
              id="edit-player-count"
              type="text"
              value={playerCount}
              onChange={(e) => setPlayerCount(e.target.value)}
              placeholder="例: 1〜4人"
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-memo"
              className="flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <StickyNote className="h-3.5 w-3.5 text-stone-400" />
              一言メモ
            </label>
            <textarea
              id="edit-memo"
              rows={3}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="セール待ち、週末に4人でやりたい、など"
              className="w-full rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-700 active:scale-[0.98] disabled:bg-stone-300"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <Trash2 className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="delete-modal-title"
              className="text-base font-bold text-stone-800"
            >
              ゲームを削除しますか？
            </h3>
            <p className="text-xs leading-relaxed text-stone-500">
              「{game.title}」をリストから削除します。この操作は取り消せません。
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 active:scale-[0.98] disabled:bg-stone-300"
          >
            {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            削除する
          </button>
        </div>
      </div>
    </div>
  );
}
