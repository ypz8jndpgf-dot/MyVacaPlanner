"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Destination field with search-as-you-type suggestions (Photon, the
 * OpenStreetMap autocomplete service — prefix-aware, no API key, fine at
 * this app's volume). Typing "orl" suggests Orlando, FL and the other
 * Orlandos; picking one stores a short canonical label ("Orlando,
 * Florida", or the street address when one is picked) so weather, events,
 * and map links downstream get a place they can actually resolve. Free
 * typing still works: a custom destination the search doesn't know is
 * kept exactly as typed.
 */

interface Suggestion {
  label: string;
  detail: string;
}

interface PhotonFeature {
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

function toSuggestion(f: PhotonFeature): Suggestion | null {
  const p = f.properties;
  const city = p.city ?? "";
  let label: string;
  if (p.street) {
    label = [p.housenumber, p.street].filter(Boolean).join(" ");
    if (city) label += `, ${city}`;
    if (p.state) label += `, ${p.state}`;
  } else if (p.name) {
    label = p.state ? `${p.name}, ${p.state}` : p.country ? `${p.name}, ${p.country}` : p.name;
  } else {
    return null;
  }
  const detail = [p.name, city, p.state, p.country].filter(Boolean).join(", ");
  return { label, detail };
}

export default function LocationInput({
  id,
  value,
  onChange,
  placeholder,
  className,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const q = value.trim();
    // Don't re-search the value the user just picked from the list.
    if (!open || q.length < 3 || q === picked) {
      setSuggestions([]);
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en`,
          { signal: ctrl.signal, headers: { Accept: "application/json" } }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { features?: PhotonFeature[] };
        const seen = new Set<string>();
        const list: Suggestion[] = [];
        for (const f of data.features ?? []) {
          const s = toSuggestion(f);
          if (s && !seen.has(s.label)) {
            seen.add(s.label);
            list.push(s);
          }
        }
        setSuggestions(list);
      } catch {
        /* aborted or offline — free typing still works */
      }
    }, 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [value, open, picked]);

  return (
    <div className="relative">
      <input
        id={id}
        required
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          setPicked(null);
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        className={className}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-cream-edge">
          {suggestions.map((s) => (
            <li key={s.detail + s.label}>
              <button
                type="button"
                className="block w-full px-4 py-2.5 text-left transition hover:bg-teal-mist/60"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setPicked(s.label);
                  onChange(s.label);
                  setOpen(false);
                }}
              >
                <span className="block text-sm font-bold text-ink">{s.label}</span>
                <span className="block truncate text-xs font-semibold text-ink-soft">{s.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
