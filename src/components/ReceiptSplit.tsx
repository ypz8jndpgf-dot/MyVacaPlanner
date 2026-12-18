"use client";

import { useMemo, useRef, useState } from "react";
import type { Attendee, Trip } from "@/lib/types";
import { formatMoney } from "@/lib/logic";
import { CheckIcon } from "@/components/ui";

type Mutate = (path: string, method: string, body: unknown, okMsg: string) => Promise<unknown>;

interface DraftItem {
  name: string;
  amount: string; // dollars, editable
  assignedTo: string[];
}

const cents = (dollars: string) => {
  const n = parseFloat(dollars);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/** Downscale to ≤1600px JPEG on-device: smaller upload, cheaper scan,
 *  and EXIF/location metadata is stripped by the canvas re-encode. */
async function downscale(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Snap. Split. Settled. Photograph a receipt, the items come back
 * editable, tap who had what, tax + tip spread proportionally, and
 * one itemized expense lands in the Money tab with exact shares.
 * The photo is never stored. Manual entry is the always-available
 * fallback when a scan fails or the daily cap is hit.
 */
export default function ReceiptSplit({
  trip,
  me,
  splitPool,
  mutate,
}: {
  trip: Trip;
  me: Attendee;
  splitPool: Attendee[];
  mutate: Mutate;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [merchant, setMerchant] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [tax, setTax] = useState("");
  const [tip, setTip] = useState("");
  const [paidBy, setPaidBy] = useState(me.id);
  const everyone = splitPool.map((a) => a.id);

  const totals = useMemo(() => {
    const itemCents = items.map((it) => cents(it.amount));
    const subtotal = itemCents.reduce((a, b) => a + b, 0);
    const taxCents = cents(tax);
    const tipCents = cents(tip);
    const total = subtotal + taxCents + tipCents;
    // Per-person: item shares first, then tax+tip proportional to
    // each person's item subtotal (equal if subtotal is 0), with
    // largest-remainder rounding so shares sum exactly to total.
    const raw = new Map<string, number>();
    items.forEach((it, i) => {
      const who = it.assignedTo.length > 0 ? it.assignedTo : everyone;
      who.forEach((id) => raw.set(id, (raw.get(id) ?? 0) + itemCents[i] / who.length));
    });
    const extra = taxCents + tipCents;
    if (extra > 0) {
      if (subtotal > 0) {
        for (const [id, v] of [...raw.entries()]) raw.set(id, v + (extra * v) / subtotal);
      } else if (everyone.length > 0) {
        everyone.forEach((id) => raw.set(id, (raw.get(id) ?? 0) + extra / everyone.length));
      }
    }
    const shares: Record<string, number> = {};
    let assigned = 0;
    const remainders: { id: string; frac: number }[] = [];
    for (const [id, v] of raw.entries()) {
      shares[id] = Math.floor(v);
      assigned += shares[id];
      remainders.push({ id, frac: v - Math.floor(v) });
    }
    remainders.sort((a, b) => b.frac - a.frac);
    for (let i = 0; assigned < total && remainders.length > 0; i = (i + 1) % remainders.length) {
      shares[remainders[i].id] += 1;
      assigned += 1;
    }
    for (const id of Object.keys(shares)) if (shares[id] <= 0) delete shares[id];
    return { subtotal, taxCents, tipCents, total, shares };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, tax, tip, splitPool.length]);

  async function onPhoto(file: File) {
    setBusy(true);
    setError("");
    setOpen(true);
    try {
      const imageDataUri = await downscale(file);
      const res = await fetch(`/api/trips/${trip.slug}/receipt-scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId: me.id, imageDataUri }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Scan failed");
      const scanned = (data.items ?? []) as { name: string; amountCents: number }[];
      if (scanned.length === 0) {
        setError("No items spotted on that photo — add them below, or retake it closer.");
      }
      setMerchant(data.merchant ?? "");
      setItems(
        scanned.map((it) => ({
          name: it.name,
          amount: (it.amountCents / 100).toFixed(2),
          assignedTo: [...everyone],
        }))
      );
      setTax(data.taxCents ? (data.taxCents / 100).toFixed(2) : "");
      setTip(data.tipCents ? (data.tipCents / 100).toFixed(2) : "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed — enter the items manually.");
      if (items.length === 0)
        setItems([{ name: "", amount: "", assignedTo: [...everyone] }]);
    } finally {
      setBusy(false);
    }
  }

  function startManual() {
    setOpen(true);
    setError("");
    if (items.length === 0) setItems([{ name: "", amount: "", assignedTo: [...everyone] }]);
  }

  async function create() {
    const valid = items.filter((it) => it.name.trim() && cents(it.amount) > 0);
    if (valid.length === 0 || totals.total <= 0) return;
    await mutate(
      `/api/trips/${trip.slug}/expenses`,
      "POST",
      {
        actorId: me.id,
        description: merchant.trim() ? `🧾 ${merchant.trim()}` : "🧾 Receipt split",
        amountCents: totals.total,
        paidBy,
        splitAmong: Object.keys(totals.shares),
        shares: totals.shares,
        receipt: {
          merchant: merchant.trim() || undefined,
          items: valid.map((it) => ({
            name: it.name.trim(),
            amountCents: cents(it.amount),
            assignedTo: it.assignedTo.length > 0 ? it.assignedTo : everyone,
          })),
          taxCents: totals.taxCents,
          tipCents: totals.tipCents,
        },
        date: trip.startDate,
      },
      "Receipt split added 🧾"
    );
    setOpen(false);
    setItems([]);
    setMerchant("");
    setTax("");
    setTip("");
    setError("");
  }

  const chip = (on: boolean) =>
    `inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-display text-xs font-bold transition ${
      on ? "bg-teal text-white shadow-teal" : "bg-cream-deep text-ink-soft ring-1 ring-cream-edge hover:ring-amber"
    }`;

  return (
    <div className="card p-5">
      <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">
        Snap a receipt 📸
      </h3>
      <p className="mt-0.5 text-sm font-medium text-ink-soft">
        Photo the bill, tap who had what, tax + tip spread fairly. The photo isn&apos;t stored.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onPhoto(f);
        }}
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="btn-coral flex-1 py-3 disabled:opacity-60"
        >
          {busy ? "Reading receipt…" : "📸 Scan receipt"}
        </button>
        <button type="button" onClick={startManual} className="btn-teal px-4 py-3">
          Enter items
        </button>
      </div>

      {open && (
        <div className="mt-4 space-y-3.5">
          {error && (
            <p className="rounded-2xl bg-amber-soft px-3.5 py-2.5 text-sm font-bold text-amber-dark">{error}</p>
          )}
          <div>
            <label className="label-warm">Where was it?</label>
            <input
              placeholder="Restaurant, grocery run…"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="input-warm"
            />
          </div>

          {items.map((it, i) => (
            <div key={i} className="rounded-3xl bg-white p-3.5 ring-1 ring-cream-edge/60">
              <div className="flex gap-2">
                <input
                  placeholder="Item"
                  value={it.name}
                  onChange={(e) =>
                    setItems(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  }
                  className="input-warm min-w-0 flex-1"
                />
                <input
                  placeholder="$0.00"
                  inputMode="decimal"
                  value={it.amount}
                  onChange={(e) =>
                    setItems(items.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))
                  }
                  className="input-warm w-24 shrink-0"
                />
                <button
                  type="button"
                  aria-label="Remove item"
                  onClick={() => setItems(items.filter((_, j) => j !== i))}
                  className="shrink-0 px-1 text-sm font-extrabold text-coral-dark"
                >
                  ✕
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {splitPool.map((a) => {
                  const on = it.assignedTo.includes(a.id);
                  return (
                    <button
                      type="button"
                      key={a.id}
                      className={chip(on)}
                      onClick={() =>
                        setItems(
                          items.map((x, j) =>
                            j === i
                              ? {
                                  ...x,
                                  assignedTo: on
                                    ? x.assignedTo.filter((id) => id !== a.id)
                                    : [...x.assignedTo, a.id],
                                }
                              : x
                          )
                        )
                      }
                    >
                      {on && <CheckIcon className="h-3 w-3" />}
                      {a.name.split(" ")[0]}
                    </button>
                  );
                })}
              </div>
              {it.assignedTo.length === 0 && (
                <p className="mt-1.5 text-xs font-bold text-ink-soft">Nobody picked — splits across everyone.</p>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={() => setItems([...items, { name: "", amount: "", assignedTo: [...everyone] }])}
            className="text-sm font-extrabold text-teal-dark underline decoration-amber decoration-2 underline-offset-2"
          >
            + Add an item
          </button>

          <div className="grid grid-cols-3 gap-3 [&>*]:min-w-0">
            <div>
              <label className="label-warm">Tax</label>
              <input placeholder="$0.00" inputMode="decimal" value={tax}
                onChange={(e) => setTax(e.target.value)} className="input-warm" />
            </div>
            <div>
              <label className="label-warm">Tip</label>
              <input placeholder="$0.00" inputMode="decimal" value={tip}
                onChange={(e) => setTip(e.target.value)} className="input-warm" />
            </div>
            <div>
              <label className="label-warm">Who paid?</label>
              <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className="input-warm">
                {trip.attendees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.id === me.id ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {totals.total > 0 && (
            <div className="rounded-3xl bg-teal-mist/60 p-3.5">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-teal-dark">
                {Object.entries(totals.shares).map(([id, share]) => (
                  <span key={id}>
                    {trip.attendees.find((a) => a.id === id)?.name.split(" ")[0]} {formatMoney(share)}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-xs font-semibold text-ink-soft">
                Total {formatMoney(totals.total)} · tax + tip spread in proportion to what each person ordered.
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={busy || totals.total <= 0}
            onClick={() => void create()}
            className="btn-coral w-full py-3 disabled:opacity-50"
          >
            Add split · {formatMoney(totals.total)}
          </button>
        </div>
      )}
    </div>
  );
}
