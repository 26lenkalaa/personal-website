import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Image from "next/image";
import { FocusCard } from "@/components/FocusCard";
import { withBase } from "@/lib/withBase";
import { ProjectDiagram, hasDiagram, diagramTitle } from "@/components/ProjectDiagram";
import { Zoomable } from "@/components/Zoomable";
import { projects } from "@/content/projects";
import { site } from "@/content/site";
import { Arrow } from "@/components/Arrow";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = projects.find((p) => p.slug === slug);
  if (!p) return { title: "Project" };
  // The site's own project shares the brand's name; avoid "Abhi's Clubhouse · Abhi's Clubhouse".
  const title = p.title === site.brand ? "How this site was built" : p.title;
  const full = `${title} · ${site.brand}`;
  // Setting openGraph here replaces the root's, so name the shared preview image again.
  const image = {
    url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/opengraph-image.jpg`,
    width: 1200,
    height: 630,
    alt: `${site.brand}: ${site.name}'s portfolio, a 3D soccer locker room`,
  };
  return {
    title,
    description: p.summary,
    openGraph: { title: full, description: p.summary, images: [image] },
    twitter: {
      card: "summary_large_image",
      title: full,
      description: p.summary,
      images: [image],
    },
  };
}

// Reading the URL happens inside Suspense so navigating between trophies stays instant.
export default function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <Suspense fallback={null}>
      <Project params={params} />
    </Suspense>
  );
}

async function Project({
  params,
}: {
  params: PageProps<"/projects/[slug]">["params"];
}) {
  const { slug } = await params;
  const i = projects.findIndex((p) => p.slug === slug);
  if (i < 0) notFound();
  const project = projects[i];
  const n = projects.length;
  const prev = projects[(i - 1 + n) % n];
  const next = projects[(i + 1) % n];

  return (
    <FocusCard
      key={slug}
      eyebrow={project.year ? `Project · ${project.year}` : "Project"}
      title={project.title}
      back={{ href: "/projects", label: "Back to the cabinet" }}
      prev={
        n > 1
          ? { href: `/projects/${prev.slug}`, label: prev.title }
          : undefined
      }
      next={
        n > 1
          ? { href: `/projects/${next.slug}`, label: next.title }
          : undefined
      }
      more={
        <>
          <Zoomable label={diagramTitle(project.slug)} enlarged={<ProjectDiagram slug={project.slug} idSuffix="-big" />}>
            <ProjectDiagram slug={project.slug} />
          </Zoomable>
          {project.images?.map((img) => (
            <figure
              key={img.src}
              className="mt-4 overflow-hidden rounded-2xl border border-navy/10"
            >
              <Zoomable label={img.caption}>
                <Image
                  src={withBase(img.src)}
                  alt={img.alt}
                  width={img.width}
                  height={img.height}
                  className="h-auto w-full"
                />
              </Zoomable>
              <figcaption className="bg-white px-3 py-2 text-xs text-navy/60">
                {img.caption}
              </figcaption>
            </figure>
          ))}
          <div className="mt-6 space-y-4">
            {project.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </>
      }
    >
      <p>{project.summary}</p>
      {hasDiagram(project.slug) && (
        <p className="mt-2 text-sm text-navy/55">
          {project.images?.length
            ? `Diagram, ${project.images.length > 1 ? "screenshots" : "an example"} and the full write-up`
            : "Diagram and the full write-up"}{" "}
          under Read more.
        </p>
      )}
      <ul className="mt-4 flex flex-wrap gap-1.5">
        {project.tags.map((t) => (
          <li
            key={t}
            className="rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/70"
          >
            {t}
          </li>
        ))}
      </ul>
      {project.links && (
        <div className="mt-4 flex flex-wrap gap-2">
          {project.links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-navy/20 px-3.5 py-1.5 text-sm font-semibold text-navy transition hover:bg-navy hover:text-lily"
            >
              {l.label} <Arrow dir="out" />
            </a>
          ))}
        </div>
      )}
    </FocusCard>
  );
}
