import type { Metadata } from "next";
import { Panel } from "@/components/Panel";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "Contact" };

export default function Contact() {
  return (
    <Panel section="The Tunnel" kicker="Kick-off whenever you're ready" title="Let's talk">
      <p className="text-lg text-ink/70">
        Whether it&apos;s a role, a project, or a five-a-side invite, my inbox is open.
      </p>
      <a
        href={`mailto:${site.email}`}
        className="mt-8 block break-all font-display text-4xl uppercase text-kit underline decoration-4 underline-offset-8 transition hover:text-ink md:text-5xl"
      >
        {site.email}
      </a>
      <ul className="mt-10 divide-y divide-ink/10 border-y border-ink/10">
        {site.links.map((l) => (
          <li key={l.href}>
            <a
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="group flex items-center justify-between py-4 font-display text-2xl uppercase transition hover:text-kit"
            >
              {l.label}
              <span className="transition group-hover:translate-x-1">↗</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-8 font-mono text-xs uppercase tracking-[0.2em] text-ink/50">
        {site.location} · {site.status}
      </p>
    </Panel>
  );
}
