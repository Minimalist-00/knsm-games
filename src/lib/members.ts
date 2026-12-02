export interface MemberConfig {
  id: string;
  url: string;
  fallbackName: string;
}

export interface MemberProfile {
  id: string;
  name: string;
  avatarUrl: string | null;
  profileUrl: string;
}

export const MEMBERS: MemberConfig[] = [
  {
    id: "member_1",
    url: "https://steamcommunity.com/id/kei010101/",
    fallbackName: "M1",
  },
  {
    id: "member_2",
    url: "https://steamcommunity.com/profiles/76561199181735276",
    fallbackName: "M2",
  },
  {
    id: "member_3",
    url: "https://steamcommunity.com/profiles/76561199023367729",
    fallbackName: "M3",
  },
  {
    id: "member_4",
    url: "https://steamcommunity.com/profiles/76561198181251043",
    fallbackName: "M4",
  },
];

export const ALL_MEMBER_IDS = MEMBERS.map((m) => m.id);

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
  const baseUrl = member.url.replace(/\/+$/, "");

  // 1. Steam XML API (?xml=1)
  try {
    const xmlRes = await fetch(`${baseUrl}/?xml=1`, {
      headers: FETCH_HEADERS,
      next: { revalidate: 86400 },
    });

    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const avatarUrl =
        extractXmlTag(xml, "avatarMedium") || extractXmlTag(xml, "avatarFull");
      const steamName = extractXmlTag(xml, "steamID");

      if (avatarUrl) {
        return {
          id: member.id,
          name: steamName || member.fallbackName,
          avatarUrl,
          profileUrl: member.url,
        };
      }
    }
  } catch (err) {
    console.warn(`[members] XML fetch failed for ${member.id}:`, err);
  }

  // 2. HTML フォールバック (og:image / og:title)
  try {
    const htmlRes = await fetch(baseUrl, {
      headers: FETCH_HEADERS,
      next: { revalidate: 86400 },
    });

    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const ogImage = extractMetaContent(html, "og:image");
      const ogTitle = extractMetaContent(html, "og:title");
      const cleanName = ogTitle
        ?.replace(/^Steam Community\s*::\s*/i, "")
        .trim();

      if (ogImage) {
        return {
          id: member.id,
          name: cleanName || member.fallbackName,
          avatarUrl: ogImage,
          profileUrl: member.url,
        };
      }
    }
  } catch (err) {
    console.warn(`[members] HTML fallback failed for ${member.id}:`, err);
  }

  // 3. 最終フォールバック（頭文字アイコン）
  return {
    id: member.id,
    name: member.fallbackName,
    avatarUrl: null,
    profileUrl: member.url,
  };
}

export async function fetchAllMembers(): Promise<MemberProfile[]> {
  return Promise.all(MEMBERS.map((m) => fetchSingleMember(m)));
}
