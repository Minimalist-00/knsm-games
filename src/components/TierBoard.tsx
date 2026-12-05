"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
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
  Crown,
  GripVertical,
  HelpCircle,
  Loader2,
  Lock,
  Star,
  ThumbsDown,
  Users,
  X,
} from "lucide-react";
import type { GameItem, GameTier, MemberProfile } from "@/types/game";
import {
  ALL_MEMBER_IDS,
  CURRENT_MEMBER_STORAGE_KEY,
  MEMBERS,
  getMemberColor,
} from "@/lib/members";
import {
  TIER_DISPLAY_META,
  calculateAverageTierSummary,
} from "@/lib/tier";
import { MemberAvatar } from "./MemberAvatar";

export interface TierUpdateItem {
  id: number;
  tier: GameTier | null;
  tierOrder: number;
}

export interface TierBoardProps {
  games: GameItem[];
  members: MemberProfile[];
  onGamesTierChange: (updates: TierUpdateItem[]) => void;
  onNotify?: (type: "success" | "error" | "info", message: string) => void;
  currentMemberId?: string | null;
  onMemberTiersChange?: (memberId: string, updates: TierUpdateItem[]) => void;
  onSelectGame?: (game: GameItem) => void;
}

type ContainerId =
  | "tier-GOD"
  | "tier-S"
  | "tier-A"
  | "tier-B"
  | "tier-C"
  | "tier-unassigned";

type ContainerMap = Record<ContainerId, number[]>;

const AVERAGE_VIEW_MODE = "average";
const COMBO_ALL_GAMES = "__all__";

interface MemberComboOption {
  key: string;
  memberIds: string[];
  label: string;
  count: number;
}

function getEffectiveMemberIdsForGame(game: GameItem): string[] {
  const raw =
    game.memberIds && game.memberIds.length > 0
      ? game.memberIds
      : ALL_MEMBER_IDS;
  const set = new Set(raw.filter((id) => ALL_MEMBER_IDS.includes(id)));
  const normalized = ALL_MEMBER_IDS.filter((id) => set.has(id));
  return normalized.length > 0 ? normalized : [...ALL_MEMBER_IDS];
}

function comboKeyFromMemberIds(memberIds: string[]): string {
  return ALL_MEMBER_IDS.filter((id) => memberIds.includes(id)).join("+");
}

function computeGameDisplayAverage(
  game: GameItem,
  targetMemberIds?: string[] | null
): {
  averageScore: number | null;
  averageTier: GameTier | null;
  ratedCount: number;
} {
  if (game.memberTiers && game.memberTiers.length > 0) {
    const scopeIds =
      targetMemberIds && targetMemberIds.length > 0
        ? targetMemberIds
        : getEffectiveMemberIdsForGame(game);
    return calculateAverageTierSummary(game.memberTiers, scopeIds);
  }
  return {
    averageScore:
      typeof game.averageScore === "number" ? game.averageScore : null,
    averageTier: game.averageTier ?? null,
    ratedCount: game.ratedCount ?? 0,
  };
}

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
    label: TIER_DISPLAY_META.GOD.label,
    bgStyle: TIER_DISPLAY_META.GOD.bgStyle,
    description: "殿堂入り。4人の記憶に一生残る別格の体験",
    isGod: true,
    isSmallText: true,
  },
  {
    tier: "S",
    containerId: "tier-S",
    label: TIER_DISPLAY_META.S.label,
    bgStyle: TIER_DISPLAY_META.S.bgStyle,
    description: "文句なしの大当たり。めちゃくちゃ面白かった",
  },
  {
    tier: "A",
    containerId: "tier-A",
    label: TIER_DISPLAY_META.A.label,
    bgStyle: TIER_DISPLAY_META.A.bgStyle,
    description: "良ゲー。普通に楽しく遊べた",
  },
  {
    tier: "B",
    containerId: "tier-B",
    label: TIER_DISPLAY_META.B.label,
    bgStyle: TIER_DISPLAY_META.B.bgStyle,
    description: "まあまあ。悪くはないけど印象は薄め",
  },
  {
    tier: "C",
    containerId: "tier-C",
    label: TIER_DISPLAY_META.C.label,
    bgStyle: TIER_DISPLAY_META.C.bgStyle,
    description: "もう二度とやらない",
    isKusoge: true,
    isSmallText: true,
  },
];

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

