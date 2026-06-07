import { Receiver } from "@upstash/qstash";
import { env } from "@/lib/util/env";

let cached: Receiver | null = null;

export function receiver(): Receiver {
  if (cached) return cached;
  const e = env();
  cached = new Receiver({
    currentSigningKey: e.QSTASH_CURRENT_SIGNING_KEY,
    nextSigningKey: e.QSTASH_NEXT_SIGNING_KEY,
  });
  return cached;
}

/**
 * Verify an incoming QStash webhook. Returns the raw body string if valid,
 * throws otherwise.
 */
export async function verifyQStashRequest(req: Request): Promise<string> {
  const signature = req.headers.get("upstash-signature") ?? "";
  if (!signature) throw new Error("missing upstash-signature");
  const body = await req.text();
  const ok = await receiver().verify({ signature, body });
  if (!ok) throw new Error("invalid qstash signature");
  return body;
}
