import type { Metadata } from "next";
import Link from "next/link";
import { withBase } from "@/lib/withBase";

// The old site had a page for each section and project. Links to them may
// still be out there, so each one leads to its part of the home page.
const moved: Record<string, string> = {
  about: "about",
  resume: "about",
  projects: "projects",
  "projects/tabet": "tabet",
  "projects/watertracker": "watertracker",
  "projects/cvc-spectrum-analysis": "cvc-spectrum-analysis",
  "projects/abhis-clubhouse": "projects",
  blog: "writing",
  contact: "contact",
};

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(moved).map((path) => ({ old: path.split("/") }));
}

export const metadata: Metadata = { title: "This page has moved", robots: { index: false } };

export default async function Moved({ params }: PageProps<"/[...old]">) {
  const { old } = await params;
  const to = `/#${moved[old.join("/")]}`;
  return (
    <main className="mx-auto max-w-[1120px] px-6 pt-24 md:px-10">
      {/* a static host can't answer with a redirect, so the page itself does */}
      <meta httpEquiv="refresh" content={`0; url=${withBase(to)}`} />
      <p>
        This has moved to{" "}
        <Link href={to} className="link">
          the home page
        </Link>
        .
      </p>
    </main>
  );
}
