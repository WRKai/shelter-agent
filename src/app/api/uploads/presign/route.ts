import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth/session";
import { presignR2Put } from "@/lib/storage/r2";
import { newAttachId } from "@/lib/util/ulid";

export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = /^image\/(png|jpeg|jpg|webp|gif)$/i;

export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { conversationId: string; filename: string; contentType: string; byteSize: number }
    | null;
  if (!body) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { conversationId, filename, contentType, byteSize } = body;
  if (!conversationId || !filename || !contentType || !byteSize) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }
  if (!ALLOWED_MIME.test(contentType)) {
    return NextResponse.json({ error: "unsupported type" }, { status: 415 });
  }
  if (byteSize > MAX_BYTES) {
    return NextResponse.json({ error: "too large" }, { status: 413 });
  }
  const ext = filename.split(".").pop()?.toLowerCase().slice(0, 5) || "bin";
  const tempId = newAttachId();
  const key = `attachments/${conversationId}/${tempId}.${ext}`;
  const url = await presignR2Put({ key, contentType, contentLength: byteSize });
  return NextResponse.json({ uploadUrl: url, key, contentType });
}
