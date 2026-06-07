import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/util/env";

let cached: S3Client | null = null;

function client() {
  if (cached) return cached;
  const e = env();
  cached = new S3Client({
    region: "auto",
    endpoint: `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: e.R2_ACCESS_KEY_ID,
      secretAccessKey: e.R2_SECRET_ACCESS_KEY,
    },
  });
  return cached;
}

export async function presignR2Put(opts: {
  key: string;
  contentType: string;
  contentLength?: number;
  ttlSeconds?: number;
}): Promise<string> {
  const e = env();
  const cmd = new PutObjectCommand({
    Bucket: e.R2_BUCKET,
    Key: opts.key,
    ContentType: opts.contentType,
    ContentLength: opts.contentLength,
  });
  return getSignedUrl(client(), cmd, { expiresIn: opts.ttlSeconds ?? 60 * 10 });
}

export async function presignR2Get(key: string, ttlSeconds = 15 * 60): Promise<string> {
  const e = env();
  if (e.R2_PUBLIC_BASE_URL) {
    return `${e.R2_PUBLIC_BASE_URL.replace(/\/$/, "")}/${key}`;
  }
  const cmd = new GetObjectCommand({ Bucket: e.R2_BUCKET, Key: key });
  return getSignedUrl(client(), cmd, { expiresIn: ttlSeconds });
}

export async function objectAsBase64DataUrl(key: string, mimeType: string): Promise<string> {
  const e = env();
  const cmd = new GetObjectCommand({ Bucket: e.R2_BUCKET, Key: key });
  const resp = await client().send(cmd);
  const stream = resp.Body as ReadableStream<Uint8Array> | undefined;
  if (!stream) throw new Error(`r2 object ${key} has no body`);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const b64 = Buffer.from(merged).toString("base64");
  return `data:${mimeType};base64,${b64}`;
}
