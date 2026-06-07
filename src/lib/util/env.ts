import { z } from "zod";

const EnvSchema = z.object({
  APP_PASSWORD: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  APP_BASE_URL: z.string().url(),

  CHAT_BASE_URL: z.string().url(),
  CHAT_API_KEY: z.string().min(1),
  CHAT_MODEL: z.string().min(1),
  CHAT_MODEL_CTX: z.coerce.number().int().positive().default(200_000),
  CHAT_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(2000),
  RELAY_IMAGE_MODE: z.enum(["url", "base64"]).default("url"),

  EMBED_BASE_URL: z.string().url(),
  EMBED_API_KEY: z.string().min(1),
  EMBED_MODEL: z.string().min(1),
  EMBED_DIMS: z.coerce.number().int().positive().default(1536),

  CLOUDFLARE_ACCOUNT_ID: z.string().min(1),
  CLOUDFLARE_D1_DATABASE_ID: z.string().min(1),
  CLOUDFLARE_D1_TOKEN: z.string().min(1),

  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),

  UPSTASH_VECTOR_REST_URL: z.string().url(),
  UPSTASH_VECTOR_REST_TOKEN: z.string().min(1),

  QSTASH_TOKEN: z.string().min(1),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1),

  SUMMARY_TRIGGER_MESSAGES: z.coerce.number().int().positive().default(12),
  SUMMARY_TRIGGER_TOKENS: z.coerce.number().int().positive().default(4000),
  L2_TRIGGER_L1_COUNT: z.coerce.number().int().positive().default(6),
  RAG_TOP_K: z.coerce.number().int().positive().default(20),
  RAG_KEEP_K: z.coerce.number().int().positive().default(8),
  RAG_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.55),
  L1_BUDGET_RATIO: z.coerce.number().min(0).max(1).default(0.4),
  L2_BUDGET_RATIO: z.coerce.number().min(0).max(1).default(0.2),
  L3_BUDGET_RATIO: z.coerce.number().min(0).max(1).default(0.15),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
