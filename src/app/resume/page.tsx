import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../sitePaths";
import { FocusCard } from "@/components/FocusCard";
import { Arrow } from "@/components/Arrow";
import { site } from "@/content/site";
import { withBase } from "@/lib/withBase";

export const metadata: Metadata = { ...pageMetadata("Resume", "/resume/"), ...canonical("/resume") };

function Entries({ items }: { items: typeof site.experience }) {
  return (
    <ul className="space-y-4">
      {items.map((item) => (
        <li key={item.role + item.org}>
          <div className="flex items-baseline justify-between gap-4">
            <p className="font-semibold text-navy">{item.role}</p>
            <p className="shrink-0 text-sm text-navy/70">{item.when}</p>
          </div>
          <p className="text-sm text-navy/70">{item.org}</p>
          {item.note && <p className="mt-1 text-sm">{item.note}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function Resume() {
  return (
    <FocusCard
      eyebrow="Resume"
      title="Experience"
      moreLabel="Full resume"
      more={
        <>
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-navy/70">Education</h2>
          <div className="mt-3">
            <Entries items={site.education} />
          </div>
          <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-navy/70">Skills</h2>
          <p className="mt-3">{site.skills.join(", ")}</p>
          <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-navy/70">Certifications</h2>
          <ul className="mt-3 space-y-1">
            {site.certifications.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      }
    >
      <Entries items={site.experience} />
      {site.resumeUrl && (
        <a
          href={withBase(site.resumeUrl)}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex items-center gap-1.5 rounded-[3px] bg-navy px-4 py-2 text-sm font-semibold text-lily transition hover:bg-navy-deep"
        >
          Download resume (PDF) <Arrow dir="out" />
        </a>
      )}
    </FocusCard>
  );
}
