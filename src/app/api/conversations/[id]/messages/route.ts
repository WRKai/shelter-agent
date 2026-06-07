import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth/session";
import { loadRecent } from "@/lib/db/queries/messages";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const msgs = await loadRecent(id, 200);
  return NextResponse.json({ messages: msgs });
}
