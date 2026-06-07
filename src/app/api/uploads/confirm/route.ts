import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth/session";
import { reserveAttachment } from "@/lib/db/queries/attachments";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { conversationId: string; key: string; contentType: string; byteSize: number }
    | null;
  if (!body) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const id = await reserveAttachment({
    conversationId: body.conversationId,
    r2Key: body.key,
    mimeType: body.contentType,
    sizeBytes: body.byteSize,
  });
  return NextResponse.json({ attachmentId: id });
}
