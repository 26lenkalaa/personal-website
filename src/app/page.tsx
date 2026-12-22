import type { Metadata } from "next";
import { site } from "@/content/site";
import { withBase } from "@/lib/withBase";
import { canonical } from "./sitePaths";

export const metadata: Metadata = canonical("/");

// The room itself is the home page; it lives in the layout so it stays put
// while panels open and close. This text is for screen readers and search.
export default function Home() {
  return (
    <>
      <div className="sr-only">
        <h1>{site.name}</h1>
        <p>{site.tagline}</p>
      </div>
      {/* Without JavaScript there's no room, so say where everything is instead. */}
      <noscript>
        <div className="fixed inset-x-6 top-1/2 z-[2] mx-auto flex max-w-sm -translate-y-1/2 flex-col items-center gap-4 text-center">
          <p className="text-[18px] text-lily">The 3D room needs JavaScript, but everything is on one page in the simple view.</p>
          <a href={withBase("/simple/")} className="rounded-[3px] bg-lily px-5 py-2.5 font-semibold text-navy">
            Open the simple view
          </a>
        </div>
      </noscript>
    </>
  );
}
