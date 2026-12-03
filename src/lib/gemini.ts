const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSION = 768;
const EMBEDDING_BATCH_SIZE = 25;

const FLASH_MODELS = ["gemini-3.5-flash-lite", "gemini-3-flash-preview"] as const;

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return key;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildGameEmbeddingText(input: {
  title: string;
  genres?: string[];
  categories?: string[];
  tags?: string[];
  shortDescription?: string;
}): string {
  const parts: string[] = [`タイトル: ${input.title.trim()}`];
  if (input.genres && input.genres.length > 0) {
    parts.push(`ジャンル: ${input.genres.join(", ")}`);
  }
  if (input.tags && input.tags.length > 0) {
    parts.push(`タグ: ${input.tags.slice(0, 12).join(", ")}`);
  }
  if (input.categories && input.categories.length > 0) {
    parts.push(`機能: ${input.categories.slice(0, 8).join(", ")}`);
  }
  if (input.shortDescription && input.shortDescription.trim()) {
    const clean = input.shortDescription
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 280);
    if (clean) {
      parts.push(`説明: ${clean}`);
    }
  }
  return parts.join("\n");
}

interface BatchEmbedResponse {
  embeddings?: Array<{ values?: number[] }>;
  error?: { code?: number; message?: string; status?: string };
}

/**
 * Gemini Embedding API (gemini-embedding-001, 768次元) でテキスト配列を一括ベクトル化する。
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const apiKey = getGeminiApiKey();
  const allVectors: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const chunk = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const url = `${GEMINI_API_BASE}/${EMBEDDING_MODEL}:batchEmbedContents?key=${encodeURIComponent(
      apiKey
    )}`;

    const payload = {
      requests: chunk.map((text) => ({
        model: `models/${EMBEDDING_MODEL}`,
        content: {
          parts: [{ text: text.trim() || "ゲーム" }],
        },
        outputDimensionality: EMBEDDING_DIMENSION,
      })),
    };

    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(30000),
        });

        if (res.status === 429 || res.status >= 500) {
          const retryText = await res.text().catch(() => "");
          lastError = new Error(
            `Gemini Embedding API ${res.status}: ${retryText.slice(0, 240)}`
          );
          const delayMatch = retryText.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
          const delaySec = delayMatch ? Number.parseInt(delayMatch[1], 10) : null;
          if (
            (delaySec !== null && delaySec > 120) ||
            /per\s*day|FreeTier|PerDay/i.test(retryText)
          ) {
            throw lastError;
          }
          const serverWaitMs = delaySec !== null ? (delaySec + 2) * 1000 : null;
          const fallbackWaitMs =
            res.status === 429
              ? Math.min(65000, 15000 * (attempt + 1))
              : Math.min(30000, 1500 * Math.pow(2, attempt));
          const waitMs = serverWaitMs ?? fallbackWaitMs;
          console.warn(
            `[embedTexts] HTTP ${res.status}, retrying in ${Math.round(
              waitMs / 1000
            )}s (attempt ${attempt + 1}/6)`
          );
          await sleep(waitMs);
          continue;
        }

        const data = (await res.json()) as BatchEmbedResponse;
        if (!res.ok || !data.embeddings || data.embeddings.length !== chunk.length) {
          throw new Error(
            data.error?.message ||
              `Gemini Embedding failed with status ${res.status}`
          );
        }

        for (const item of data.embeddings) {
          if (!item.values || item.values.length !== EMBEDDING_DIMENSION) {
            throw new Error(
              `Unexpected embedding dimension: ${item.values?.length}`
            );
          }
          allVectors.push(item.values);
        }

        lastError = null;
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < 4) {
          await sleep(1500 * Math.pow(2, attempt));
        }
      }
    }

    if (lastError) {
      throw lastError;
    }

    // 無料枠 TPM/RPM バースト回避
    if (i + EMBEDDING_BATCH_SIZE < texts.length) {
      await sleep(1800);
    }
  }

  return allVectors;
}

interface GenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

/**
 * Gemini Flash 無料枠モデルで JSON レスポンスを生成する（フォールバック付き）。
 */
export async function generateJsonWithFlash<T>(prompt: string): Promise<T> {
  const apiKey = getGeminiApiKey();
  let lastError: Error | null = null;

  for (const model of FLASH_MODELS) {
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.3,
            },
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (res.status === 429 || res.status >= 500) {
          lastError = new Error(`Gemini ${model} ${res.status}`);
          await sleep(1500 * Math.pow(2, attempt));
          continue;
        }

        const data = (await res.json()) as GenerateContentResponse;
        if (!res.ok) {
          lastError = new Error(
            data.error?.message || `Gemini ${model} status ${res.status}`
          );
          break; // 404等は次のフォールバックモデルへ
        }

        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!rawText) {
          throw new Error(`Empty response from ${model}`);
        }

        const cleaned = rawText
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```$/i, "")
          .trim();

        return JSON.parse(cleaned) as T;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < 2) {
          await sleep(1000 * (attempt + 1));
        }
      }
    }
  }

  throw lastError ?? new Error("Gemini Flash generation failed");
}
