import { NextResponse } from "next/server";
import { getSessionEmail } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/pass";
import { loadDB, updateDB } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Testimonial moderation — owner only. The gate is the same identity
 * rule as the owner comp: a verified email session (passwordless code)
 * whose address is in MVP_OWNER_EMAILS or on a product domain. No
 * session / not owner = 403, and nothing about the queue leaks.
 */

async function ownerGate(): Promise<NextResponse | null> {
  const email = await getSessionEmail();
  if (!isOwnerEmail(email)) {
    return NextResponse.json({ error: "Owner sign-in required" }, { status: 403 });
  }
  return null;
}

export async function GET() {
  const denied = await ownerGate();
  if (denied) return denied;
  const db = await loadDB();
  const all = [...(db.testimonials ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  return NextResponse.json({ testimonials: all });
}

/** PATCH { id, status: "approved" | "rejected" | "pending" } */
export async function PATCH(req: Request) {
  const denied = await ownerGate();
  if (denied) return denied;
  let body: { id?: unknown; status?: unknown };
  try {
    body = (await req.json()) as { id?: unknown; status?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const status = body.status;
  if (status !== "approved" && status !== "rejected" && status !== "pending") {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  const found = await updateDB((db) => {
    const t = (db.testimonials ?? []).find((x) => x.id === body.id);
    if (!t) return false;
    // Never publish without the submitter's permission, even by mistake.
    if (status === "approved" && !t.permission) return false;
    t.status = status;
    t.reviewedAt = Date.now();
    return true;
  });
  if (!found) return NextResponse.json({ error: "Not found or not publishable" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** DELETE { id } — permanent removal (spam cleanup). */
export async function DELETE(req: Request) {
  const denied = await ownerGate();
  if (denied) return denied;
  let body: { id?: unknown };
  try {
    body = (await req.json()) as { id?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  await updateDB((db) => {
    db.testimonials = (db.testimonials ?? []).filter((x) => x.id !== body.id);
  });
  return NextResponse.json({ ok: true });
}
