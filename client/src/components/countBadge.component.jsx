// A count next to a title, in the app's style: "So‘nggi e’lonlar [12]", or "10+" while more pages are still
// to load. Screen readers hear `label` ("12 ta e’lon") instead of the bare number.
export function CountBadge({ count, more = false, label }) {
  return (
    <>
      {/* Keeps "So‘nggi e’lonlar" and "12 ta e’lon" apart for screen readers; a flex title ignores it */}{" "}
      <span className="ml-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-sky-100 px-2 text-xs font-bold tabular-nums text-sky-700">
        <span aria-hidden="true">
          {count}
          {more ? "+" : ""}
        </span>
        <span className="sr-only">{label}</span>
      </span>
    </>
  );
}
