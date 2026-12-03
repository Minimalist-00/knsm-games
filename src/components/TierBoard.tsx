"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Check,
  ChevronDown,
  Crown,
  GripVertical,
  HelpCircle,
  Loader2,
  ThumbsDown,
  X,
} from "lucide-react";
import type { GameItem, GameTier } from "@/types/game";

export interface TierUpdateItem {
  id: number;
  tier: GameTier | null;
  tierOrder: number;
}

export interface TierBoardProps {
  games: GameItem[];
  onGamesTierChange: (updates: TierUpdateItem[]) => void;
  onNotify?: (type: "success" | "error" | "info", message: string) => void;
}

type ContainerId =
  | "tier-GOD"
  | "tier-S"
  | "tier-A"
  | "tier-B"
  | "tier-C"
  | "tier-unassigned";

type ContainerMap = Record<ContainerId, number[]>;

const CONTAINER_ORDER: readonly ContainerId[] = [
  "tier-GOD",
  "tier-S",
  "tier-A",
  "tier-B",
  "tier-C",
  "tier-unassigned",
];

const TIER_ROWS: ReadonlyArray<{
  tier: GameTier;
  containerId: ContainerId;
  label: string;
  bgStyle: string;
  description: string;
  isGod?: boolean;
  isKusoge?: boolean;
  isSmallText?: boolean;
}> = [
  {
    tier: "GOD",
    containerId: "tier-GOD",
    label: "神ゲー",
    bgStyle:
      "linear-gradient(135deg, #FFF2A6 0%, #FACC15 38%, #F59E0B 75%, #D97706 100%)",
    description: "殿堂入り。4人の記憶に一生残る別格の体験",
    isGod: true,
    isSmallText: true,
  },
  {
    tier: "S",
    containerId: "tier-S",
    label: "S",
    bgStyle: "#FF7F7F",
    description: "文句なしの大当たり。めちゃくちゃ面白かった",
  },
  {
    tier: "A",
    containerId: "tier-A",
    label: "A",
    bgStyle: "#FFBF7F",
    description: "良ゲー。普通に楽しく遊べた",
  },
  {
    tier: "B",
    containerId: "tier-B",
    label: "B",
    bgStyle: "#FFE67F",
    description: "まあまあ。悪くはないけど印象は薄め",
  },
  {
    tier: "C",
    containerId: "tier-C",
    label: "クソゲー",
    bgStyle: "#B6ADC8",
    description: "地雷・合わなかった・逆にネタになった枠",
    isKusoge: true,
    isSmallText: true,
  },
];

const QUICK_MOVE_OPTIONS: ReadonlyArray<{
  tier: GameTier | null;
  label: string;
  shortLabel: string;
  badgeColor: string;
}> = [
  {
    tier: "GOD",
    label: "神ゲー",
    shortLabel: "神",
    badgeColor: "linear-gradient(135deg, #FFF2A6, #FACC15, #D97706)",
  },
  { tier: "S", label: "S", shortLabel: "S", badgeColor: "#FF7F7F" },
  { tier: "A", label: "A", shortLabel: "A", badgeColor: "#FFBF7F" },
  { tier: "B", label: "B", shortLabel: "B", badgeColor: "#FFE67F" },
  { tier: "C", label: "クソゲー", shortLabel: "クソ", badgeColor: "#B6ADC8" },
  { tier: null, label: "未分類", shortLabel: "-", badgeColor: "#E2E8F0" },
];

function getTierShortLabel(tier: GameTier | null): string {
  const found = QUICK_MOVE_OPTIONS.find((opt) => opt.tier === tier);
  return found ? found.shortLabel : "-";
}

function isContainerId(id: UniqueIdentifier | null | undefined): id is ContainerId {
  return (
    typeof id === "string" &&
    (CONTAINER_ORDER as readonly string[]).includes(id)
  );
}

function tierToContainerId(tier: GameTier | null): ContainerId {
  switch (tier) {
    case "GOD":
      return "tier-GOD";
    case "S":
      return "tier-S";
    case "A":
      return "tier-A";
    case "B":
      return "tier-B";
    case "C":
      return "tier-C";
    default:
      return "tier-unassigned";
  }
}

