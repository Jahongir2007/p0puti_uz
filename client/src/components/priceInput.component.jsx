import { useLayoutEffect, useRef } from "react";
import { groupDigits } from "../utils/helpers";

// A price field that shows "100 000" while you type, and gives the page the plain digits ("100000").
// Opens the number keypad on phones. Typing past `max` is ignored.
export function PriceInput({ value, onChange, max = 10_000_000, ...props }) {
  const ref = useRef(null);
  const caretDigits = useRef(null); // digits before the caret, to put it back after regrouping

  const digits = value == null ? "" : String(value).replace(/\D/g, "");
  const shown = digits ? groupDigits(digits) : "";

  // Regrouping moves characters around: keep the caret after the same digit ("1 0|0 000" stays put)
  useLayoutEffect(() => {
    const el = ref.current;
    if (caretDigits.current == null || !el || document.activeElement !== el) return;
    let pos = 0;
    for (let seen = 0; pos < shown.length && seen < caretDigits.current; pos++) {
      if (/\d/.test(shown[pos])) seen++;
    }
    el.setSelectionRange(pos, pos);
    caretDigits.current = null;
  });

  const handleChange = (e) => {
    const raw = e.target.value;
    const next = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, ""); // digits only, no leading zeros
    if (next && Number(next) > max) return; // too much: the field keeps its value
    caretDigits.current = raw.slice(0, e.target.selectionStart ?? raw.length).replace(/\D/g, "").length;
    onChange(next);
  };

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={shown}
      onChange={handleChange}
      {...props}
    />
  );
}
