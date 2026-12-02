export interface SteamSearchItem {
  appId: number;
  name: string;
  tinyImage: string;
  priceFinal: number | null;
  priceInitial: number | null;
  discountPercent: number;
}

export interface SteamGameDetails {
  steamAppId: number;
  title: string;
  headerImage: string;
  storeUrl: string;
  genres: string[];
  categories: string[];
  isFree: boolean;
  priceInitial: number | null;
  priceFinal: number | null;
  discountPercent: number;
  comingSoon: boolean;
  releaseDateText: string;
}

const STEAM_HEADERS = {
  "Accept-Language": "ja,en;q=0.5",
  "User-Agent": "KNSM-Games/1.0",
};

/**
 * Steam URL または AppID 文字列から AppID (正の整数) を抽出する。
 */
export function extractSteamAppId(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 純粋な数字のみ
  if (/^\d+$/.test(trimmed)) {
    const id = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  // Steam ストアURL (例: https://store.steampowered.com/app/1169040/Necesse/)
  const match = trimmed.match(/store\.steampowered\.com\/app\/(\d+)/i);
  if (match && match[1]) {
    const id = Number.parseInt(match[1], 10);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  return null;
}

interface RawStoreSearchItem {
  id: number;
  name: string;
  tiny_image?: string;
  price?: {
    currency?: string;
    initial?: number;
    final?: number;
  };
}

interface RawStoreSearchResponse {
  total?: number;
  items?: RawStoreSearchItem[];
}

export async function searchSteamGames(query: string): Promise<SteamSearchItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
    trimmed
  )}&l=japanese&cc=jp`;

  const res = await fetch(url, {
    headers: STEAM_HEADERS,
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Steam search API failed with status ${res.status}`);
  }

  const data = (await res.json()) as RawStoreSearchResponse;
  const items = Array.isArray(data.items) ? data.items : [];

  return items.slice(0, 8).map((item) => {
    const initial =
      typeof item.price?.initial === "number"
        ? Math.round(item.price.initial / 100)
        : null;
    const final =
      typeof item.price?.final === "number"
        ? Math.round(item.price.final / 100)
        : null;
    const discountPercent =
      initial && final !== null && initial > 0 && final < initial
        ? Math.round(((initial - final) / initial) * 100)
        : 0;

    return {
      appId: item.id,
      name: item.name,
      tinyImage:
        item.tiny_image ||
        `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.id}/capsule_231x87.jpg`,
      priceInitial: initial,
      priceFinal: final,
      discountPercent,
    };
  });
}

interface RawAppDetailsData {
  name?: string;
  steam_appid?: number;
  is_free?: boolean;
  header_image?: string;
  price_overview?: {
    currency?: string;
    initial?: number;
    final?: number;
    discount_percent?: number;
  };
  genres?: Array<{ id?: string; description?: string }>;
  categories?: Array<{ id?: number; description?: string }>;
  release_date?: {
    coming_soon?: boolean;
    date?: string;
  };
}

interface RawAppDetailsResponse {
  [appId: string]: {
    success: boolean;
    data?: RawAppDetailsData;
  };
}

export async function fetchSteamAppDetails(
  appId: number
): Promise<SteamGameDetails | null> {
  const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=jp&l=japanese`;

  const res = await fetch(url, {
    headers: STEAM_HEADERS,
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Steam appdetails API failed with status ${res.status}`);
  }

  const json = (await res.json()) as RawAppDetailsResponse;
  const entry = json[String(appId)];

  if (!entry || !entry.success || !entry.data) {
    return null;
  }

  const d = entry.data;
  const isFree = Boolean(d.is_free);
  const comingSoon = Boolean(d.release_date?.coming_soon);
  const rawDate = d.release_date?.date?.trim() ?? "";
  const releaseDateText = rawDate.length > 0 ? rawDate : "None";

  let priceInitial: number | null = null;
  let priceFinal: number | null = null;
  let discountPercent = 0;

  if (isFree) {
    priceInitial = 0;
    priceFinal = 0;
    discountPercent = 0;
  } else if (d.price_overview) {
    priceInitial =
      typeof d.price_overview.initial === "number"
        ? Math.round(d.price_overview.initial / 100)
        : null;
    priceFinal =
      typeof d.price_overview.final === "number"
        ? Math.round(d.price_overview.final / 100)
        : null;
    discountPercent =
      typeof d.price_overview.discount_percent === "number"
        ? d.price_overview.discount_percent
        : 0;
  }

  const genres = Array.from(
    new Set(
      (d.genres ?? [])
        .map((g) => g.description?.trim())
        .filter((v): v is string => Boolean(v))
    )
  );

  const categories = Array.from(
    new Set(
      (d.categories ?? [])
        .map((c) => c.description?.trim())
        .filter((v): v is string => Boolean(v))
    )
  );

  const resolvedAppId = d.steam_appid ?? appId;

  return {
    steamAppId: resolvedAppId,
    title: d.name?.trim() || `Steam App ${resolvedAppId}`,
    headerImage:
      d.header_image ||
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${resolvedAppId}/header.jpg`,
    storeUrl: `https://store.steampowered.com/app/${resolvedAppId}/`,
    genres,
    categories,
    isFree,
    priceInitial,
    priceFinal,
    discountPercent,
    comingSoon,
    releaseDateText,
  };
}
