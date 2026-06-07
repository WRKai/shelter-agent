import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth/session";
import { getAttachment } from "@/lib/db/queries/attachments";
import { presignR2Get } from "@/lib/storage/r2";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const att = await getAttachment(id);
  if (!att) return NextResponse.json({ error: "not found" }, { status: 404 });
  const url = await presignR2Get(att.r2Key, 15 * 60);
  return NextResponse.redirect(url, { status: 307 });
}
