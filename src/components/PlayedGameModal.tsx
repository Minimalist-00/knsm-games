"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type TouchEvent,
} from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Trash2,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import type {
  GameItem,
  GamePlaytimesResponse,
  GameScreenshotItem,
  GameTier,
  MemberProfile,
  MemberTierInfo,
} from "@/types/game";
import {
  ALL_MEMBER_IDS,
  MEMBERS,
  getMemberCommentStyle,
} from "@/lib/members";
import {
  TIER_DISPLAY_META,
  TIER_ORDER,
  TIER_SCORE_MAP,
  calculateAverageTierSummary,
  tierToScore,
} from "@/lib/tier";
import { MemberAvatar } from "./MemberAvatar";

export interface PlayedGameModalProps {
  game: GameItem | null;
  members: MemberProfile[];
  currentMemberId: string | null;
  onClose: () => void;
  onTierUpdated?: (
    gameId: number,
    memberId: string,
    tier: GameTier | null
  ) => void;
  onEdit?: (game: GameItem) => void;
  onNotify?: (type: "success" | "error" | "info", message: string) => void;
}

const MAX_UPLOAD_EDGE = 1280;
const MAX_UPLOAD_BYTES = 1_048_576; // 1MB

function getBase64ByteLength(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] ?? "";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`「${file.name}」は画像ファイルではありません`);
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error(`「${file.name}」の読み込みに失敗しました`));
      element.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (naturalWidth <= 0 || naturalHeight <= 0) {
      throw new Error(`「${file.name}」の画像サイズを取得できませんでした`);
    }

    const maxEdge = Math.max(naturalWidth, naturalHeight);
    const scale = maxEdge > MAX_UPLOAD_EDGE ? MAX_UPLOAD_EDGE / maxEdge : 1;
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("画像の変換コンテキストを初期化できませんでした");
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let dataUrl = canvas.toDataURL("image/webp", 0.8);
    const mimeType = dataUrl.startsWith("data:image/webp;")
      ? "image/webp"
      : "image/jpeg";

    if (mimeType === "image/jpeg") {
      dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    }

    for (const quality of [0.6, 0.45, 0.3]) {
      if (getBase64ByteLength(dataUrl) <= MAX_UPLOAD_BYTES) break;
      dataUrl = canvas.toDataURL(mimeType, quality);
    }

    if (getBase64ByteLength(dataUrl) > MAX_UPLOAD_BYTES) {
      throw new Error(
        `「${file.name}」は圧縮後も1MBを超えるためアップロードできません`
      );
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatPlaytime(minutes: number | null): string {
  if (minutes === null) return "非公開 / 未取得";
  if (minutes === 0) return "0分";
  if (minutes < 60) return `${minutes}分`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hours}時間${rem}分` : `${hours}時間`;
}

function buildDefaultMemberTiers(
  existing?: MemberTierInfo[]
): MemberTierInfo[] {
  const map = new Map(existing?.map((t) => [t.memberId, t]));
  return MEMBERS.map((cfg) => {
    const hit = map.get(cfg.id);
    if (hit) return hit;
    return {
      memberId: cfg.id,
      tier: null,
      tierOrder: 0,
      score: null,
    };
  });
}

function ColoredAvatar({
  member,
  size = "sm",
}: {
  member: MemberProfile;
  size?: "xs" | "sm" | "md";
}) {
  const [imgError, setImgError] = useState(false);

  const sizeClass =
    size === "md"
      ? "h-8 w-8 text-xs"
      : size === "xs"
      ? "h-5 w-5 text-[9px]"
      : "h-7 w-7 text-[10px]";

  const initial = (member.name || member.id).slice(0, 1).toUpperCase();

  return (
    <span
      title={member.name}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#EFF5FC] font-bold text-[#2B4865] ${sizeClass}`}
      style={{
        boxShadow: `0 0 0 2px ${member.color}`,
      }}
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
    </span>
  );
}

