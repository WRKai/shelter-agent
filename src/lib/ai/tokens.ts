import { getEncoding } from "js-tiktoken";

let enc: ReturnType<typeof getEncoding> | null = null;
function encoder() {
  if (enc) return enc;
  // cl100k_base covers OpenAI 3.5/4-family and is a reasonable proxy for most
  // OpenAI-compatible relays. Anthropic/Gemini tokenization differs, but for
  // budgeting purposes the error is small enough.
  try {
    enc = getEncoding("cl100k_base");
  } catch {
    enc = null;
  }
  return enc;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const e = encoder();
  if (e) {
    try {
      return e.encode(text).length;
    } catch {
      /* fall through */
    }
  }
  return Math.ceil(text.length / 3.5);
}

export function estimateMany(texts: string[]): number {
  let n = 0;
  for (const t of texts) n += estimateTokens(t);
  return n;
}

/** Image cost on most vision models is roughly fixed; ballpark 1500 tokens. */
export const IMAGE_TOKEN_COST = 1500;
