import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../sitePaths";
import Image from "next/image";
import { FocusCard } from "@/components/FocusCard";
import { site } from "@/content/site";
import { withBase } from "@/lib/withBase";

export const metadata: Metadata = { ...pageMetadata("About", "/about/"), ...canonical("/about") };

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
                <dt className="text-navy/70">{k}</dt>
                <dd className="mt-0.5 font-semibold text-navy">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      }
    >
      <div className="flex items-start gap-4">
        <Image
          src={withBase(site.photo.src)}
          alt={site.photo.alt}
          width={site.photo.width}
          height={site.photo.height}
          className="h-24 w-24 shrink-0 rounded-2xl object-cover"
        />
        <p>{site.tagline}</p>
      </div>
    </FocusCard>
  );
}
