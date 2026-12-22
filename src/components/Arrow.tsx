/** A drawn arrow icon, so arrows look the same everywhere regardless of font. */
export function Arrow({ dir = "right", className = "h-3.5 w-3.5 align-[-0.15em]" }: { dir?: "left" | "right" | "out" | "close"; className?: string }) {
  const d = {
    close: "M4 4l8 8M12 4l-8 8",
    right: "M3 8h10M9 4l4 4-4 4",
    left: "M13 8H3M7 4L3 8l4 4",
    out: "M5 11l6-6M6 5h5v5",
  }[dir];
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