function containerIdToTier(containerId: ContainerId): GameTier | null {
  switch (containerId) {
    case "tier-GOD":
      return "GOD";
    case "tier-S":
      return "S";
    case "tier-A":
      return "A";
    case "tier-B":
      return "B";
    case "tier-C":
      return "C";
    case "tier-unassigned":
      return null;
  }
}

function buildContainersFromGames(games: GameItem[]): ContainerMap {
  const result: ContainerMap = {
    "tier-GOD": [],
    "tier-S": [],
    "tier-A": [],
    "tier-B": [],
    "tier-C": [],
    "tier-unassigned": [],
  };

  const sorted = [...games].sort(
    (a, b) => (a.tierOrder ?? 0) - (b.tierOrder ?? 0) || a.id - b.id
  );

  for (const game of sorted) {
    const containerId = tierToContainerId(game.tier ?? null);
    result[containerId].push(game.id);
  }

  return result;
}

function cloneContainers(containers: ContainerMap): ContainerMap {
  return {
    "tier-GOD": [...containers["tier-GOD"]],
    "tier-S": [...containers["tier-S"]],
    "tier-A": [...containers["tier-A"]],
    "tier-B": [...containers["tier-B"]],
    "tier-C": [...containers["tier-C"]],
    "tier-unassigned": [...containers["tier-unassigned"]],
  };
}

function findContainer(
  containers: ContainerMap,
  id: UniqueIdentifier
): ContainerId | null {
  if (isContainerId(id)) {
    return id;
  }
  if (typeof id !== "number") {
    return null;
  }
  for (const containerId of CONTAINER_ORDER) {
    if (containers[containerId].includes(id)) {
      return containerId;
    }
  }
  return null;
}

function computeChangedUpdates(
  prevContainers: ContainerMap,
  nextContainers: ContainerMap
): TierUpdateItem[] {
  const prevPositions = new Map<
    number,
    { tier: GameTier | null; tierOrder: number }
  >();

  for (const containerId of CONTAINER_ORDER) {
    const tier = containerIdToTier(containerId);
    prevContainers[containerId].forEach((id, index) => {
      prevPositions.set(id, { tier, tierOrder: index });
    });
  }

  const updates: TierUpdateItem[] = [];
  for (const containerId of CONTAINER_ORDER) {
    const tier = containerIdToTier(containerId);
    nextContainers[containerId].forEach((id, index) => {
      const prev = prevPositions.get(id);
      if (!prev || prev.tier !== tier || prev.tierOrder !== index) {
        updates.push({ id, tier, tierOrder: index });
      }
    });
  }

  return updates;
}

interface SortableTierTileProps {
  game: GameItem;
  currentTier: GameTier | null;
  onQuickMove: (gameId: number, targetTier: GameTier | null) => void;
}