export function PlayedGameModal({
  game,
  members,
  currentMemberId,
  onClose,
  onTierUpdated,
  onEdit,
  onNotify,
}: PlayedGameModalProps) {
  // スクリーンショット状態
  const [screenshots, setScreenshots] = useState<GameScreenshotItem[]>([]);
  const [isLoadingScreenshots, setIsLoadingScreenshots] = useState(false);
  const [screenshotsError, setScreenshotsError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // プレイ時間状態
  const [playtimesData, setPlaytimesData] =
    useState<GamePlaytimesResponse | null>(null);
  const [isLoadingPlaytimes, setIsLoadingPlaytimes] = useState(false);
  const [isRefreshingPlaytimes, setIsRefreshingPlaytimes] = useState(false);
  const [playtimesError, setPlaytimesError] = useState<string | null>(null);

  // メンバー別Tier状態
  const [localMemberTiers, setLocalMemberTiers] = useState<MemberTierInfo[]>(
    []
  );
  const [isSavingTier, setIsSavingTier] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const gameId = game?.id ?? null;
  const currentGameIdRef = useRef<number | null>(gameId);
  currentGameIdRef.current = gameId;

  // ゲーム切り替え時に非同期操作中フラグ等をリセット
  useEffect(() => {
    currentGameIdRef.current = gameId;
    setIsUploading(false);
    setDeletingId(null);
    setIsSavingTier(false);
    setIsRefreshingPlaytimes(false);
    setIsDragOver(false);
  }, [gameId]);

  // game prop の変更に合わせてローカルTierを同期
  useEffect(() => {
    if (!game) {
      setLocalMemberTiers([]);
      return;
    }
    setLocalMemberTiers(buildDefaultMemberTiers(game.memberTiers));
  }, [game?.id, game?.memberTiers]);

  // スクリーンショット取得
  useEffect(() => {
    if (!gameId) {
      setScreenshots([]);
      setScreenshotsError(null);
      setActiveIndex(0);
      setLightboxIndex(null);
      return;
    }

    let cancelled = false;
    setIsLoadingScreenshots(true);
    setScreenshotsError(null);
    setScreenshots([]);
    setActiveIndex(0);
    setLightboxIndex(null);

    fetch(`/api/games/${gameId}/screenshots`)
      .then(async (res) => {
        if (!res.ok) throw new Error("スクリーンショットの取得に失敗しました");
        return (await res.json()) as { screenshots: GameScreenshotItem[] };
      })
      .then((data) => {
        if (cancelled) return;
        setScreenshots(data.screenshots ?? []);
        setActiveIndex(0);
      })
      .catch((err) => {
        if (cancelled) return;
        setScreenshotsError(
          err instanceof Error
            ? err.message
            : "スクリーンショットの取得に失敗しました"
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingScreenshots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId]);

  // プレイ時間取得
  useEffect(() => {
    if (!gameId) {
      setPlaytimesData(null);
      setPlaytimesError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingPlaytimes(true);
    setPlaytimesError(null);
    setPlaytimesData(null);

    fetch(`/api/games/${gameId}/playtimes`)
      .then(async (res) => {
        if (!res.ok) throw new Error("プレイ時間の取得に失敗しました");
        return (await res.json()) as GamePlaytimesResponse;
      })
      .then((data) => {
        if (cancelled) return;
        setPlaytimesData(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setPlaytimesError(
          err instanceof Error ? err.message : "プレイ時間の取得に失敗しました"
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPlaytimes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId]);

  // ESCキー制御（Lightboxが開いている場合はLightboxを先に閉じる）
  useEffect(() => {
    if (!game) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxIndex !== null) {
          e.stopPropagation();
          setLightboxIndex(null);
          return;
        }
        onClose();
        return;
      }

      if (lightboxIndex !== null && screenshots.length > 1) {
        if (e.key === "ArrowLeft") {
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + screenshots.length) % screenshots.length
          );
        } else if (e.key === "ArrowRight") {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % screenshots.length
          );
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [game, lightboxIndex, screenshots.length, onClose]);

  const memberProfileMap = useMemo(() => {
    const map = new Map<string, MemberProfile>();
    for (const cfg of MEMBERS) {
      const found = members.find((m) => m.id === cfg.id);
      map.set(
        cfg.id,
        found ?? {
          id: cfg.id,
          name: cfg.name,
          color: cfg.color,
          steamId64: cfg.steamId64,
          avatarUrl: null,
          profileUrl: "",
        }
      );
    }
    return map;
  }, [members]);

  const effectiveMemberIds = useMemo(() => {
    if (!game) return [...ALL_MEMBER_IDS];
    const valid = game.memberIds.filter((id) => ALL_MEMBER_IDS.includes(id));
    return valid.length > 0 ? valid : [...ALL_MEMBER_IDS];
  }, [game]);

  const participatingMembers = useMemo(
    () =>
      MEMBERS.filter((cfg) => effectiveMemberIds.includes(cfg.id)).map(
        (cfg) => memberProfileMap.get(cfg.id)!
      ),
    [effectiveMemberIds, memberProfileMap]
  );

  const tierSummary = useMemo(
    () => calculateAverageTierSummary(localMemberTiers, effectiveMemberIds),
    [localMemberTiers, effectiveMemberIds]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!game || isUploading) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const targetGameId = game.id;
      setIsUploading(true);
      let uploadedCount = 0;

      try {
        for (const file of files) {
          if (currentGameIdRef.current !== targetGameId) return;
          try {
            const imageData = await compressImageFile(file);
            if (currentGameIdRef.current !== targetGameId) return;

            const res = await fetch(`/api/games/${targetGameId}/screenshots`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                imageData,
                uploadedBy: currentMemberId,
              }),
            });
            if (currentGameIdRef.current !== targetGameId) return;

            if (!res.ok) {
              const errBody = (await res.json().catch(() => null)) as {
                error?: string;
              } | null;
              if (currentGameIdRef.current !== targetGameId) return;
              throw new Error(
                errBody?.error || "スクリーンショットの保存に失敗しました"
              );
            }

            const data = (await res.json()) as {
              screenshot: GameScreenshotItem;
            };
            if (currentGameIdRef.current !== targetGameId) return;

            setScreenshots((prev) => [data.screenshot, ...prev]);
            setActiveIndex(0);
            uploadedCount += 1;
          } catch (err) {
            if (currentGameIdRef.current !== targetGameId) return;
            onNotify?.(
              "error",
              err instanceof Error
                ? err.message
                : "スクリーンショットのアップロードに失敗しました"
            );
          }
        }

        if (uploadedCount > 0 && currentGameIdRef.current === targetGameId) {
          onNotify?.(
            "success",
            uploadedCount === 1
              ? "スクリーンショットを追加しました"
              : `${uploadedCount}枚のスクリーンショットを追加しました`
          );
        }
      } finally {
        if (currentGameIdRef.current === targetGameId) {
          setIsUploading(false);
        }
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [game, isUploading, currentMemberId, onNotify]
  );

  const handleDeleteScreenshot = useCallback(
    async (screenshotId: number) => {
      if (!game || deletingId !== null) return;
      const targetGameId = game.id;
      setDeletingId(screenshotId);

      try {
        const res = await fetch(
          `/api/games/${targetGameId}/screenshots/${screenshotId}`,
          { method: "DELETE" }
        );
        if (currentGameIdRef.current !== targetGameId) return;

        if (!res.ok) {
          throw new Error("スクリーンショットの削除に失敗しました");
        }

        setScreenshots((prev) => {
          const next = prev.filter((item) => item.id !== screenshotId);
          setActiveIndex((curr) => {
            if (next.length === 0) return 0;
            return Math.min(curr, next.length - 1);
          });
          setLightboxIndex((curr) => {
            if (curr === null) return null;
            if (next.length === 0) return null;
            return Math.min(curr, next.length - 1);
          });
          return next;
        });
        onNotify?.("success", "スクリーンショットを削除しました");
      } catch (err) {
        if (currentGameIdRef.current !== targetGameId) return;
        onNotify?.(
          "error",
          err instanceof Error
            ? err.message
            : "スクリーンショットの削除に失敗しました"
        );
      } finally {
        if (currentGameIdRef.current === targetGameId) {
          setDeletingId(null);
        }
      }
    },
    [game, deletingId, onNotify]
  );

  const handleRefreshPlaytimes = useCallback(async () => {
    if (!game || isRefreshingPlaytimes) return;
    const targetGameId = game.id;
    setIsRefreshingPlaytimes(true);
    setPlaytimesError(null);

    try {
      const res = await fetch(`/api/games/${targetGameId}/playtimes?refresh=1`);
      if (currentGameIdRef.current !== targetGameId) return;
      if (!res.ok) throw new Error("プレイ時間の再取得に失敗しました");

      const data = (await res.json()) as GamePlaytimesResponse;
      if (currentGameIdRef.current !== targetGameId) return;

      setPlaytimesData(data);
      onNotify?.("info", "Steamプレイ時間を更新しました");
    } catch (err) {
      if (currentGameIdRef.current !== targetGameId) return;
      const msg =
        err instanceof Error ? err.message : "プレイ時間の再取得に失敗しました";
      setPlaytimesError(msg);
      onNotify?.("error", msg);
    } finally {
      if (currentGameIdRef.current === targetGameId) {
        setIsRefreshingPlaytimes(false);
      }
    }
  }, [game, isRefreshingPlaytimes, onNotify]);

  const handleSelectMyTier = useCallback(
    async (clickedTier: GameTier) => {
      if (!game || !currentMemberId || isSavingTier) return;
      if (!effectiveMemberIds.includes(currentMemberId)) return;

      const targetGameId = game.id;
      const currentEntry = localMemberTiers.find(
        (t) => t.memberId === currentMemberId
      );
      const nextTier: GameTier | null =
        currentEntry?.tier === clickedTier ? null : clickedTier;
      const existingTierOrder = currentEntry?.tierOrder ?? 0;

      const previousTiers = localMemberTiers;
      const updatedTiers = buildDefaultMemberTiers(localMemberTiers).map((t) =>
        t.memberId === currentMemberId
          ? {
              ...t,
              tier: nextTier,
              tierOrder: existingTierOrder,
              score: tierToScore(nextTier),
            }
          : t
      );

      setLocalMemberTiers(updatedTiers);
      setIsSavingTier(true);

      try {
        const res = await fetch("/api/games/tier-order", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: currentMemberId,
            items: [
              {
                gameId: targetGameId,
                tier: nextTier,
                tier_order: existingTierOrder,
              },
            ],
          }),
        });
        if (currentGameIdRef.current !== targetGameId) return;

        if (!res.ok) {
          throw new Error("Tier評価の保存に失敗しました");
        }

        onTierUpdated?.(targetGameId, currentMemberId, nextTier);
        onNotify?.(
          "success",
          nextTier
            ? `評価を「${TIER_DISPLAY_META[nextTier].label}」に更新しました`
            : "評価を解除しました"
        );
      } catch (err) {
        if (currentGameIdRef.current !== targetGameId) return;
        setLocalMemberTiers(previousTiers);
        onNotify?.(
          "error",
          err instanceof Error ? err.message : "Tier評価の保存に失敗しました"
        );
      } finally {
        if (currentGameIdRef.current === targetGameId) {
          setIsSavingTier(false);
        }
      }
    },
    [
      game,
      currentMemberId,
      isSavingTier,
      effectiveMemberIds,
      localMemberTiers,
      onTierUpdated,
      onNotify,
    ]
  );

  if (!game) return null;

  const safeActiveIndex =
    screenshots.length > 0 ? Math.min(activeIndex, screenshots.length - 1) : 0;
  const activeScreenshot = screenshots[safeActiveIndex] ?? null;

  const isCurrentMemberParticipating = Boolean(
    currentMemberId && effectiveMemberIds.includes(currentMemberId)
  );
  const currentMemberEntry = currentMemberId
    ? localMemberTiers.find((t) => t.memberId === currentMemberId)
    : null;
  const currentMemberProfile = currentMemberId
    ? memberProfileMap.get(currentMemberId) ?? null
    : null;

  // メモ一覧（メンバー別 + レガシー memo）
  const memoEntries = MEMBERS.map((cfg) => {
    const text = (game.memberMemos?.[cfg.id] ?? "").trim();
    if (!text) return null;
    const profile = memberProfileMap.get(cfg.id);
    return {
      memberId: cfg.id,
      name: profile?.name ?? cfg.name,
      avatarUrl: profile?.avatarUrl ?? null,
      text,
      style: getMemberCommentStyle(cfg.id),
    };
  }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const legacyMemo = game.memo?.trim() ?? "";

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || screenshots.length <= 1) return;

    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + screenshots.length) % screenshots.length
        );
      } else {
        setActiveIndex((prev) => (prev + 1) % screenshots.length);
      }
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const allPlaytimesNull =
    participatingMembers.length > 0 &&
    participatingMembers.every((m) => {
      const hit = playtimesData?.playtimes.find((p) => p.memberId === m.id);
      return !hit || hit.playtimeMinutes === null;
    });

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E3550]/45 backdrop-blur-xs sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="played-modal-title"
        onClick={onClose}
      >
        <div
          className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#DCE8F6] bg-white shadow-[0_24px_60px_-12px_rgba(30,53,80,0.38)] sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-3xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 1. ヘッダー */}
          <div className="flex items-start justify-between gap-3 border-b border-[#EDF3FA] px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <img
                src={game.headerImage}
                alt={game.title}
                className="h-14 w-24 shrink-0 rounded-xl border border-[#DCE8F6] bg-[#EAF1FA] object-cover sm:h-16 sm:w-28"
              />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#3A5A7C] px-2 py-0.5 text-[10px] font-bold text-white">
                    プレイ済み
                  </span>
                  <div className="flex items-center gap-1">
                    {participatingMembers.map((member) => (
                      <MemberAvatar
                        key={member.id}
                        member={member}
                        size="xs"
                        active={true}
                        readOnly
                        title={`参加: ${member.name}`}
                      />
                    ))}
                  </div>
                  <a
                    href={game.storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B84A0] transition hover:text-[#2B4865]"
                  >
                    <span>Steamで見る ↗</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>

                <h2
                  id="played-modal-title"
                  className="line-clamp-2 text-base font-bold leading-snug text-[#2B4865] sm:text-xl"
                >
                  {game.title}
                </h2>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(game)}
                  aria-label="ゲーム情報を編集"
                  title="編集"
                  className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#EFF5FE]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">編集</span>
                </button>
              )}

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
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {/* 一言メモ帯（存在する場合、または未設定メッセージ） */}
            {(memoEntries.length > 0 || legacyMemo) && (
              <div className="rounded-2xl border border-[#DCE8F6] bg-[#F6FAFF] px-3.5 py-3">
                <div className="mb-2 flex items-center gap-1.5">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-[#5D9FE9]" />
                  <span className="text-[11px] font-bold tracking-wider text-[#5D9FE9]">
                    KNSM メモ
                  </span>
                </div>

                {memoEntries.length > 0 ? (
                  <div className="space-y-1.5">
                    {memoEntries.map((entry) => (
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
                ) : (
                  <p className="text-xs leading-relaxed text-[#3B5B7C]">
                    {legacyMemo}
                  </p>
                )}
              </div>
            )}

            {/* 2. 思い出スクリーンショット・カルーセル */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-[#5D9FE9]" />
                  <h3 className="text-sm font-bold text-[#2B4865]">
                    思い出スクリーンショット
                  </h3>
                  {screenshots.length > 0 && (
                    <span className="rounded-full bg-[#EFF5FC] px-2 py-0.5 text-[11px] font-semibold text-[#5B7896]">
                      {screenshots.length}枚
                    </span>
                  )}
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        void handleUploadFiles(e.target.files);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    data-testid="add-screenshot-btn"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE8F6] bg-[#FAFDFE] px-3 py-1.5 text-xs font-semibold text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#EFF5FE] active:scale-[0.98] disabled:opacity-60"
                  >
                    {isUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5D9FE9]" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-[#5D9FE9]" />
                    )}
                    <span>
                      {isUploading ? "圧縮・アップロード中..." : "＋スクショを追加"}
                    </span>
                  </button>
                </div>
              </div>

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative rounded-2xl transition ${
                  isDragOver
                    ? "ring-2 ring-[#5B9FEF] ring-offset-2"
                    : ""
                }`}
              >
                {isLoadingScreenshots ? (
                  <div className="aspect-video w-full rounded-2xl skeleton-shimmer" />
                ) : activeScreenshot ? (
                  <div className="space-y-2.5">
                    <div
                      className="group relative overflow-hidden rounded-2xl bg-[#16273B]"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={handleTouchEnd}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(safeActiveIndex)}
                        className="block w-full cursor-zoom-in focus:outline-none"
                        aria-label="スクリーンショットを拡大表示"
                      >
                        <img
                          src={activeScreenshot.imageData}
                          alt={
                            activeScreenshot.caption ||
                            `${game.title} 思い出スクリーンショット ${safeActiveIndex + 1}`
                          }
                          className="aspect-video w-full object-contain"
                        />
                      </button>

                      {/* 拡大ヒントバッジ */}
                      <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white opacity-90 backdrop-blur-xs sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" />
                        <span>クリックで拡大</span>
                      </span>

                      {/* 削除ボタン */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteScreenshot(activeScreenshot.id);
                        }}
                        disabled={deletingId === activeScreenshot.id}
                        aria-label="このスクリーンショットを削除"
                        title="削除"
                        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition hover:bg-rose-600 active:scale-90 disabled:opacity-60"
                      >
                        {deletingId === activeScreenshot.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>

                      {/* 左右矢印ボタン */}
                      {screenshots.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveIndex(
                                (prev) =>
                                  (prev - 1 + screenshots.length) %
                                  screenshots.length
                              );
                            }}
                            aria-label="前のスクリーンショット"
                            className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition hover:bg-black/70 active:scale-90"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveIndex(
                                (prev) => (prev + 1) % screenshots.length
                              );
                            }}
                            aria-label="次のスクリーンショット"
                            className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition hover:bg-black/70 active:scale-90"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                        </>
                      )}

                      {/* ドットインジケーター */}
                      {screenshots.length > 1 && (
                        <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 backdrop-blur-xs">
                          {screenshots.map((ss, idx) => (
                            <button
                              key={ss.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveIndex(idx);
                              }}
                              aria-label={`${idx + 1}枚目のスクリーンショットを表示`}
                              className={`h-2 rounded-full transition-all ${
                                idx === safeActiveIndex
                                  ? "w-4 bg-white"
                                  : "w-2 bg-white/50 hover:bg-white/80"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* サムネイルストリップ */}
                    {screenshots.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {screenshots.map((ss, idx) => {
                          const selected = idx === safeActiveIndex;
                          return (
                            <button
                              key={ss.id}
                              type="button"
                              onClick={() => setActiveIndex(idx)}
                              className={`h-14 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-16 sm:w-28 ${
                                selected
                                  ? "border-[#5B9FEF] ring-2 ring-[#5B9FEF]/30"
                                  : "border-transparent opacity-70 hover:opacity-100"
                              }`}
                            >
                              <img
                                src={ss.imageData}
                                alt={`サムネイル ${idx + 1}`}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
                      isDragOver
                        ? "border-[#5B9FEF] bg-[#EFF6FF]"
                        : "border-[#DCE8F6] bg-[#FAFDFE] hover:border-[#8EC5FC] hover:bg-[#F3F8FE]"
                    }`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAF3FE] text-[#5D9FE9]">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-semibold text-[#3B5B7C] sm:text-sm">
                      思い出のスクリーンショットがまだありません
                    </p>
                    <p className="text-[11px] text-[#7A92AD]">
                      画像をドラッグ＆ドロップ、またはクリックして追加（自動リサイズ・圧縮）
                    </p>
                  </div>
                )}

                {isDragOver && activeScreenshot && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-[#5B9FEF]/20 backdrop-blur-[1px]">
                    <span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#2B5D95] shadow-md">
                      ここにドロップして追加
                    </span>
                  </div>
                )}
              </div>

              {screenshotsError && (
                <p className="text-xs text-rose-500">{screenshotsError}</p>
              )}
            </section>

            {/* 3. みんなのTier評価 ＆ 平均スコア */}
            <section className="space-y-3 rounded-2xl border border-[#DCE8F6] bg-[#FAFDFE] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#F59E0B]" />
                  <h3 className="text-sm font-bold text-[#2B4865]">
                    みんなのTier評価 ＆ 平均スコア
                  </h3>
                </div>

                {/* 平均スコア・総合Tierバッジ */}
                <div className="flex items-center gap-2">
                  {tierSummary.averageScore !== null &&
                  tierSummary.averageTier !== null ? (
                    <>
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold shadow-2xs"
                        style={{
                          background:
                            TIER_DISPLAY_META[tierSummary.averageTier].bgStyle,
                          color:
                            TIER_DISPLAY_META[tierSummary.averageTier]
                              .textColor,
                        }}
                      >
                        {TIER_DISPLAY_META[tierSummary.averageTier].label}
                      </span>
                      <span className="text-sm font-extrabold text-[#2B4865]">
                        {tierSummary.averageScore.toFixed(1)}
                        <span className="ml-0.5 text-xs font-medium text-[#6B84A0]">
                          / 5.0
                        </span>
                      </span>
                      <span className="text-[11px] text-[#7A92AD]">
                        ({tierSummary.ratedCount}/{effectiveMemberIds.length}人)
                      </span>
                    </>
                  ) : (
                    <span className="rounded-full bg-[#EFF5FC] px-2.5 py-0.5 text-xs font-semibold text-[#7A92AD]">
                      未評価
                    </span>
                  )}
                </div>
              </div>

              {/* 自分のワンタップ評価UI */}
              <div className="rounded-xl border border-[#E2ECF7] bg-white p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {currentMemberProfile && (
                      <ColoredAvatar member={currentMemberProfile} size="xs" />
                    )}
                    <span className="text-xs font-bold text-[#2B4865]">
                      {currentMemberProfile
                        ? `${currentMemberProfile.name}の評価（ワンタップで更新）`
                        : "自分の評価"}
                    </span>
                  </div>

                  {!isCurrentMemberParticipating && (
                    <span className="text-[11px] font-medium text-[#8BA4BF]">
                      参加メンバーのみ評価可能
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {TIER_ORDER.map((tier) => {
                    const meta = TIER_DISPLAY_META[tier];
                    const isSelected = currentMemberEntry?.tier === tier;
                    const disabled =
                      !isCurrentMemberParticipating || isSavingTier;

                    return (
                      <button
                        key={tier}
                        type="button"
                        disabled={disabled}
                        onClick={() => void handleSelectMyTier(tier)}
                        aria-pressed={isSelected}
                        data-testid={`rate-tier-${tier}`}
                        className={`flex flex-col items-center justify-center rounded-xl border px-0.5 py-2 text-center transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:px-1.5 ${
                          isSelected
                            ? "border-[#2B4865] ring-2 ring-[#2B4865]/20 shadow-xs"
                            : "border-[#E2ECF7] hover:border-[#8EC5FC]"
                        }`}
                        style={
                          isSelected
                            ? {
                                background: meta.bgStyle,
                                color: meta.textColor,
                              }
                            : {
                                backgroundColor: "#FFFFFF",
                                color: "#3B5B7C",
                              }
                        }
                      >
                        <span className="whitespace-nowrap text-[11px] font-extrabold leading-tight sm:text-sm">
                          {meta.label}
                        </span>
                        <span
                          className={`mt-0.5 text-[10px] font-semibold ${
                            isSelected ? "opacity-85" : "text-[#7A92AD]"
                          }`}
                        >
                          {TIER_SCORE_MAP[tier]}点
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 参加メンバー別の評価一覧 */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {participatingMembers.map((member) => {
                  const entry = localMemberTiers.find(
                    (t) => t.memberId === member.id
                  );
                  const tier = entry?.tier ?? null;
                  const score = entry?.score ?? tierToScore(tier);
                  const meta = tier ? TIER_DISPLAY_META[tier] : null;

                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EEF8] bg-white px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ColoredAvatar member={member} size="sm" />
                        <span className="truncate text-xs font-bold text-[#2B4865] sm:text-sm">
                          {member.name}
                        </span>
                      </div>

                      {tier && meta && score !== null ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                            style={{
                              background: meta.bgStyle,
                              color: meta.textColor,
                            }}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs font-semibold text-[#46678A]">
                            ({score}点)
                          </span>
                        </div>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#F3F7FD] px-2.5 py-0.5 text-[11px] font-medium text-[#8BA4BF]">
                          未評価
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. みんなのSteamプレイ時間 */}
            <section className="space-y-3 rounded-2xl border border-[#DCE8F6] bg-[#FAFDFE] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#5D9FE9]" />
                  <h3 className="text-sm font-bold text-[#2B4865]">
                    みんなのSteamプレイ時間
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRefreshPlaytimes()}
                  disabled={isLoadingPlaytimes || isRefreshingPlaytimes}
                  aria-label="Steamプレイ時間を再取得"
                  title="再取得"
                  data-testid="refresh-playtimes-btn"
                  className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3B5B7C] transition hover:border-[#8EC5FC] hover:bg-[#EFF5FE] disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${
                      isRefreshingPlaytimes ? "animate-spin" : ""
                    }`}
                  />
                  <span>再取得</span>
                </button>
              </div>

              {isLoadingPlaytimes ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {participatingMembers.map((m) => (
                    <div
                      key={m.id}
                      className="h-11 w-full rounded-xl skeleton-shimmer"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {participatingMembers.map((member) => {
                    const entry = playtimesData?.playtimes.find(
                      (p) => p.memberId === member.id
                    );
                    const minutes = entry ? entry.playtimeMinutes : null;

                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EEF8] bg-white px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ColoredAvatar member={member} size="sm" />
                          <span className="truncate text-xs font-bold text-[#2B4865] sm:text-sm">
                            {member.name}
                          </span>
                        </div>

                        <span
                          className={`shrink-0 text-xs font-semibold ${
                            minutes === null
                              ? "text-[#8BA4BF]"
                              : "text-[#2B4865]"
                          }`}
                        >
                          {formatPlaytime(minutes)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {playtimesData &&
                playtimesData.apiKeyConfigured === false &&
                allPlaytimesNull && (
                  <p className="text-[11px] text-[#7A92AD]">
                    ※ Steam Web API キーが未設定のため、プレイ時間は現在取得できません
                  </p>
                )}

              {playtimesError && (
                <p className="text-xs text-rose-500">{playtimesError}</p>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* 全画面 Lightbox ビュー */}
      {lightboxIndex !== null && screenshots[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3 backdrop-blur-xs sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="スクリーンショット拡大ビュー"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex(null);
            }}
            aria-label="拡大ビューを閉じる"
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>

          {screenshots.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null
                      ? null
                      : (prev - 1 + screenshots.length) % screenshots.length
                  );
                }}
                aria-label="前のスクリーンショット"
                className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:left-6"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null ? null : (prev + 1) % screenshots.length
                  );
                }}
                aria-label="次のスクリーンショット"
                className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:right-6"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <div
            className="relative flex max-h-full max-w-full flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={screenshots[lightboxIndex].imageData}
              alt={
                screenshots[lightboxIndex].caption ||
                `${game.title} スクリーンショット ${lightboxIndex + 1}`
              }
              className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            />
            <div className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white">
              {lightboxIndex + 1} / {screenshots.length}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
