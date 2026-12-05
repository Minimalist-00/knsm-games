/**
 * Steam 公式の about_the_game / detailed_description HTML を
 * XSS 安全にサニタイズするユーティリティ。
 *
 * 許可タグ:
 *   p, br, strong, b, em, i, ul, ol, li, h1, h2, h3, h4, img, a, div, span
 *   + Steam が GIF 変換で出力するループ再生用の video / source（https:// のみ）
 *
 * 危険要素（script / style / iframe / object / embed / svg / on*属性 / javascript: 等）はすべて除去する。
 */

const ALLOWED_NON_VOID_TAGS = new Set([
  "p",
  "strong",
  "b",
  "em",
  "i",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "a",
  "div",
  "span",
  "video",
]);

const ALLOWED_VOID_TAGS = new Set(["br", "img", "source"]);

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function extractAttr(attrString: string, attrName: string): string | null {
  const regex = new RegExp(
    `(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`,
    "i"
  );
  const match = attrString.match(regex);
  if (!match) return null;
  const raw = match[1] ?? match[2] ?? match[3] ?? "";
  return decodeBasicEntities(raw).trim();
}

function sanitizeHttpsUrl(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F\s]+/g, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeLinkUrl(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]+/g, "").trim();
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeVideoMimeType(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^video\/(webm|mp4)(?:\s*;\s*codecs\s*=\s*[a-zA-Z0-9.,\s"'-]+)?$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function sanitizeSteamAboutHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  // 1. 危険ブロックとHTMLコメントを中身ごと除去
  let html = rawHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(
      /<(script|style|iframe|object|embed|noscript|svg|math|form|input|textarea|button|select|option|link|meta|base)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ""
    )
    .replace(
      /<(script|style|iframe|object|embed|noscript|svg|math|form|input|textarea|button|select|option|link|meta|base)\b[^>]*\/?>/gi,
      ""
    );

  // 2. タグ単位でホワイトリスト検証・属性サニタイズ（開きタグの整合も追跡）
  const openTagStack: string[] = [];

  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (_full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    const isClosing = slash === "/";

    if (isClosing) {
      if (!ALLOWED_NON_VOID_TAGS.has(tag)) return "";
      const idx = openTagStack.lastIndexOf(tag);
      if (idx === -1) return "";
      openTagStack.splice(idx, 1);
      return `</${tag}>`;
    }

    if (ALLOWED_VOID_TAGS.has(tag)) {
      if (tag === "br") {
        return "<br />";
      }

      if (tag === "img") {
        const safeSrc = sanitizeHttpsUrl(extractAttr(rawAttrs, "src"));
        if (!safeSrc) return "";
        const rawAlt = extractAttr(rawAttrs, "alt") ?? "";
        return `<img src="${escapeAttr(safeSrc)}" alt="${escapeAttr(rawAlt)}" loading="lazy" decoding="async" />`;
      }

      if (tag === "source") {
        if (!openTagStack.includes("video")) return "";
        const safeSrc = sanitizeHttpsUrl(extractAttr(rawAttrs, "src"));
        if (!safeSrc) return "";
        const safeType = sanitizeVideoMimeType(extractAttr(rawAttrs, "type"));
        return safeType
          ? `<source src="${escapeAttr(safeSrc)}" type="${escapeAttr(safeType)}" />`
          : `<source src="${escapeAttr(safeSrc)}" />`;
      }

      return "";
    }

    if (!ALLOWED_NON_VOID_TAGS.has(tag)) {
      return "";
    }

    if (tag === "a") {
      const safeHref = sanitizeLinkUrl(extractAttr(rawAttrs, "href"));
      if (!safeHref) return "";
      openTagStack.push("a");
      return `<a href="${escapeAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`;
    }

    if (tag === "video") {
      const safePoster = sanitizeHttpsUrl(extractAttr(rawAttrs, "poster"));
      openTagStack.push("video");
      return safePoster
        ? `<video autoplay muted loop playsinline poster="${escapeAttr(safePoster)}">`
        : `<video autoplay muted loop playsinline>`;
    }

    openTagStack.push(tag);
    return `<${tag}>`;
  });

  // 未閉じタグを安全に閉じる
  while (openTagStack.length > 0) {
    const unclosed = openTagStack.pop();
    if (unclosed) {
      html += `</${unclosed}>`;
    }
  }

  return html.trim();
}
