import type { Metadata } from "next";
import Link from "next/link";
import { FocusCard } from "@/components/FocusCard";
import { Arrow } from "@/components/Arrow";

export const metadata: Metadata = { title: "Page not found" };

// Any unknown address: a card that says so plainly and offers both ways in,
// on the still of the room's overview. The room itself doesn't start under it
// (see ClubhouseCanvas); "Back to the room" brings it up.
export default function NotFound() {
  return (
    <FocusCard eyebrow="404" title="This page isn't here">
      <p>The link may be old or mistyped. Everything on the site is in the room, or on one page in the quick portfolio view.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-[3px] bg-navy px-4 py-2 text-sm font-semibold text-lily transition hover:bg-navy-deep"
        >
          <Arrow dir="left" /> Back to the room
        </Link>
        <Link
          href="/simple"
          className="inline-flex items-center gap-1.5 rounded-[3px] border border-navy/20 px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy hover:text-lily"
        >
          Quick portfolio view <Arrow />
        </Link>
      </div>
    </FocusCard>
  );
}
