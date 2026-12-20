import type { Metadata } from "next";
import { FocusCard } from "@/components/FocusCard";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "About" };

export default function About() {
  const facts = [
    ["Based in", site.location],
    ["Studying", site.studying],
    ["Supports", site.club],
  ];
  return (
    <FocusCard
      eyebrow="About"
      title={`Hi, I'm ${site.firstName}.`}
      moreLabel="More about me"
      more={
        <>
          <div className="space-y-4">
            {site.bio.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-4 text-sm">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-navy/50">{k}</dt>
                <dd className="mt-0.5 font-semibold text-navy">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      }
    >
      <p>{site.tagline}</p>
    </FocusCard>
  );
}
