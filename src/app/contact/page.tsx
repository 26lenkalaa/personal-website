import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../sitePaths";
import { FocusCard } from "@/components/FocusCard";
import { site } from "@/content/site";
import { Arrow } from "@/components/Arrow";

export const metadata: Metadata = { ...pageMetadata("Contact", "/contact/"), ...canonical("/contact") };

export default function Contact() {
  return (
    // The tunnel's big screen announces a signing; this is the transfer desk.
    <FocusCard eyebrow="Transfer enquiries" title="Get in touch">
      <p>Email is the best way to reach me. I&apos;m also around on these:</p>
      <div className="mt-4 space-y-2">
        {site.emails.map((e) => (
          <a
            key={e.address}
            href={`mailto:${e.address}`}
            className="block rounded-2xl bg-navy px-5 py-3 font-semibold text-lily transition hover:bg-navy-deep"
          >
            <span className="block text-sm font-medium text-lily/80">{e.label}</span>
            {e.address}
          </a>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {site.links.map((l) => (
          <a
            key={l.href}
            href={l.href}
            target="_blank"
            rel="noreferrer"
            className="rounded-[3px] border border-navy/20 px-4 py-1.5 text-sm font-semibold text-navy transition hover:bg-navy hover:text-lily"
          >
            {l.label} <Arrow dir="out" />
          </a>
        ))}
      </div>
    </FocusCard>
  );
}
