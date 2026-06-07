import { Index } from "@upstash/vector";
import { env } from "@/lib/util/env";

let cached: Index | null = null;

function client(): Index {
  if (cached) return cached;
  const e = env();
  cached = new Index({
    url: e.UPSTASH_VECTOR_REST_URL,
    token: e.UPSTASH_VECTOR_REST_TOKEN,
  });
  return cached;
}

export interface VectorMetadata {
  conversationId: string;
  messageId: string;
  role: string;
  createdAt: number;
  chunkIndex?: number;
}

export interface VectorHit {
  id: string;
  score: number;
  messageId: string;
  conversationId: string;
  role: string;
  createdAt: number;
}

export async function vectorUpsert(opts: {
  id: string;
  vector: number[];
  metadata: VectorMetadata;
}) {
  await client().upsert({
    id: opts.id,
    vector: opts.vector,
    metadata: opts.metadata as unknown as Record<string, unknown>,
  });
}

export async function vectorDelete(ids: string[]) {
  if (ids.length === 0) return;
  await client().delete(ids);
}

export async function vectorQuery(opts: {
  vector: number[];
  topK: number;
  filter?: string;
}): Promise<VectorHit[]> {
  const result = await client().query({
    vector: opts.vector,
    topK: opts.topK,
    includeMetadata: true,
    filter: opts.filter,
  });
  return result.map((r) => {
    const meta = (r.metadata as unknown as VectorMetadata) ?? {
      conversationId: "",
      messageId: String(r.id),
      role: "",
      createdAt: 0,
    };
    return {
      id: String(r.id),
      score: r.score ?? 0,
      messageId: meta.messageId,
      conversationId: meta.conversationId,
      role: meta.role,
      createdAt: meta.createdAt,
    };
  });
}
