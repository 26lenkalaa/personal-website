import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Panel } from "@/components/Panel";
import { projects } from "@/content/projects";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: projects.find((p) => p.slug === slug)?.title ?? "Project" };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();

  return (
    <Panel
      section="Trophy Cabinet"
      kicker={project.year}
      title={project.title}
      back={{ href: "/projects", label: "Trophy cabinet" }}
    >
      <p className="text-xl leading-relaxed text-ink">{project.summary}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {project.tags.map((t) => (
          <li key={t} className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-chalk">
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-8 space-y-4 text-lg leading-relaxed text-ink/80">
        {project.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {project.links && (
        <div className="mt-8 flex flex-wrap gap-3">
          {project.links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-kit px-5 py-2 font-display uppercase tracking-wide text-chalk transition hover:bg-ink"
            >
              {l.label} ↗
            </a>
          ))}
        </div>
      )}
    </Panel>
  );
}
