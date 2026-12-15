"use client";

/**
 * Predictive chips + free text input (owner-approved Dec 15, 2026).
 * Suggestions appear as tappable chips under the field while focused;
 * typing filters them (prefix/substring, case-insensitive). Free text
 * is always allowed — chips only fill the field, never constrain it.
 */

import { useMemo, useState } from "react";

export interface Suggestion {
  label: string;
  icon?: string;
  /** Carried through on pick (e.g. schedule category); cleared when
   *  the user edits the text away from the picked label. */
  value?: string;
}

export default function SuggestInput({
  value,
  onChange,
  suggestions,
  emptySuggestions,
  placeholder,
  required,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (text: string, pickedValue?: string) => void;
  /** Full pool, filtered against typed text. */
  suggestions: Suggestion[];
  /** Shown when the field is empty (defaults to first 6 of pool). */
  emptySuggestions?: Suggestion[];
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  // Hide chips right after a pick until the text changes again.
  const [picked, setPicked] = useState<string | null>(null);

  const chips = useMemo(() => {
    if (!focused || picked === value) return [];
    const q = value.trim().toLowerCase();
    if (!q) return (emptySuggestions ?? suggestions.slice(0, 6)).slice(0, 8);
    const seen = new Set<string>();
    const starts: Suggestion[] = [];
    const contains: Suggestion[] = [];
    for (const s of suggestions) {
      const label = s.label.toLowerCase();
      if (label === q || seen.has(label)) continue;
      seen.add(label);
      if (label.startsWith(q)) starts.push(s);
      else if (label.includes(q)) contains.push(s);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [focused, picked, value, suggestions, emptySuggestions]);

  return (
    <div>
      <input
        required={required}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setPicked(null);
          onChange(e.target.value);
        }}
        className={className}
      />
      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((s) => (
            <button
              key={s.label}
              type="button"
              // onMouseDown so the pick lands before input blur hides chips
              onMouseDown={(e) => {
                e.preventDefault();
                setPicked(s.label);
                onChange(s.label, s.value);
              }}
              className="rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-coral active:bg-teal-mist"
            >
              {s.icon ? `${s.icon} ` : ""}
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
