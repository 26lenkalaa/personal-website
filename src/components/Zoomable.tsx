"use client";

import { useRef, type ReactNode } from "react";

/**
 * Wraps a diagram or screenshot so clicking it opens a full-size view. Uses a
 * native <dialog>: it sits above everything, traps focus, and Escape or a click
 * outside closes it.
 */
export function Zoomable({ label, children }: { label: string; children: ReactNode }) {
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
          className="pointer-events-none absolute right-2 top-2 rounded-full bg-navy/80 px-2 py-0.5 text-[11px] font-semibold text-lily opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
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
        <div className="max-h-[90vh] overflow-auto rounded-2xl bg-lily">{children}</div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="mx-auto mt-3 block rounded-full bg-lily px-4 py-1.5 text-sm font-semibold text-navy"
        >
          Close
        </button>
      </dialog>
    </>
  );
}