function getMemberTierFromGame(
  game: GameItem,
  memberId: string,
  localOverrides?: Map<string, { tier: GameTier | null; tierOrder: number }>
): { tier: GameTier | null; tierOrder: number } {
  const override = localOverrides?.get(`${memberId}:${game.id}`);
  if (override) {
    return override;
  }
  const found = game.memberTiers?.find((item) => item.memberId === memberId);
  if (found) {
    return {
      tier: found.tier ?? null,
      tierOrder: found.tierOrder ?? 0,
    };
  }
  return {
    tier: null,
    tierOrder: 0,
  };
}

function buildContainersForPersonal(
  games: GameItem[],
  memberId: string,
  localOverrides?: Map<string, { tier: GameTier | null; tierOrder: number }>
): ContainerMap {
  const result: ContainerMap = {
    "tier-GOD": [],
    "tier-S": [],
    "tier-A": [],
    "tier-B": [],
    "tier-C": [],
    "tier-unassigned": [],
  };

  const withTier = games.map((game) => ({
    game,
    entry: getMemberTierFromGame(game, memberId, localOverrides),
  }));

  withTier.sort(
    (a, b) => a.entry.tierOrder - b.entry.tierOrder || a.game.id - b.game.id
  );

  for (const { game, entry } of withTier) {
    const containerId = tierToContainerId(entry.tier);
    result[containerId].push(game.id);
  }

  return result;
}

