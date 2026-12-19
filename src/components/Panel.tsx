"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

type Props = {
  section: string;
  title: string;
  kicker?: string;
  back?: { href: string; label: string };
  children: ReactNode;
};

/** A page, styled as a matchday programme, that slides in over the room. */
export function Panel({
  section,
  title,
  kicker,
  back = { href: "/", label: "Back to the locker room" },
  children,
}: Props) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.push(back.href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, back.href]);

  return (
    <motion.article
      initial={{ x: 60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 26, delay: 0.35 }}
      className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-chalk text-ink shadow-2xl md:inset-y-4 md:left-auto md:right-4 md:w-[min(560px,44vw)] md:rounded-2xl"
    >
      <div className="flex items-center justify-between bg-kit px-6 py-2 font-mono text-[11px] uppercase tracking-[0.22em] text-chalk">
        <span>
          <span className="hidden sm:inline">Matchday programme · </span>
          {section}
        </span>
        <span>No. 01</span>
      </div>
      <div className="flex-1 overflow-y-auto px-6 pb-12 pt-6 md:px-10">
        <div className="flex items-center justify-between">
          <Link
            href={back.href}
            className="font-mono text-xs uppercase tracking-[0.18em] text-ink/60 transition hover:text-kit"
          >
            ← {back.label}
          </Link>
          <kbd className="hidden rounded border border-ink/20 px-1.5 py-0.5 font-mono text-[10px] text-ink/50 md:inline">
            Esc
          </kbd>
        </div>
        {kicker && (
          <p className="mt-10 font-mono text-xs uppercase tracking-[0.25em] text-kit">{kicker}</p>
        )}
        <h1 className="mt-2 font-display text-6xl uppercase leading-[0.9] md:text-7xl">{title}</h1>
        <div className="mt-8">{children}</div>
      </div>
    </motion.article>
  );
}
