import { NextResponse } from "next/server";
import { actorGate, getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { newId, updateDB } from "@/lib/store";
import type { Expense, ReceiptDetail } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Add an expense. Any attendee. Amount is integer cents. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    description?: string;
    amountCents?: number;
    paidBy?: string;
    splitAmong?: string[];
    date?: string;
    shares?: Record<string, number>;
    receipt?: ReceiptDetail;
  } | null;
  if (
    !body?.actorId ||
    !body.description?.trim() ||
    typeof body.amountCents !== "number" ||
    !Number.isInteger(body.amountCents) ||
    body.amountCents <= 0 ||
    !body.paidBy ||
    !Array.isArray(body.splitAmong) ||
    body.splitAmong.length === 0
  ) {
    return NextResponse.json(
      { error: "actorId, description, positive integer amountCents, paidBy and non-empty splitAmong are required" },
      { status: 400 }
    );
  }

  const session = await getSessionEmail();
  const result = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const ids = new Set(trip.attendees.map((a) => a.id));
    if (!ids.has(body.actorId!) || !ids.has(body.paidBy!)) return "forbidden" as const;
    if (actorGate(trip, body.actorId, session) === "verify") return "verify" as const;
    const split = [...new Set(body.splitAmong!)].filter((id) => ids.has(id));
    if (split.length === 0) return "forbidden" as const;
    // Unequal shares (receipt snap-split): every key a split member,
    // non-negative integer cents, summing EXACTLY to the amount.
    let shares: Record<string, number> | undefined;
    if (body.shares !== undefined) {
      if (typeof body.shares !== "object" || body.shares === null || Array.isArray(body.shares))
        return "badshares" as const;
      shares = {};
      let sum = 0;
      for (const [id, cents] of Object.entries(body.shares)) {
        if (!split.includes(id) || !Number.isInteger(cents) || cents < 0 || cents > body.amountCents!)
          return "badshares" as const;
        if (cents > 0) shares[id] = cents;
        sum += cents;
      }
      if (sum !== body.amountCents) return "badshares" as const;
      if (Object.keys(shares).length === 0) return "badshares" as const;
    }
    // Itemized receipt detail: bounded, attendee ids only, and its
    // items + tax + tip must reconcile to the expense amount.
    let receipt: ReceiptDetail | undefined;
    if (body.receipt !== undefined) {
      const r = body.receipt;
      if (!r || !Array.isArray(r.items) || r.items.length === 0 || r.items.length > 60)
        return "badshares" as const;
      if (!Number.isInteger(r.taxCents) || r.taxCents < 0 || !Number.isInteger(r.tipCents) || r.tipCents < 0)
        return "badshares" as const;
      let sum = r.taxCents + r.tipCents;
      const items = [];
      for (const it of r.items) {
        if (!it || typeof it.name !== "string" || !it.name.trim() || it.name.length > 80)
          return "badshares" as const;
        if (!Number.isInteger(it.amountCents) || it.amountCents < 0 || it.amountCents > body.amountCents!)
          return "badshares" as const;
        if (!Array.isArray(it.assignedTo) || it.assignedTo.length === 0 || it.assignedTo.length > 50)
          return "badshares" as const;
        const assigned = [...new Set(it.assignedTo)].filter((id) => ids.has(id));
        if (assigned.length !== it.assignedTo.length) return "badshares" as const;
        sum += it.amountCents;
        items.push({ name: it.name.trim(), amountCents: it.amountCents, assignedTo: assigned });
      }
      if (sum !== body.amountCents) return "badshares" as const;
      receipt = {
        merchant: typeof r.merchant === "string" ? r.merchant.trim().slice(0, 80) || undefined : undefined,
        items,
        taxCents: r.taxCents,
        tipCents: r.tipCents,
      };
    }
    const expense: Expense = {
      id: newId("exp"),
      description: body.description!.trim().slice(0, 120),
      amountCents: body.amountCents!,
      paidBy: body.paidBy!,
      splitAmong: split,
      ...(shares ? { shares } : {}),
      ...(receipt ? { receipt } : {}),
      date: body.date || trip.startDate,
      createdBy: body.actorId!,
      createdAt: Date.now(),
    };
    trip.expenses.push(expense);
    return { expense, trip };
  });

  if (!result) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (result === "forbidden")
    return NextResponse.json({ error: "Payer and split members must be trip attendees" }, { status: 403 });
  if (result === "badshares")
    return NextResponse.json({ error: "Shares/receipt must reconcile exactly to the amount" }, { status: 400 });
  if (result === "verify")
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });
  return NextResponse.json(result, { status: 201 });
}

/** Delete an expense. Creator or organizer. */
export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as { id?: string; actorId?: string } | null;
  if (!body?.id || !body.actorId)
    return NextResponse.json({ error: "id and actorId are required" }, { status: 400 });
  const session = await getSessionEmail();

  const result = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const expense = trip.expenses.find((e) => e.id === body.id);
    if (!expense) return null;
    const actor = trip.attendees.find((a) => a.id === body.actorId);
    if (!actor || (!actor.isOrganizer && expense.createdBy !== body.actorId))
      return "forbidden" as const;
    if (actorGate(trip, body.actorId, session) === "verify") return "verify" as const;
    trip.expenses = trip.expenses.filter((e) => e.id !== body.id);
    return { trip };
  });

  if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (result === "forbidden") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (result === "verify")
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });
  return NextResponse.json(result);
}
