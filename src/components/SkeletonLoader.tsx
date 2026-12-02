"use client";

export function CardGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      aria-label="読み込み中"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs"
        >
          {/* サムネイル 460:215 */}
          <div className="aspect-[460/215] w-full skeleton-shimmer" />
          {/* 本文 */}
          <div className="space-y-3 p-4">
            <div className="space-y-2">
              <div className="h-4 w-4/5 rounded-md skeleton-shimmer" />
              <div className="h-5 w-1/3 rounded-md skeleton-shimmer" />
            </div>
            <div className="h-9 w-full rounded-xl skeleton-shimmer" />
            <div className="flex gap-1.5">
              <div className="h-5 w-16 rounded-full skeleton-shimmer" />
              <div className="h-5 w-20 rounded-full skeleton-shimmer" />
              <div className="h-5 w-14 rounded-full skeleton-shimmer" />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-stone-100">
              <div className="h-8 w-32 rounded-xl skeleton-shimmer" />
              <div className="flex gap-1.5">
                <div className="h-8 w-8 rounded-xl skeleton-shimmer" />
                <div className="h-8 w-8 rounded-xl skeleton-shimmer" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function FullPageSkeleton() {
  return (
    <div className="space-y-5" data-testid="full-page-skeleton">
      {/* タブ＋フィルターバーのスケルトン */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <div className="h-10 w-36 rounded-xl skeleton-shimmer" />
          <div className="h-10 w-32 rounded-xl skeleton-shimmer" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-36 rounded-xl skeleton-shimmer" />
        </div>
      </div>

      {/* カードグリッドのスケルトン */}
      <CardGridSkeleton count={8} />
    </div>
  );
}
