import { create } from "zustand";

// Set by the axios interceptor (outside React) when the server answers 429 Too Many Requests;
// read by <RateLimitSheet />. `until`: when the user may try again (ms since 1970), or null when
// the server didn't say.
export const useRateLimitStore = create((set) => ({
  open: false,
  until: null,
  // Several requests can be refused at once: keep the latest time, so the sheet never says "now" too early
  markLimited: (retryAfterSeconds) =>
    set((s) => {
      const until = retryAfterSeconds ? Date.now() + retryAfterSeconds * 1000 : 0;
      const shown = s.open ? (s.until ?? 0) : 0;
      return { open: true, until: Math.max(until, shown) || null };
    }),
  close: () => set({ open: false, until: null }),
}));
