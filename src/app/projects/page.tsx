import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/Panel";
import { projects } from "@/content/projects";

export const metadata: Metadata = { title: "Projects" };

export default function Projects() {
  return (
    <Panel section="Trophy Cabinet" kicker={`${projects.length} trophies and counting`} title="Projects">
      <p className="text-lg text-ink/70">Click a trophy in the cabinet, or pick one below.</p>
      <ul className="mt-8 space-y-4">
        {projects.map((p, i) => (
          <li key={p.slug}>
            <Link
              href={`/projects/${p.slug}`}
              className="group block rounded-2xl border border-ink/10 bg-white/60 p-5 transition hover:-translate-y-0.5 hover:border-kit hover:shadow-lg"
            >
              <div className="flex items-baseline justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-ink/50">
                <span>Trophy {String(i + 1).padStart(2, "0")}</span>
                <span>{p.year}</span>
              </div>
              <h2 className="mt-2 font-display text-3xl uppercase transition group-hover:text-kit">
                {p.title}
              </h2>
              <p className="mt-1 text-ink/70">{p.summary}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {p.tags.map((t) => (
                  <li key={t} className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-chalk">
                    {t}
                  </li>
                ))}
              </ul>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
