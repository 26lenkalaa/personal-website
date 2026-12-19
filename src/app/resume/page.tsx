import type { Metadata } from "next";
import { Panel } from "@/components/Panel";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "Resume" };

function Timeline({ title, items }: { title: string; items: typeof site.experience }) {
  return (
    <section className="mt-10">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-kit">{title}</h2>
      <ol className="mt-4 space-y-6 border-l-2 border-ink/15 pl-6">
        {items.map((item) => (
          <li key={item.role + item.org} className="relative">
            <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-chalk bg-kit" />
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/50">{item.when}</p>
            <p className="font-display text-2xl uppercase">{item.role}</p>
            <p className="text-ink/80">{item.org}</p>
            {item.note && <p className="mt-1 text-ink/60">{item.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Resume() {
  return (
    <Panel section="Tactics Board" kicker="Team sheet" title="Resume">
      {site.resumeUrl && (
        <a
          href={site.resumeUrl}
          className="inline-block rounded-full bg-kit px-5 py-2 font-display uppercase tracking-wide text-chalk transition hover:bg-ink"
        >
          Download PDF ↓
        </a>
      )}
      <Timeline title="Experience" items={site.experience} />
      <Timeline title="Education" items={site.education} />
      <section className="mt-10">
        <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-kit">Starting XI (skills)</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {site.skills.map((s, i) => (
            <li key={s} className="flex items-center gap-2 rounded-full border border-ink/15 bg-white/60 py-1 pl-1 pr-3">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-kit font-display text-xs text-chalk">
                {i + 1}
              </span>
              <span className="font-medium">{s}</span>
            </li>
          ))}
        </ul>
      </section>
    </Panel>
  );
}
