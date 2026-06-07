import { drizzle } from "drizzle-orm/sqlite-proxy";
import { env } from "@/lib/util/env";
import * as schema from "./schema";

type D1HttpRow = unknown[];

interface D1QueryResult {
  result: Array<{
    results: Array<Record<string, unknown>>;
    meta: Record<string, unknown>;
    success: boolean;
  }>;
  errors: Array<{ code: number; message: string }>;
  success: boolean;
}

async function d1Query(sql: string, params: unknown[]): Promise<D1QueryResult> {
  const e = env();
  const url = `https://api.cloudflare.com/client/v4/accounts/${e.CLOUDFLARE_ACCOUNT_ID}/d1/database/${e.CLOUDFLARE_D1_DATABASE_ID}/raw`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${e.CLOUDFLARE_D1_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`D1 ${res.status}: ${body}`);
  }
  return (await res.json()) as D1QueryResult;
}

function rowsFromRaw(raw: D1QueryResult): D1HttpRow[] {
  const first = raw.result?.[0];
  if (!first) return [];
  // raw endpoint returns { columns: string[], rows: any[][] } inside results
  const inner = first as unknown as { columns?: string[]; rows?: unknown[][] };
  if (Array.isArray(inner.rows)) return inner.rows as D1HttpRow[];
  // fallback: results are objects → convert to row arrays
  if (Array.isArray((first as { results?: unknown }).results)) {
    return (first as { results: Array<Record<string, unknown>> }).results.map((r) => Object.values(r));
  }
  return [];
}

export const db = drizzle(
  async (sql, params, method) => {
    try {
      const raw = await d1Query(sql, params);
      const rows = rowsFromRaw(raw);
      if (method === "get") {
        return { rows: rows[0] ?? [] };
      }
      return { rows };
    } catch (err) {
      console.error("[d1] query failed", { sql, params, err: String(err) });
      throw err;
    }
  },
  { schema, logger: false }
);

export { schema };