function SortableTierTile({
  game,
  currentTier,
  onQuickMove,
}: SortableTierTileProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: game.id });

  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      if (
        menuWrapperRef.current &&
        !menuWrapperRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDownOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      data-testid={`tier-tile-${game.steamAppId}`}
      title={game.title}
      className={`group relative w-[98px] sm:w-[132px] shrink-0 touch-none select-none rounded-xl border bg-white transition-shadow ${
        isDragging
          ? "border-dashed border-[#68A8F2] bg-[#EFF5FC]/60 opacity-35 shadow-none"
          : "cursor-grab border-[#D8E7F6] shadow-xs hover:border-[#9CC6F5] hover:shadow-sm active:cursor-grabbing"
      }`}
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-t-[11px] bg-[#E8F1FB]">
        {game.headerImage ? (
          <img
            src={game.headerImage}
            alt={game.title}
            loading="lazy"
            className="pointer-events-none h-full w-full select-none object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] font-medium text-[#7A94B0]">
            No Image
          </div>
        )}

        <div className="pointer-events-none absolute left-1 top-1 flex items-center justify-center rounded bg-black/45 p-0.5 text-white/90 opacity-0 transition-opacity group-hover:opacity-100">
          <GripVertical className="h-3 w-3" />
        </div>

        {/* スマホ / 補助用クイック移動メニュー */}
        <div
          ref={menuWrapperRef}
          className="absolute right-1 top-1 z-20"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label={`${game.title} のランクを変更`}
            aria-expanded={menuOpen}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className="flex h-5 items-center gap-0.5 rounded-md border border-white/60 bg-slate-900/75 px-1.5 text-[10px] font-bold text-white shadow-xs backdrop-blur-xs transition hover:bg-slate-900/90"
          >
            <span>{getTierShortLabel(currentTier)}</span>
            <ChevronDown className="h-2.5 w-2.5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute right-0 top-full z-30 mt-1 w-28 overflow-hidden rounded-xl border border-[#CBE0F7] bg-white p-1 shadow-[0_10px_28px_-6px_rgba(43,72,101,0.28)]"
            >
              {QUICK_MOVE_OPTIONS.map((option) => {
                const isCurrent = option.tier === currentTier;
                return (
                  <button
                    key={option.label}
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      if (!isCurrent) {
                        onQuickMove(game.id, option.tier);
                      }
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs font-semibold transition ${
                      isCurrent
                        ? "bg-[#EFF5FC] text-[#2B4865]"
                        : "text-[#3B5978] hover:bg-[#F5F9FE]"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                        style={{ background: option.badgeColor }}
                      />
                      {option.label}
                    </span>
                    {isCurrent && <Check className="h-3 w-3 text-[#68A8F2]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="px-1.5 py-1">
        <p className="truncate text-[11px] font-medium leading-tight text-[#2B4865]">
          {game.title}
        </p>
      </div>
    </div>
  );
}

function TierTileOverlay({ game }: { game: GameItem }) {
  return (
    <div
      title={game.title}
      className="w-[98px] sm:w-[132px] scale-[1.04] cursor-grabbing select-none rounded-xl border-2 border-[#68A8F2] bg-white shadow-[0_14px_30px_-8px_rgba(43,72,101,0.35)]"
    >
      <div className="aspect-video w-full overflow-hidden rounded-t-[10px] bg-[#E8F1FB]">
        {game.headerImage ? (
          <img
            src={game.headerImage}
            alt={game.title}
            className="pointer-events-none h-full w-full select-none object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] font-medium text-[#7A94B0]">
            No Image
          </div>
        )}
      </div>
      <div className="px-1.5 py-1">
        <p className="truncate text-[11px] font-semibold leading-tight text-[#2B4865]">
          {game.title}
        </p>
      </div>
    </div>
  );
}

interface DroppableTierRowProps {
  tier: GameTier;
  containerId: ContainerId;
  label: string;
  bgStyle: string;
  isGod?: boolean;
  isKusoge?: boolean;
  isSmallText?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  itemIds: number[];
  gameMap: Map<number, GameItem>;
  isHighlighted: boolean;
  onQuickMove: (gameId: number, targetTier: GameTier | null) => void;
}

function DroppableTierRow({
  tier,
  containerId,
  label,
  bgStyle,
  isGod = false,
  isKusoge = false,
  isSmallText = false,
  isFirst = false,
  isLast = false,
  itemIds,
  gameMap,
  isHighlighted,
  onQuickMove,
}: DroppableTierRowProps) {
  const { setNodeRef, isOver } = useDroppable({ id: containerId });
  const activeHighlight = isOver || isHighlighted;

  return (
    <div
      ref={setNodeRef}
      data-testid={`tier-row-${tier}`}
      className={`flex items-stretch border-b border-[#CBE0F7] last:border-b-0 transition-colors ${
        isFirst ? "rounded-t-2xl" : ""
      } ${isLast ? "rounded-b-2xl" : ""} ${
        activeHighlight ? "bg-[#E6F1FD]" : "bg-white"
      }`}
    >
      <div
        style={{ background: bgStyle }}
        className={`flex w-16 shrink-0 select-none flex-col items-center justify-center gap-0.5 border-r border-black/10 px-1 text-center font-extrabold sm:w-24 lg:w-28 ${
          isFirst ? "rounded-tl-2xl" : ""
        } ${isLast ? "rounded-bl-2xl" : ""} ${
          isGod
            ? "text-[#3B2500] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
            : isKusoge
              ? "text-[#2E2540]"
              : "text-[#1F2937]"
        } ${
          isSmallText ? "text-xs sm:text-base" : "text-xl sm:text-2xl"
        }`}
      >
        {isGod && (
          <Crown
            className="h-3.5 w-3.5 text-[#78350F] sm:h-4 sm:w-4"
            aria-hidden="true"
          />
        )}
        {isKusoge && (
          <ThumbsDown
            className="h-3.5 w-3.5 text-[#4B3F63] sm:h-4 sm:w-4"
            aria-hidden="true"
          />
        )}
        <span className="leading-tight">{label}</span>
      </div>

      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <div
          className={`flex min-h-[84px] flex-1 flex-wrap content-start gap-2 p-2.5 transition-colors sm:min-h-[96px] ${
            activeHighlight ? "ring-2 ring-inset ring-[#68A8F2]/50" : ""
          }`}
        >
          {itemIds.length === 0 ? (
            <div className="flex min-h-[60px] w-full items-center justify-center text-xs text-[#9BB0C7]">
              ここにゲームをドロップ
            </div>
          ) : (
            itemIds.map((id) => {
              const game = gameMap.get(id);
              if (!game) return null;
              return (
                <SortableTierTile
                  key={id}
                  game={game}
                  currentTier={tier}
                  onQuickMove={onQuickMove}
                />
              );
            })
          )}
        </div>
      </SortableContext>
    </div>
  );
}

interface DroppableUnassignedAreaProps {
  itemIds: number[];
  gameMap: Map<number, GameItem>;
  isHighlighted: boolean;
  onQuickMove: (gameId: number, targetTier: GameTier | null) => void;
}

function DroppableUnassignedArea({
  itemIds,
  gameMap,
  isHighlighted,
  onQuickMove,
}: DroppableUnassignedAreaProps) {
  const { setNodeRef, isOver } = useDroppable({ id: "tier-unassigned" });
  const activeHighlight = isOver || isHighlighted;

  return (
    <div
      ref={setNodeRef}
      data-testid="tier-row-unassigned"
      className={`rounded-2xl border transition-colors ${
        activeHighlight
          ? "border-[#68A8F2] bg-[#EAF3FE]"
          : "border-[#CBE0F7] bg-white/90"
      }`}
    >
      <div className="flex items-center justify-between border-b border-[#E3EEF9] px-3.5 py-2">
        <span className="text-xs font-bold text-[#4A6887]">
          未分類（ドラッグしてランク付け）
        </span>
        <span className="rounded-full bg-[#EFF5FC] px-2 py-0.5 text-[11px] font-semibold text-[#5E7896]">
          {itemIds.length}本
        </span>
      </div>

      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <div className="flex min-h-[84px] flex-wrap content-start gap-2 p-2.5 sm:min-h-[96px]">
          {itemIds.length === 0 ? (
            <div className="flex min-h-[60px] w-full items-center justify-center text-xs text-[#8BA2BC]">
              未分類のゲームはありません
            </div>
          ) : (
            itemIds.map((id) => {
              const game = gameMap.get(id);
              if (!game) return null;
              return (
                <SortableTierTile
                  key={id}
                  game={game}
                  currentTier={null}
                  onQuickMove={onQuickMove}
                />
              );
            })
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function TierBoard({
  games,
  onGamesTierChange,
  onNotify,
}: TierBoardProps) {
  const [containers, setContainers] = useState<ContainerMap>(() =>
    buildContainersFromGames(games)
  );
  const [activeId, setActiveId] = useState<number | null>(null);
  const [overContainerId, setOverContainerId] = useState<ContainerId | null>(
    null
  );
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [isTipsOpen, setIsTipsOpen] = useState(false);

  const isDraggingRef = useRef(false);
  const lastCrossMoveAtRef = useRef(0);
  const containersRef = useRef<ContainerMap>(containers);
  const snapshotRef = useRef<ContainerMap | null>(null);
  const prevGamesSnapshotRef = useRef<
    Map<number, { tier: GameTier | null; tierOrder: number }>
  >(new Map());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);

  const gameMap = useMemo(() => {
    const map = new Map<number, GameItem>();
    for (const game of games) {
      map.set(game.id, game);
    }
    return map;
  }, [games]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    const rebuilt = buildContainersFromGames(games);
    containersRef.current = rebuilt;
    setContainers(rebuilt);
  }, [games]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isTipsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsTipsOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isTipsOpen]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      const itemCollisions = pointerCollisions.filter(
        (collision) =>
          typeof collision.id === "number" && collision.id !== args.active.id
      );
      if (itemCollisions.length > 0) {
        return itemCollisions;
      }

      const containerCollisions = pointerCollisions.filter(
        (collision) =>
          typeof collision.id === "string" && collision.id.startsWith("tier-")
      );
      if (containerCollisions.length > 0) {
        return containerCollisions;
      }

      return pointerCollisions;
    }

    const rectCollisions = rectIntersection(args);
    if (rectCollisions.length > 0) {
      return rectCollisions;
    }

    return closestCorners(args);
  }, []);

  const persistUpdates = useCallback(
    async (
      changedUpdates: TierUpdateItem[],
      rollbackContainers: ContainerMap,
      rollbackGameMap: Map<number, { tier: GameTier | null; tierOrder: number }>
    ) => {
      if (changedUpdates.length === 0) return;

      onGamesTierChange(changedUpdates);

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const currentSeq = ++saveSeqRef.current;
      setSaveState("saving");

      try {
        const res = await fetch("/api/games/tier-order", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: changedUpdates.map(({ id, tier, tierOrder }) => ({
              id,
              tier,
              tier_order: tierOrder,
            })),
          }),
        });

        if (!res.ok) {
          let errMsg = "Tier順の保存に失敗しました";
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload?.error) errMsg = payload.error;
          } catch {
            // ignore JSON parse error
          }
          throw new Error(errMsg);
        }

        if (saveSeqRef.current === currentSeq) {
          setSaveState("saved");
          saveTimerRef.current = setTimeout(() => {
            if (saveSeqRef.current === currentSeq) {
              setSaveState("idle");
            }
          }, 2000);
        }
      } catch (error) {
        if (saveSeqRef.current === currentSeq) {
          setSaveState("idle");
        }

        // ロールバック
        containersRef.current = rollbackContainers;
        setContainers(rollbackContainers);

        const rollbackUpdates: TierUpdateItem[] = [];
        for (const item of changedUpdates) {
          const prev = rollbackGameMap.get(item.id);
          if (prev) {
            rollbackUpdates.push({
              id: item.id,
              tier: prev.tier,
              tierOrder: prev.tierOrder,
            });
          }
        }
        if (rollbackUpdates.length > 0) {
          onGamesTierChange(rollbackUpdates);
        }

        const message =
          error instanceof Error ? error.message : "Tier順の保存に失敗しました";
        onNotify?.("error", message);
      }
    },
    [onGamesTierChange, onNotify]
  );

  const captureGameSnapshot = useCallback(() => {
    const map = new Map<number, { tier: GameTier | null; tierOrder: number }>();
    for (const game of games) {
      map.set(game.id, {
        tier: game.tier ?? null,
        tierOrder: game.tierOrder ?? 0,
      });
    }
    return map;
  }, [games]);

  const handleQuickMove = useCallback(
    (gameId: number, targetTier: GameTier | null) => {
      const currentContainers = containersRef.current;
      const sourceContainer = findContainer(currentContainers, gameId);
      const targetContainer = tierToContainerId(targetTier);

      if (!sourceContainer || sourceContainer === targetContainer) {
        return;
      }

      const rollbackContainers = cloneContainers(currentContainers);
      const rollbackGameMap = captureGameSnapshot();

      const nextContainers = cloneContainers(currentContainers);
      nextContainers[sourceContainer] = nextContainers[sourceContainer].filter(
        (id) => id !== gameId
      );
      nextContainers[targetContainer] = [
        ...nextContainers[targetContainer],
        gameId,
      ];

      containersRef.current = nextContainers;
      setContainers(nextContainers);

      const changedUpdates = computeChangedUpdates(
        rollbackContainers,
        nextContainers
      );
      void persistUpdates(changedUpdates, rollbackContainers, rollbackGameMap);
    },
    [captureGameSnapshot, persistUpdates]
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = event.active.id;
      if (typeof id !== "number") return;

      isDraggingRef.current = true;
      lastCrossMoveAtRef.current = 0;
      setActiveId(id);
      snapshotRef.current = cloneContainers(containersRef.current);
      prevGamesSnapshotRef.current = captureGameSnapshot();
      setOverContainerId(findContainer(containersRef.current, id));
    },
    [captureGameSnapshot]
  );

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setOverContainerId(null);
      return;
    }

    const activeItemId = active.id;
    if (typeof activeItemId !== "number") return;

    const overId = over.id;
    const prev = containersRef.current;
    const activeContainer = findContainer(prev, activeItemId);
    const overContainer = isContainerId(overId)
      ? overId
      : findContainer(prev, overId);

    setOverContainerId(overContainer);

    // 無限ループ防止: 同一コンテナ内なら何もしない
    if (!activeContainer || !overContainer || activeContainer === overContainer) {
      return;
    }

    // 2行目折り返し等で高さが急変した際の瞬間コンテナピンポンを防止
    const now = performance.now();
    if (now - lastCrossMoveAtRef.current < 150) {
      return;
    }
    lastCrossMoveAtRef.current = now;

    const sourceItems = prev[activeContainer].filter((id) => id !== activeItemId);
    const destItems = [...prev[overContainer]];

    let insertIndex: number;
    if (isContainerId(overId)) {
      insertIndex = destItems.length;
    } else {
      const overIndex = destItems.indexOf(overId as number);
      if (overIndex === -1) {
        insertIndex = destItems.length;
      } else {
        const activeRect = active.rect.current.translated;
        const isBelow =
          activeRect !== null &&
          activeRect.top > over.rect.top + over.rect.height / 2;
        const isRight =
          activeRect !== null &&
          activeRect.top <= over.rect.top + over.rect.height &&
          activeRect.bottom >= over.rect.top &&
          activeRect.left > over.rect.left + over.rect.width / 2;
        insertIndex = isBelow || isRight ? overIndex + 1 : overIndex;
      }
    }

    const clampedIndex = Math.max(0, Math.min(insertIndex, destItems.length));
    destItems.splice(clampedIndex, 0, activeItemId);

    const nextContainers: ContainerMap = {
      ...prev,
      [activeContainer]: sourceItems,
      [overContainer]: destItems,
    };
    containersRef.current = nextContainers;
    setContainers(nextContainers);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      isDraggingRef.current = false;
      setActiveId(null);
      setOverContainerId(null);

      const initialSnapshot = snapshotRef.current;
      const rollbackGameMap = prevGamesSnapshotRef.current;
      snapshotRef.current = null;

      if (!over || typeof active.id !== "number") {
        if (initialSnapshot) {
          containersRef.current = initialSnapshot;
          setContainers(initialSnapshot);
        }
        return;
      }

      const activeItemId = active.id;
      const overId = over.id;
      let finalContainers = containersRef.current;

      const activeContainer = findContainer(finalContainers, activeItemId);
      const overContainer = isContainerId(overId)
        ? overId
        : findContainer(finalContainers, overId);

      if (activeContainer && overContainer) {
        if (activeContainer === overContainer && !isContainerId(overId)) {
          const items = finalContainers[activeContainer];
          const oldIndex = items.indexOf(activeItemId);
          const newIndex = items.indexOf(overId as number);

          if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            finalContainers = {
              ...finalContainers,
              [activeContainer]: arrayMove(items, oldIndex, newIndex),
            };
            containersRef.current = finalContainers;
            setContainers(finalContainers);
          }
        } else if (activeContainer !== overContainer) {
          const sourceItems = finalContainers[activeContainer].filter(
            (id) => id !== activeItemId
          );
          const destItems = [...finalContainers[overContainer]];
          const overIndex = isContainerId(overId)
            ? destItems.length
            : destItems.indexOf(overId as number);
          const insertAt = overIndex === -1 ? destItems.length : overIndex;
          destItems.splice(insertAt, 0, activeItemId);

          finalContainers = {
            ...finalContainers,
            [activeContainer]: sourceItems,
            [overContainer]: destItems,
          };
          containersRef.current = finalContainers;
          setContainers(finalContainers);
        }
      }

      if (!initialSnapshot) return;

      const changedUpdates = computeChangedUpdates(
        initialSnapshot,
        finalContainers
      );

      if (changedUpdates.length > 0) {
        void persistUpdates(changedUpdates, initialSnapshot, rollbackGameMap);
      }
    },
    [persistUpdates]
  );

  const handleDragCancel = useCallback(() => {
    isDraggingRef.current = false;
    setActiveId(null);
    setOverContainerId(null);

    if (snapshotRef.current) {
      containersRef.current = snapshotRef.current;
      setContainers(snapshotRef.current);
      snapshotRef.current = null;
    }
  }, []);

  const activeGame = activeId !== null ? gameMap.get(activeId) ?? null : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-[#5E7896]">
            ゲームをドラッグ＆ドロップ（または右上のボタン）で 神ゲー〜クソゲー に並べ替えられます
          </p>
          <button
            type="button"
            data-testid="tier-tips-button"
            onClick={() => setIsTipsOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4A6887] shadow-2xs transition hover:border-[#8EC5FC] hover:bg-[#EAF3FE] hover:text-[#2B5D95] active:scale-[0.98]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#4A89DC]" aria-hidden="true" />
            <span>迷った時は？</span>
          </button>
        </div>

        <div
          className="flex min-h-[24px] items-center gap-1.5 text-xs font-medium"
          aria-live="polite"
        >
          {saveState === "saving" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#CBE0F7] bg-white px-2.5 py-0.5 text-[#4A6887]">
              <Loader2 className="h-3 w-3 animate-spin text-[#68A8F2]" />
              保存中...
            </span>
          )}
          {saveState === "saved" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
              <Check className="h-3 w-3" />
              保存しました
            </span>
          )}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="rounded-2xl border border-[#CBE0F7] bg-white shadow-[0_8px_24px_-12px_rgba(90,140,200,0.2)]">
          {TIER_ROWS.map((row, idx) => (
            <DroppableTierRow
              key={row.containerId}
              tier={row.tier}
              containerId={row.containerId}
              label={row.label}
              bgStyle={row.bgStyle}
              isGod={row.isGod}
              isKusoge={row.isKusoge}
              isSmallText={row.isSmallText}
              isFirst={idx === 0}
              isLast={idx === TIER_ROWS.length - 1}
              itemIds={containers[row.containerId]}
              gameMap={gameMap}
              isHighlighted={
                activeId !== null && overContainerId === row.containerId
              }
              onQuickMove={handleQuickMove}
            />
          ))}
        </div>

        <DroppableUnassignedArea
          itemIds={containers["tier-unassigned"]}
          gameMap={gameMap}
          isHighlighted={
            activeId !== null && overContainerId === "tier-unassigned"
          }
          onQuickMove={handleQuickMove}
        />

        <DragOverlay dropAnimation={null}>
          {activeGame ? <TierTileOverlay game={activeGame} /> : null}
        </DragOverlay>
      </DndContext>

      {isTipsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsTipsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tier-tips-modal-title"
          data-testid="tier-tips-modal"
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl border border-[#D8E7F6] bg-white shadow-[0_20px_50px_-12px_rgba(30,53,80,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7F0FA] bg-[#F8FBFF] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <HelpCircle
                  className="h-5 w-5 text-[#4A89DC]"
                  aria-hidden="true"
                />
                <h3
                  id="tier-tips-modal-title"
                  className="text-sm font-bold text-[#2B4865] sm:text-base"
                >
                  迷った時は？（ランク付けの目安）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTipsOpen(false)}
                aria-label="閉じる"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#7A94B0] transition hover:bg-[#EAF3FE] hover:text-[#2B4865]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 p-5">
              {TIER_ROWS.map((row) => (
                <div
                  key={row.tier}
                  className="flex items-center gap-3 rounded-2xl border border-[#EAF1FA] bg-[#FAFDFE] p-2.5"
                >
                  <span
                    style={{ background: row.bgStyle }}
                    className={`inline-flex h-9 w-22 shrink-0 items-center justify-center gap-1 rounded-xl border border-black/10 px-2 text-xs font-extrabold ${
                      row.isGod
                        ? "text-[#3B2500]"
                        : row.isKusoge
                          ? "text-[#2E2540]"
                          : "text-[#1F2937]"
                    }`}
                  >
                    {row.isGod && (
                      <Crown
                        className="h-3.5 w-3.5 text-[#78350F]"
                        aria-hidden="true"
                      />
                    )}
                    {row.isKusoge && (
                      <ThumbsDown
                        className="h-3.5 w-3.5 text-[#4B3F63]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{row.label}</span>
                  </span>
                  <p className="text-xs leading-relaxed text-[#3B5978] sm:text-[13px]">
                    {row.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-[#E7F0FA] bg-[#F8FBFF] px-5 py-3">
              <button
                type="button"
                onClick={() => setIsTipsOpen(false)}
                className="rounded-full bg-[#4A89DC] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#3B78CA]"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TierBoard;
