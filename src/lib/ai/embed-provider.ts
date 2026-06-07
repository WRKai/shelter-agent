import { env } from "@/lib/util/env";

/**
 * Calls the embeddings endpoint of an OpenAI-compatible relay.
 * Spec: POST {baseUrl}/embeddings → { data: [{ embedding: number[] }] }
 */
export async function embedText(text: string): Promise<number[]> {
  const e = env();
  const res = await fetch(`${e.EMBED_BASE_URL}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${e.EMBED_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: e.EMBED_MODEL, input: text }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`embed ${res.status}: ${body}`);
  }
  const data = (await res.json()) as { data?: Array<{ embedding: number[] }> };
  const v = data.data?.[0]?.embedding;
  if (!Array.isArray(v) || v.length !== e.EMBED_DIMS) {
    throw new Error(`embed: bad shape (got ${v?.length}, want ${e.EMBED_DIMS})`);
  }
  return v;
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const e = env();
  const res = await fetch(`${e.EMBED_BASE_URL}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${e.EMBED_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: e.EMBED_MODEL, input: texts }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`embed batch ${res.status}: ${body}`);
  }
  const data = (await res.json()) as { data?: Array<{ embedding: number[] }> };
  return (data.data ?? []).map((d) => d.embedding);
}

export function embedModel() {
  return env().EMBED_MODEL;
}

export function embedDims() {
  return env().EMBED_DIMS;
}
