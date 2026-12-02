"use client";

import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import type { ToastMessage } from "@/types/game";

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const styles =
          toast.type === "success"
            ? "border-emerald-200 bg-white text-stone-800"
            : toast.type === "error"
            ? "border-rose-200 bg-white text-stone-800"
            : "border-amber-200 bg-white text-stone-800";

        const Icon =
          toast.type === "success"
            ? CheckCircle2
            : toast.type === "error"
            ? AlertCircle
            : Info;

        const iconColor =
          toast.type === "success"
            ? "text-emerald-600"
            : toast.type === "error"
            ? "text-rose-600"
            : "text-amber-600";

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-lg shadow-stone-900/5 transition-all ${styles}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <p className="flex-1 text-sm leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
              aria-label="閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