function buildContainersForAverage(
  games: GameItem[],
  targetMemberIds?: string[] | null
): ContainerMap {
  const result: ContainerMap = {
    "tier-GOD": [],
    "tier-S": [],
    "tier-A": [],
    "tier-B": [],
    "tier-C": [],
    "tier-unassigned": [],
  };

  const evaluated = games.map((game) => ({
    game,
    avg: computeGameDisplayAverage(game, targetMemberIds),
  }));

  evaluated.sort((a, b) => {
    const scoreA =
      typeof a.avg.averageScore === "number" ? a.avg.averageScore : -1;
    const scoreB =
      typeof b.avg.averageScore === "number" ? b.avg.averageScore : -1;
    if (scoreB !== scoreA) return scoreB - scoreA;

    if (b.avg.ratedCount !== a.avg.ratedCount) {
      return b.avg.ratedCount - a.avg.ratedCount;
    }

    return a.game.id - b.game.id;
  });

  for (const { game, avg } of evaluated) {
    const hasAverage =
      typeof avg.averageScore === "number" &&
      Number.isFinite(avg.averageScore) &&
      avg.averageTier !== null;
    const containerId = hasAverage
      ? tierToContainerId(avg.averageTier)
      : "tier-unassigned";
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
  disabled: boolean;
  showAverageBadge: boolean;
  averageTargetMemberIds?: string[] | null;
  onSelect?: (game: GameItem) => void;
  justDraggedRef: MutableRefObject<boolean>;
}

function SortableTierTile({
  game,
  disabled,
  showAverageBadge,
  averageTargetMemberIds,
  onSelect,
  justDraggedRef,
}: SortableTierTileProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: game.id, disabled });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const avgInfo = showAverageBadge
    ? computeGameDisplayAverage(game, averageTargetMemberIds)
    : null;
  const hasScore =
    avgInfo !== null &&
    typeof avgInfo.averageScore === "number" &&
    Number.isFinite(avgInfo.averageScore);

  const handleClick = () => {
    if (justDraggedRef.current) return;
    onSelect?.(game);
  };

  const interactiveProps = disabled
    ? onSelect
      ? {
          role: "button" as const,
          tabIndex: 0,
          onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleClick();
            }
          },
        }
      : {}
    : { ...attributes, ...listeners };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...interactiveProps}
      onClick={handleClick}
      data-testid={`tier-tile-${game.steamAppId}`}
      title={
        showAverageBadge && hasScore && avgInfo
          ? `${game.title}（平均 ${avgInfo.averageScore!.toFixed(1)} / ${avgInfo.ratedCount}人評価）`
          : game.title
      }
      className={`group relative w-[98px] sm:w-[132px] shrink-0 select-none rounded-xl border bg-white transition-shadow ${
        disabled ? "" : "touch-none"
      } ${
        isDragging
          ? "border-dashed border-[#68A8F2] bg-[#EFF5FC]/60 opacity-35 shadow-none"
          : disabled
          ? `${
              onSelect ? "cursor-pointer" : "cursor-default"
            } border-[#D8E7F6] shadow-xs hover:border-[#9CC6F5] hover:shadow-sm`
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

        {!disabled && (
          <div className="pointer-events-none absolute left-1 top-1 flex items-center justify-center rounded bg-black/45 p-0.5 text-white/90 opacity-0 transition-opacity group-hover:opacity-100">
            <GripVertical className="h-3 w-3" />
          </div>
        )}

        {showAverageBadge && (
          <div
            data-testid={`tier-avg-badge-${game.steamAppId}`}
            className={`pointer-events-none absolute right-1 top-1 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none shadow-xs ${
              hasScore
                ? "bg-[#1E3550]/85 text-[#FDE047]"
                : "bg-slate-700/75 text-slate-200"
            }`}
          >
            {hasScore && avgInfo ? (
              <>
                <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                <span>{avgInfo.averageScore!.toFixed(1)}</span>
              </>
            ) : (
              <span>未評価</span>
            )}
          </div>
        )}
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
  isEditable: boolean;
  isAverageView: boolean;
  averageTargetMemberIds?: string[] | null;
  onSelectGame?: (game: GameItem) => void;
  justDraggedRef: MutableRefObject<boolean>;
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
  isEditable,
  isAverageView,
  averageTargetMemberIds,
  onSelectGame,
  justDraggedRef,
}: DroppableTierRowProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: containerId,
    disabled: !isEditable,
  });
  const activeHighlight = isEditable && (isOver || isHighlighted);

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
          className={`flex min-h-[84px] flex-1 gap-2 p-2.5 transition-colors sm:min-h-[96px] ${
            itemIds.length === 0
              ? "items-center justify-center"
              : "flex-wrap content-start"
          } ${activeHighlight ? "ring-2 ring-inset ring-[#68A8F2]/50" : ""}`}
        >
          {itemIds.length === 0 ? (
            <span className="text-xs text-[#9BB0C7]">
              {isEditable
                ? "ここにゲームをドロップ"
                : "このランクのゲームはありません"}
            </span>
          ) : (
            itemIds.map((id) => {
              const game = gameMap.get(id);
              if (!game) return null;
              return (
                <SortableTierTile
                  key={id}
                  game={game}
                  disabled={!isEditable}
                  showAverageBadge={isAverageView}
                  averageTargetMemberIds={averageTargetMemberIds}
                  onSelect={onSelectGame}
                  justDraggedRef={justDraggedRef}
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
  totalMemberGames: number;
  gameMap: Map<number, GameItem>;
  isHighlighted: boolean;
  isEditable: boolean;
  isAverageView: boolean;
  averageTargetMemberIds?: string[] | null;
  onSelectGame?: (game: GameItem) => void;
  justDraggedRef: MutableRefObject<boolean>;
}

function DroppableUnassignedArea({
  itemIds,
  totalMemberGames,
  gameMap,
  isHighlighted,
  isEditable,
  isAverageView,
  averageTargetMemberIds,
  onSelectGame,
  justDraggedRef,
}: DroppableUnassignedAreaProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: "tier-unassigned",
    disabled: !isEditable,
  });
  const activeHighlight = isEditable && (isOver || isHighlighted);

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
          {isAverageView
            ? "未評価（まだ誰もランク付けしていません）"
            : isEditable
            ? "未分類（ドラッグしてランク付け）"
            : "未分類"}
        </span>
        <span className="rounded-full bg-[#EFF5FC] px-2 py-0.5 text-[11px] font-semibold text-[#5E7896]">
          {itemIds.length}本
        </span>
      </div>

      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <div
          className={`flex min-h-[84px] gap-2 p-2.5 sm:min-h-[96px] ${
            itemIds.length === 0
              ? "items-center justify-center"
              : "flex-wrap content-start"
          }`}
        >
          {itemIds.length === 0 ? (
            <span className="text-xs text-[#8BA2BC]">
              {totalMemberGames === 0
                ? isAverageView
                  ? "プレイ済みのゲームはありません"
                  : "このメンバーが参加しているプレイ済みゲームはありません"
                : isAverageView
                ? "未評価のゲームはありません"
                : "未分類のゲームはありません"}
            </span>
          ) : (
            itemIds.map((id) => {
              const game = gameMap.get(id);
              if (!game) return null;
              return (
                <SortableTierTile
                  key={id}
                  game={game}
                  disabled={!isEditable}
                  showAverageBadge={isAverageView}
                  averageTargetMemberIds={averageTargetMemberIds}
                  onSelect={onSelectGame}
                  justDraggedRef={justDraggedRef}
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
  members,
  onGamesTierChange,
  onNotify,
  currentMemberId,
  onMemberTiersChange,
  onSelectGame,
}: TierBoardProps) {
  const [storedMemberId, setStoredMemberId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<string>(() =>
    currentMemberId && ALL_MEMBER_IDS.includes(currentMemberId)
      ? currentMemberId
      : MEMBERS[0].id
  );
  const [selectedComboKey, setSelectedComboKey] = useState<string>(() =>
    comboKeyFromMemberIds(ALL_MEMBER_IDS)
  );
  const [localOverrides, setLocalOverrides] = useState<
    Map<string, { tier: GameTier | null; tierOrder: number }>
  >(() => new Map());

  const hasManualSwitchRef = useRef(false);

  useEffect(() => {
    let fromStorage: string | null = null;
    try {
      const raw = window.localStorage.getItem(CURRENT_MEMBER_STORAGE_KEY);
      if (raw && ALL_MEMBER_IDS.includes(raw)) {
        fromStorage = raw;
      }
    } catch {
      // ignore storage errors
    }
    setStoredMemberId(fromStorage);

    const resolved =
      currentMemberId && ALL_MEMBER_IDS.includes(currentMemberId)
        ? currentMemberId
        : fromStorage;

    if (!hasManualSwitchRef.current && resolved) {
      setViewMode(resolved);
    }
  }, [currentMemberId]);

  useEffect(() => {
    setLocalOverrides(new Map());
  }, [games]);

  const activeCurrentMemberId =
    currentMemberId && ALL_MEMBER_IDS.includes(currentMemberId)
      ? currentMemberId
      : storedMemberId ?? MEMBERS[0].id;

  const isAverageView = viewMode === AVERAGE_VIEW_MODE;
  const viewingMemberId = isAverageView ? null : viewMode;
  const isEditable =
    !isAverageView && viewingMemberId === activeCurrentMemberId;

  const displayMembers: MemberProfile[] = useMemo(() => {
    if (members.length > 0) return members;
    return MEMBERS.map((m) => ({
      id: m.id,
      name: m.name,
      color: m.color,
      steamId64: m.steamId64,
      avatarUrl: null,
      profileUrl: "",
      wishlistUrl: "",
    }));
  }, [members]);

  const playedGames = useMemo(
    () => games.filter((g) => g.status === "played"),
    [games]
  );

  // 実際にプレイ済みゲームが1本以上存在する参加メンバー組み合わせ一覧（本数降順）
  const comboOptions: MemberComboOption[] = useMemo(() => {
    const map = new Map<string, { memberIds: string[]; count: number }>();
    for (const game of playedGames) {
      const ids = getEffectiveMemberIdsForGame(game);
      const key = comboKeyFromMemberIds(ids);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { memberIds: ids, count: 1 });
      }
    }

    const memberNameById = new Map(
      displayMembers.map((m) => [m.id, m.name])
    );

    const list: MemberComboOption[] = Array.from(map.entries()).map(
      ([key, info]) => {
        const isAll = info.memberIds.length === ALL_MEMBER_IDS.length;
        const names = info.memberIds
          .map((id) => memberNameById.get(id) ?? id)
          .join("・");
        return {
          key,
          memberIds: info.memberIds,
          label: isAll ? "4人全員" : names,
          count: info.count,
        };
      }
    );

    const allMembersKey = comboKeyFromMemberIds(ALL_MEMBER_IDS);
    list.sort((a, b) => {
      if (a.key === allMembersKey && b.key !== allMembersKey) return -1;
      if (b.key === allMembersKey && a.key !== allMembersKey) return 1;
      if (b.count !== a.count) return b.count - a.count;
      return b.memberIds.length - a.memberIds.length;
    });

    return list;
  }, [playedGames, displayMembers]);

  // 選択中の組み合わせキーが存在しない場合は先頭（4人全員 or 最多組み合わせ）にフォールバック
  const activeComboKey = useMemo(() => {
    if (selectedComboKey === COMBO_ALL_GAMES) return COMBO_ALL_GAMES;
    if (comboOptions.some((c) => c.key === selectedComboKey)) {
      return selectedComboKey;
    }
    return comboOptions[0]?.key ?? COMBO_ALL_GAMES;
  }, [selectedComboKey, comboOptions]);

  const activeComboOption = useMemo(
    () => comboOptions.find((c) => c.key === activeComboKey) ?? null,
    [comboOptions, activeComboKey]
  );

  const averageTargetMemberIds =
    isAverageView && activeComboOption ? activeComboOption.memberIds : null;

  const visibleGames = useMemo(() => {
    if (isAverageView) {
      if (activeComboKey === COMBO_ALL_GAMES) {
        return playedGames;
      }
      return playedGames.filter(
        (game) =>
          comboKeyFromMemberIds(getEffectiveMemberIdsForGame(game)) ===
          activeComboKey
      );
    }
    if (!viewingMemberId) {
      return playedGames;
    }
    return playedGames.filter((game) =>
      getEffectiveMemberIdsForGame(game).includes(viewingMemberId)
    );
  }, [playedGames, isAverageView, activeComboKey, viewingMemberId]);

  const memberGameCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of displayMembers) {
      map.set(m.id, 0);
    }
    for (const game of playedGames) {
      for (const id of getEffectiveMemberIdsForGame(game)) {
        map.set(id, (map.get(id) ?? 0) + 1);
      }
    }
    return map;
  }, [playedGames, displayMembers]);

  const activeOverrides = onMemberTiersChange ? undefined : localOverrides;

  const [containers, setContainers] = useState<ContainerMap>(() =>
    isAverageView || !viewingMemberId
      ? buildContainersForAverage(visibleGames, averageTargetMemberIds)
      : buildContainersForPersonal(visibleGames, viewingMemberId, activeOverrides)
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
  const justDraggedRef = useRef(false);
  const dragResetTimerRef = useRef<number | null>(null);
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
    for (const game of visibleGames) {
      map.set(game.id, game);
    }
    return map;
  }, [visibleGames]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    const rebuilt =
      isAverageView || !viewingMemberId
        ? buildContainersForAverage(visibleGames, averageTargetMemberIds)
        : buildContainersForPersonal(
            visibleGames,
            viewingMemberId,
            activeOverrides
          );
    containersRef.current = rebuilt;
    setContainers(rebuilt);
  }, [
    visibleGames,
    isAverageView,
    viewingMemberId,
    activeOverrides,
    averageTargetMemberIds,
  ]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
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

  const scheduleJustDraggedReset = useCallback(() => {
    if (dragResetTimerRef.current !== null) {
      window.clearTimeout(dragResetTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      dragResetTimerRef.current = window.setTimeout(() => {
        justDraggedRef.current = false;
        dragResetTimerRef.current = null;
      }, 0);
    });
  }, []);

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
      targetMemberId: string,
      changedUpdates: TierUpdateItem[],
      rollbackContainers: ContainerMap,
      rollbackGameMap: Map<number, { tier: GameTier | null; tierOrder: number }>
    ) => {
      if (changedUpdates.length === 0) return;

      if (onMemberTiersChange) {
        onMemberTiersChange(targetMemberId, changedUpdates);
      } else {
        setLocalOverrides((prev) => {
          const next = new Map(prev);
          for (const item of changedUpdates) {
            next.set(`${targetMemberId}:${item.id}`, {
              tier: item.tier,
              tierOrder: item.tierOrder,
            });
          }
          return next;
        });
      }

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
            memberId: targetMemberId,
            items: changedUpdates.map(({ id, tier, tierOrder }) => ({
              gameId: id,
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

          // ロールバック（最新の保存リクエストのみ適用し、古いリクエスト遅延失敗による巻き戻しを防止）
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
            if (onMemberTiersChange) {
              onMemberTiersChange(targetMemberId, rollbackUpdates);
            } else {
              setLocalOverrides((prev) => {
                const next = new Map(prev);
                for (const item of rollbackUpdates) {
                  next.set(`${targetMemberId}:${item.id}`, {
                    tier: item.tier,
                    tierOrder: item.tierOrder,
                  });
                }
                return next;
              });
            }
          }
        }

        const message =
          error instanceof Error ? error.message : "Tier順の保存に失敗しました";
        onNotify?.("error", message);
      }
    },
    [onMemberTiersChange, onNotify]
  );

  // 後方互換prop未使用警告の抑止用（レガシー全体更新が必要な場合のみ参照）
  void onGamesTierChange;

  const captureGameSnapshot = useCallback(
    (targetMemberId: string) => {
      const map = new Map<
        number,
        { tier: GameTier | null; tierOrder: number }
      >();
      for (const game of visibleGames) {
        map.set(
          game.id,
          getMemberTierFromGame(game, targetMemberId, activeOverrides)
        );
      }
      return map;
    },
    [visibleGames, activeOverrides]
  );

  const handleSelectViewMode = useCallback((nextMode: string) => {
    hasManualSwitchRef.current = true;
    setViewMode(nextMode);
  }, []);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      if (!isEditable || !viewingMemberId) return;
      const id = event.active.id;
      if (typeof id !== "number") return;

      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
        dragResetTimerRef.current = null;
      }
      isDraggingRef.current = true;
      justDraggedRef.current = true;
      lastCrossMoveAtRef.current = 0;
      setActiveId(id);
      snapshotRef.current = cloneContainers(containersRef.current);
      prevGamesSnapshotRef.current = captureGameSnapshot(viewingMemberId);
      setOverContainerId(findContainer(containersRef.current, id));
    },
    [isEditable, viewingMemberId, captureGameSnapshot]
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      if (!isEditable) return;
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
    },
    [isEditable]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      isDraggingRef.current = false;
      scheduleJustDraggedReset();
      setActiveId(null);
      setOverContainerId(null);

      const initialSnapshot = snapshotRef.current;
      const rollbackGameMap = prevGamesSnapshotRef.current;
      snapshotRef.current = null;

      if (!isEditable || !viewingMemberId || !over || typeof active.id !== "number") {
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
        void persistUpdates(
          viewingMemberId,
          changedUpdates,
          initialSnapshot,
          rollbackGameMap
        );
      }
    },
    [isEditable, viewingMemberId, persistUpdates, scheduleJustDraggedReset]
  );

  const handleDragCancel = useCallback(() => {
    isDraggingRef.current = false;
    scheduleJustDraggedReset();
    setActiveId(null);
    setOverContainerId(null);

    if (snapshotRef.current) {
      containersRef.current = snapshotRef.current;
      setContainers(snapshotRef.current);
      snapshotRef.current = null;
    }
  }, [scheduleJustDraggedReset]);

  const activeGame = activeId !== null ? gameMap.get(activeId) ?? null : null;
  const viewingMemberProfile = viewingMemberId
    ? displayMembers.find((m) => m.id === viewingMemberId) ?? null
    : null;
  const currentViewSummaryLabel = isAverageView
    ? activeComboOption
      ? `${activeComboOption.label}の平均`
      : "全ゲームの平均"
    : viewingMemberProfile
    ? `${viewingMemberProfile.name}のTier表`
    : "Tier表";

  return (
    <div className="space-y-3.5">
      <div className="space-y-2.5 px-0.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* 個人別 Tier 表 ＆ みんなの平均 切り替えバー */}
            <div
              data-testid="tier-view-switcher"
              aria-label="Tier表の表示切り替え"
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-[#DCE8F6] bg-white px-2 py-1.5 shadow-2xs sm:gap-1.5 sm:rounded-full sm:px-2.5"
            >
              {displayMembers.map((member) => {
                const isSelected = viewMode === member.id;
                const isMe = member.id === activeCurrentMemberId;
                const count = memberGameCounts.get(member.id) ?? 0;
                return (
                  <button
                    key={member.id}
                    type="button"
                    data-testid={`tier-view-member-${member.id}`}
                    onClick={() => handleSelectViewMode(member.id)}
                    aria-pressed={isSelected}
                    title={`${member.name}のTier表（${count}本・${isMe ? "自分・編集可" : "閲覧専用"}）`}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold transition active:scale-[0.97] ${
                      isSelected
                        ? "bg-[#EAF3FE] text-[#1E3A5F] ring-1 ring-[#7CB9F7]"
                        : "text-[#5E7896] hover:bg-[#F4F8FD] hover:text-[#2B4865]"
                    }`}
                  >
                    <MemberAvatar
                      member={member}
                      size="xs"
                      active={isSelected}
                      readOnly
                    />
                    <span>{member.name}</span>
                    {isMe && (
                      <span className="rounded-full bg-[#4A89DC]/15 px-1.5 py-0.2 text-[10px] font-bold text-[#2B5D95]">
                        自分
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        isSelected ? "text-[#3B6EA8]" : "text-[#8BA4BF]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              <div className="mx-0.5 h-4 w-px bg-[#E2ECF7]" aria-hidden="true" />

              <button
                type="button"
                data-testid="tier-view-average"
                onClick={() => handleSelectViewMode(AVERAGE_VIEW_MODE)}
                aria-pressed={isAverageView}
                title="参加メンバーの組み合わせごとに平均スコアで並べる総合Tier表"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition active:scale-[0.97] ${
                  isAverageView
                    ? "bg-[#4A89DC] text-white shadow-2xs"
                    : "text-[#4A6887] hover:bg-[#F4F8FD] hover:text-[#2B4865]"
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>みんなの平均</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="tier-tips-button"
              onClick={() => setIsTipsOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-white px-3 py-1.5 text-xs font-semibold text-[#4A6887] shadow-2xs transition hover:border-[#8EC5FC] hover:bg-[#EAF3FE] hover:text-[#2B5D95] active:scale-[0.98]"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#4A89DC]" aria-hidden="true" />
              <span>迷った時は？</span>
            </button>
          </div>

          <div
            className="flex min-h-[24px] items-center gap-2 text-xs font-medium"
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

        {/* みんなの平均モード時：実在する参加メンバー組み合わせピッカー */}
        {isAverageView && comboOptions.length > 0 && (
          <div
            data-testid="tier-combo-switcher"
            aria-label="組み合わせで絞り込み"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#DCE8F6] bg-[#F7FAFE] px-3 py-2"
          >
            <span className="mr-0.5 text-[11px] font-bold text-[#5B7896]">
              組み合わせ:
            </span>
            {comboOptions.map((combo) => {
              const isSelected = activeComboKey === combo.key;
              const comboMembers = combo.memberIds
                .map((id) => displayMembers.find((m) => m.id === id))
                .filter((m): m is MemberProfile => Boolean(m));
              const isAllFour =
                combo.memberIds.length === ALL_MEMBER_IDS.length;

              return (
                <button
                  key={combo.key}
                  type="button"
                  data-testid={`tier-combo-${combo.key}`}
                  onClick={() => setSelectedComboKey(combo.key)}
                  aria-pressed={isSelected}
                  title={`${combo.label}（${combo.count}本）`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition active:scale-[0.97] ${
                    isSelected
                      ? "border-[#68A8F2] bg-[#EAF3FE] text-[#1E3A5F] shadow-2xs ring-1 ring-[#68A8F2]/40"
                      : "border-[#DCE8F6] bg-white text-[#4A6887] hover:border-[#9CC6F5] hover:bg-[#F3F8FE]"
                  }`}
                >
                  <span className="flex items-center -space-x-1.5">
                    {comboMembers.map((member) => {
                      const memberColor =
                        member.color || getMemberColor(member.id);
                      return (
                        <span
                          key={member.id}
                          className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5EFFB] text-[9px] font-bold text-[#3B5B7C]"
                          style={{
                            boxShadow: `0 0 0 1.5px ${memberColor}`,
                          }}
                        >
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>{member.name.slice(0, 1)}</span>
                          )}
                        </span>
                      );
                    })}
                  </span>
                  {isAllFour && <span>全員</span>}
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                      isSelected
                        ? "bg-[#4A89DC] text-white"
                        : "bg-[#EFF5FC] text-[#5E7896]"
                    }`}
                  >
                    {combo.count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="tier-combo-all"
              onClick={() => setSelectedComboKey(COMBO_ALL_GAMES)}
              aria-pressed={activeComboKey === COMBO_ALL_GAMES}
              title={`組み合わせを問わず全プレイ済みゲームを表示（${playedGames.length}本）`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition active:scale-[0.97] ${
                activeComboKey === COMBO_ALL_GAMES
                  ? "border-[#68A8F2] bg-[#EAF3FE] text-[#1E3A5F] shadow-2xs ring-1 ring-[#68A8F2]/40"
                  : "border-[#DCE8F6] bg-white text-[#5E7896] hover:border-[#9CC6F5] hover:bg-[#F3F8FE]"
              }`}
            >
              <span>すべて</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                  activeComboKey === COMBO_ALL_GAMES
                    ? "bg-[#4A89DC] text-white"
                    : "bg-[#EFF5FC] text-[#5E7896]"
                }`}
              >
                {playedGames.length}
              </span>
            </button>
          </div>
        )}

        {/* 現在表示中のビュー名・対象本数・編集可否の明確なステータス行 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            data-testid="tier-filtered-count"
            className="inline-flex items-center gap-1.5 font-bold text-[#2B4865]"
          >
            <span>{currentViewSummaryLabel}</span>
            <span className="rounded-full bg-[#EAF3FE] px-2 py-0.5 text-[11px] font-bold text-[#2B5D95] tabular-nums">
              {visibleGames.length}本
            </span>
          </span>

          {!isEditable && (
            <span
              data-testid="tier-readonly-badge"
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE8F6] bg-[#F8FBFF] px-2 py-0.5 text-[11px] font-semibold text-[#5B7896]"
            >
              <Lock className="h-3 w-3 text-[#7A94B0]" aria-hidden="true" />
              <span>閲覧専用</span>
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
                isEditable &&
                activeId !== null &&
                overContainerId === row.containerId
              }
              isEditable={isEditable}
              isAverageView={isAverageView}
              averageTargetMemberIds={averageTargetMemberIds}
              onSelectGame={onSelectGame}
              justDraggedRef={justDraggedRef}
            />
          ))}
        </div>

        <DroppableUnassignedArea
          itemIds={containers["tier-unassigned"]}
          totalMemberGames={visibleGames.length}
          gameMap={gameMap}
          isHighlighted={
            isEditable &&
            activeId !== null &&
            overContainerId === "tier-unassigned"
          }
          isEditable={isEditable}
          isAverageView={isAverageView}
          averageTargetMemberIds={averageTargetMemberIds}
          onSelectGame={onSelectGame}
          justDraggedRef={justDraggedRef}
        />

        <DragOverlay dropAnimation={null}>
          {activeGame && isEditable ? <TierTileOverlay game={activeGame} /> : null}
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
            className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#D8E7F6] bg-white shadow-[0_24px_60px_-12px_rgba(30,53,80,0.38)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7F0FA] bg-[#F8FBFF] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <HelpCircle
                  className="h-6 w-6 text-[#4A89DC]"
                  aria-hidden="true"
                />
                <h3
                  id="tier-tips-modal-title"
                  className="text-base font-bold text-[#2B4865] sm:text-lg"
                >
                  迷った時は？（ランク付けの目安）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTipsOpen(false)}
                aria-label="閉じる"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#7A94B0] transition hover:bg-[#EAF3FE] hover:text-[#2B4865]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 p-6">
              {TIER_ROWS.map((row) => (
                <div
                  key={row.tier}
                  className="flex items-center gap-4 rounded-2xl border border-[#EAF1FA] bg-[#FAFDFE] p-3.5"
                >
                  <span
                    style={{ background: row.bgStyle }}
                    className={`inline-flex h-11 w-24 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-black/10 px-2.5 text-xs font-extrabold sm:w-28 sm:text-sm ${
                      row.isGod
                        ? "text-[#3B2500]"
                        : row.isKusoge
                          ? "text-[#2E2540]"
                          : "text-[#1F2937]"
                    }`}
                  >
                    {row.isGod && (
                      <Crown
                        className="h-4 w-4 text-[#78350F]"
                        aria-hidden="true"
                      />
                    )}
                    {row.isKusoge && (
                      <ThumbsDown
                        className="h-4 w-4 text-[#4B3F63]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{row.label}</span>
                  </span>
                  <p className="text-sm font-bold leading-relaxed text-[#2B4865] sm:text-[15px]">
                    {row.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-[#E7F0FA] bg-[#F8FBFF] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setIsTipsOpen(false)}
                className="rounded-full bg-[#4A89DC] px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#3B78CA]"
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
