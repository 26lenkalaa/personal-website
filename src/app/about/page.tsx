import type { Metadata } from "next";
import { Panel } from "@/components/Panel";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "About" };

function PlayerCard() {
  const overall = Math.round(
    site.attributes.reduce((sum, a) => sum + a.value, 0) / site.attributes.length,
  );
  return (
    <div className="relative overflow-hidden rounded-2xl bg-ink p-6 text-chalk">
      <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-kit/30 blur-3xl" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="font-display text-6xl leading-none text-gold">{overall}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.25em] text-chalk/60">
            Overall
          </p>
        </div>
        <p className="font-display text-8xl leading-none text-chalk/10">{site.number}</p>
      </div>
      <p className="relative mt-4 font-display text-3xl uppercase">{site.name}</p>
      <p className="relative font-mono text-xs uppercase tracking-[0.2em] text-kit">
        {site.position}
      </p>
      <dl className="relative mt-6 grid grid-cols-2 gap-x-6 gap-y-3">
        {site.attributes.map((a) => (
          <div key={a.label}>
            <div className="flex items-baseline justify-between">
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-chalk/70">
                {a.label}
              </dt>
              <dd className="font-display text-xl">{a.value}</dd>
            </div>
            <div className="mt-1 h-1 rounded-full bg-chalk/10">
              <div className="h-1 rounded-full bg-turf" style={{ width: `${a.value}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function About() {
  return (
    <Panel section="The Locker" kicker={`Player profile · No. ${site.number}`} title="About me">
      <PlayerCard />
      <div className="mt-8 space-y-4 text-lg leading-relaxed text-ink/80">
        {site.bio.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-ink/10 pt-6 font-mono text-xs uppercase tracking-[0.15em]">
        <div>
          <dt className="text-ink/50">Based in</dt>
          <dd className="mt-1 text-ink">{site.location}</dd>
        </div>
        <div>
          <dt className="text-ink/50">Status</dt>
          <dd className="mt-1 text-ink">{site.status}</dd>
        </div>
      </dl>
    </Panel>
  );
}
