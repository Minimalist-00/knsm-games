import type { GameItem } from "@/types/game";

/**
 * 検索用の文字列正規化:
 * - NFKC正規化（半角カナ→全角カナ、全角英数→半角英数など）
 * - 英字を小文字化
 * - 全角カタカナ（ァ-ヶ）をひらがな（ぁ-ゖ）へ変換
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u30A1-\u30F6]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0x60)
    );
}

/**
 * 空白区切り AND 検索で GameItem がキーワードに一致するか判定する。
 * 対象フィールド: title, memo, memberMemos, userTags, genres, categories
 */
export function matchesGameSearch(game: GameItem, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  const tokens = trimmed
    .split(/\s+/)
    .map((token) => normalizeSearchText(token))
    .filter((token) => token.length > 0);

  if (tokens.length === 0) return true;

  const rawFields: string[] = [
    game.title ?? "",
    game.memo ?? "",
    ...Object.values(game.memberMemos ?? {}),
    ...(game.userTags ?? []),
    ...(game.genres ?? []),
    ...(game.categories ?? []),
  ];

  const normalizedFields = rawFields
    .map((field) => normalizeSearchText(field))
    .filter((field) => field.length > 0);

  if (normalizedFields.length === 0) return false;

  return tokens.every((token) =>
    normalizedFields.some((field) => field.includes(token))
  );
}
