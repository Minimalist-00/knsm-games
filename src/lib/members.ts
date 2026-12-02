export interface MemberConfig {
  id: string;
  name: string;
  steamId64: string;
  vanityId?: string;
}

export interface MemberProfile {
  id: string;
  name: string;
  steamId64: string;
  avatarUrl: string | null;
  profileUrl: string;
  wishlistUrl: string;
}

/**
 * KNSM メンバー定義（K → N → S → M の順で一元管理）
 */
export const MEMBERS: MemberConfig[] = [
  {
    id: "member_1",
    name: "けい",
    steamId64: "76561198244561056",
    vanityId: "kei010101",
  },
  {
    id: "member_3",
    name: "のりすけ",
    steamId64: "76561199023367729",
  },
  {
    id: "member_2",
    name: "せろり",
    steamId64: "76561199181735276",
  },
  {
    id: "member_4",
    name: "まつしろ",
    steamId64: "76561198181251043",
  },
];

export const ALL_MEMBER_IDS = MEMBERS.map((m) => m.id);

/**
 * Steam 関連 URL / API エンドポイントの一元ビルダー
 */
export const STEAM_MEMBER_URLS = {
  profile: (member: MemberConfig) =>
    member.vanityId
      ? `https://steamcommunity.com/id/${member.vanityId}/`
      : `https://steamcommunity.com/profiles/${member.steamId64}/`,
  profileXml: (member: MemberConfig) =>
    `${STEAM_MEMBER_URLS.profile(member)}?xml=1`,
  wishlistPage: (member: MemberConfig) =>
    `https://store.steampowered.com/wishlist/profiles/${member.steamId64}/`,
  wishlistApi: (member: MemberConfig) =>
    `https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${member.steamId64}`,
} as const;

const FETCH_HEADERS = {
  "User-Agent": "KNSM-NextPlay/1.0",
  "Accept-Language": "ja,en;q=0.5",
};

function extractXmlTag(xml: string, tag: string): string | null {
  const cdataRegex = new RegExp(
    `<${tag}>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`,
    "i"
  );
  const cdataMatch = xml.match(cdataRegex);
  if (cdataMatch?.[1]?.trim()) {
    return cdataMatch[1].trim();
  }

  const plainRegex = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i");
  const plainMatch = xml.match(plainRegex);
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim();
  }

  return null;
}

function extractMetaContent(html: string, property: string): string | null {
  const regex1 = new RegExp(
    `<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const m1 = html.match(regex1);
  if (m1?.[1]?.trim()) return m1[1].trim();

  const regex2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`,
    "i"
  );
  const m2 = html.match(regex2);
  if (m2?.[1]?.trim()) return m2[1].trim();

  return null;
}

async function fetchSingleMember(member: MemberConfig): Promise<MemberProfile> {
  const profileUrl = STEAM_MEMBER_URLS.profile(member);
  const wishlistUrl = STEAM_MEMBER_URLS.wishlistPage(member);

  // 1. Steam XML API (?xml=1)
  try {
    const xmlRes = await fetch(STEAM_MEMBER_URLS.profileXml(member), {
      headers: FETCH_HEADERS,
      next: { revalidate: 86400 },
    });

    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const avatarUrl =
        extractXmlTag(xml, "avatarMedium") || extractXmlTag(xml, "avatarFull");

      if (avatarUrl) {
        return {
          id: member.id,
          name: member.name,
          steamId64: member.steamId64,
          avatarUrl,
          profileUrl,
          wishlistUrl,
        };
      }
    }
  } catch (err) {
    console.warn(`[members] XML fetch failed for ${member.id}:`, err);
  }

  // 2. HTML フォールバック (og:image)
  try {
    const htmlRes = await fetch(profileUrl, {
      headers: FETCH_HEADERS,
      next: { revalidate: 86400 },
    });

    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const ogImage = extractMetaContent(html, "og:image");

      if (ogImage) {
        return {
          id: member.id,
          name: member.name,
          steamId64: member.steamId64,
          avatarUrl: ogImage,
          profileUrl,
          wishlistUrl,
        };
      }
    }
  } catch (err) {
    console.warn(`[members] HTML fallback failed for ${member.id}:`, err);
  }

  // 3. 最終フォールバック（頭文字アイコン）
  return {
    id: member.id,
    name: member.name,
    steamId64: member.steamId64,
    avatarUrl: null,
    profileUrl,
    wishlistUrl,
  };
}

export async function fetchAllMembers(): Promise<MemberProfile[]> {
  return Promise.all(MEMBERS.map((m) => fetchSingleMember(m)));
}

interface RawWishlistResponse {
  response?: {
    items?: Array<{ appid: number }>;
  };
}

async function fetchSingleMemberWishlist(
  member: MemberConfig
): Promise<number[]> {
  try {
    const res = await fetch(STEAM_MEMBER_URLS.wishlistApi(member), {
      headers: FETCH_HEADERS,
      next: { revalidate: 1800 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as RawWishlistResponse;
    const items = data?.response?.items ?? [];
    return items
      .map((item) => item.appid)
      .filter((id): id is number => typeof id === "number" && id > 0);
  } catch (err) {
    console.warn(`[wishlist] fetch failed for ${member.id}:`, err);
    return [];
  }
}

/**
 * 全メンバーの Steam ウィッシュリスト AppID 一覧を memberId -> appId[] で返す
 */
export async function fetchAllMemberWishlists(): Promise<
  Record<string, number[]>
> {
  const entries = await Promise.all(
    MEMBERS.map(async (m) => [m.id, await fetchSingleMemberWishlist(m)] as const)
  );
  return Object.fromEntries(entries);
}
