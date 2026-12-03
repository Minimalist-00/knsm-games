export interface MemberConfig {
  id: string;
  name: string;
  color: string;
  steamId64: string;
  vanityId?: string;
}

export interface MemberProfile {
  id: string;
  name: string;
  color: string;
  steamId64: string;
  avatarUrl: string | null;
  profileUrl: string;
  wishlistUrl: string;
}

/**
 * KNSM メンバー定義（K → N → S → M の順で一元管理）
 * ※ id は既存DBの member_ids との互換性を維持（けい: member_1, のりすけ: member_3, せろり: member_2, まつしろ: member_4）
 */
export const MEMBERS: MemberConfig[] = [
  {
    id: "member_1",
    name: "けい",
    color: "#3B82F6", // 青
    steamId64: "76561198244561056",
    vanityId: "kei010101",
  },
  {
    id: "member_3",
    name: "のりすけ",
    color: "#F97316", // オレンジ
    steamId64: "76561199023367729",
  },
  {
    id: "member_2",
    name: "せろり",
    color: "#22C55E", // 緑
    steamId64: "76561199181735276",
  },
  {
    id: "member_4",
    name: "まつしろ",
    color: "#EF4444", // 赤
    steamId64: "76561198181251043",
  },
];

export const ALL_MEMBER_IDS = MEMBERS.map((m) => m.id);

export const MEMBER_COLOR_MAP: Record<string, string> = Object.fromEntries(
  MEMBERS.map((m) => [m.id, m.color])
);

export function getMemberColor(memberId: string): string {
  return MEMBER_COLOR_MAP[memberId] ?? "#3B82F6";
}

export interface MemberCommentStyle {
  bg: string;
  border: string;
  text: string;
  ring: string;
}

export const MEMBER_COMMENT_STYLES: Record<string, MemberCommentStyle> = {
  member_1: {
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1E3A8A",
    ring: "#3B82F6",
  },
  member_3: {
    bg: "#FFF7ED",
    border: "#FED7AA",
    text: "#9A3412",
    ring: "#F97316",
  },
  member_2: {
    bg: "#F0FDF4",
    border: "#BBF7D0",
    text: "#166534",
    ring: "#22C55E",
  },
  member_4: {
    bg: "#FEF2F2",
    border: "#FECACA",
    text: "#991B1B",
    ring: "#EF4444",
  },
};

export function getMemberCommentStyle(memberId: string): MemberCommentStyle {
  return MEMBER_COMMENT_STYLES[memberId] ?? MEMBER_COMMENT_STYLES.member_1;
}

export const CURRENT_MEMBER_STORAGE_KEY = "knsm_current_member_id";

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
    member.vanityId
      ? `https://store.steampowered.com/wishlist/id/${member.vanityId}/`
      : `https://store.steampowered.com/wishlist/profiles/${member.steamId64}/`,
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
          color: member.color,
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
          color: member.color,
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
    color: member.color,
    steamId64: member.steamId64,
    avatarUrl: null,
    profileUrl,
    wishlistUrl,
  };
}

export async function fetchAllMembers(): Promise<MemberProfile[]> {
  return Promise.all(MEMBERS.map((m) => fetchSingleMember(m)));
}
