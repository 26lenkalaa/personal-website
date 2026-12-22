"use client";

import { useRef, type ReactNode } from "react";

/**
 * Wraps a diagram or screenshot so clicking it opens a full-size view. Uses a
 * native <dialog>: it sits above everything, traps focus, and Escape or a click
 * outside closes it.
 */
export function Zoomable({
  label,
  children,
  enlarged,
}: {
  label: string;
  children: ReactNode;
  /** What the full-size view shows; defaults to the children. Pass a separate
   * instance for SVGs so the two copies don't share element ids. */
  enlarged?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-label={`Enlarge: ${label}`}
        className="group relative block w-full cursor-zoom-in text-left"
      >
        {children}
        <span
          aria-hidden
          className="pointer-events-none absolute right-2 top-2 rounded-[3px] bg-navy/80 px-2 py-0.5 text-[11px] font-semibold text-lily opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        >
          Enlarge
        </span>
      </button>
      <dialog
        ref={ref}
        aria-label={label}
        // a click on the backdrop (the dialog element itself) closes it
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        className="m-auto w-[min(1100px,94vw)] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-night/85 backdrop:backdrop-blur-sm"
      >
        {/* On phones the figure is drawn wider than the screen, so it can be
            panned and pinch-zoomed instead of squeezed to fit. Larger screens
            fit the whole figure in the window, its height included (a tall
            diagram at full width ran off the bottom and needed a scroll). */}
        <div className="max-h-[85vh] touch-pan-x touch-pan-y touch-pinch-zoom overflow-auto overscroll-contain rounded-2xl bg-lily">
          <div className="max-sm:w-[200%] sm:[&_img]:mx-auto sm:[&_img]:max-h-[85vh] sm:[&_img]:w-auto sm:[&_svg]:max-h-[calc(85vh-3.5rem)]">
            {enlarged ?? children}
          </div>
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="mx-auto mt-3 block rounded-[3px] bg-lily px-4 py-1.5 text-sm font-semibold text-navy"
        >
          Close
        </button>
      </dialog>
    </>
  );
}
