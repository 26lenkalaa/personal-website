import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import Image from "next/image";
import Link from "next/link";
import { ProjectDiagram, diagramTitle } from "@/components/ProjectDiagram";
import { Zoomable } from "@/components/Zoomable";
import type { ReactNode } from "react";
import { posts } from "@/content/posts";
import { projects } from "@/content/projects";
import { postDate } from "@/lib/postFormat";
import { site } from "@/content/site";
import { withBase } from "@/lib/withBase";
import { Arrow } from "@/components/Arrow";

export const metadata: Metadata = pageMetadata("Simple view", "/simple/");

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={slugify(title)} className="scroll-mt-16 border-t border-navy/10 py-10">
      <h2 className="font-display text-2xl font-extrabold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Entries({ items }: { items: typeof site.experience }) {
  return (
    <ul className="space-y-5">
      {items.map((item) => (
        <li key={item.role + item.org}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="font-semibold">{item.role}</p>
            <p className="text-sm text-navy/55">{item.when}</p>
          </div>
          <p className="text-navy/70">{item.org}</p>
          {item.note && <p className="mt-1 text-navy/80">{item.note}</p>}
        </li>
      ))}
    </ul>
  );
}

const pill =
  "rounded-full border border-navy/20 px-4 py-1.5 text-sm font-semibold text-navy transition hover:bg-navy hover:text-lily";

/**
 * Everything on the site as one plain page: no 3D, easy to skim, works with
 * screen readers and on any device.
 */
export default function Simple() {
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-lily text-navy [--focus-ring:var(--navy)]">
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-10 md:px-8 md:pt-16">
        <header>
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy/80 transition hover:text-navy">
            <Arrow dir="left" /> Back to the 3D room
          </Link>
          <div className="mt-8 flex flex-col items-start gap-5 md:flex-row md:items-center">
            <Image
              src={withBase(site.photo.src)}
              alt={site.photo.alt}
              width={site.photo.width}
              height={site.photo.height}
              priority
              className="h-24 w-24 rounded-2xl object-cover md:h-28 md:w-28"
            />
            <div>
              <h1 className="font-display text-4xl font-extrabold tracking-tight md:text-5xl">{site.name}</h1>
              <p className="mt-2 text-lg text-navy/70">
                {site.studying} · {site.standing} · {site.location}
              </p>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed">{site.tagline}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <a href={`mailto:${site.email}`} className="rounded-full bg-navy px-4 py-1.5 text-sm font-semibold text-lily">
              {site.email}
            </a>
            {site.links.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={pill}>
                {l.label} <Arrow dir="out" />
              </a>
            ))}
            {site.resumeUrl && (
              <a href={withBase(site.resumeUrl)} target="_blank" rel="noreferrer" className={pill}>
                Resume PDF <Arrow dir="out" />
              </a>
            )}
          </div>
        </header>

        {/* Jump links: the page is long, so let people skip to what they came for.
            Opaque, so the text scrolling under it doesn't show through. */}
        <nav
          aria-label="Sections"
          className="sticky top-0 z-10 -mx-5 mt-10 flex gap-5 overflow-x-auto border-b border-navy/10 bg-lily px-5 py-3 text-sm font-semibold shadow-[0_6px_12px_-10px_rgba(19,34,87,0.35)] md:-mx-8 md:px-8"
        >
          {["Projects", ...(posts.length ? ["Writing"] : []), "Experience", "Education", "Skills", "Contact"].map((s) => (
            <a key={s} href={`#${slugify(s)}`} className="whitespace-nowrap text-navy/65 transition hover:text-navy">
              {s}
            </a>
          ))}
        </nav>

        <div className="mt-2">
          <Section title="About">
            <div className="space-y-4 leading-relaxed text-navy/85">
              {site.bio.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </Section>

          <Section title="Projects">
            <div className="space-y-8">
              {projects.map((p) => (
                <article key={p.slug}>
                  <h3 className="text-xl font-bold">{p.title}</h3>
                  <p className="mt-1 font-medium text-navy/80">{p.summary}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {p.tags.map((t) => (
                      <li key={t} className="rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/70">
                        {t}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <Zoomable label={diagramTitle(p.slug)} enlarged={<ProjectDiagram slug={p.slug} idSuffix="-big" />}>
                      <ProjectDiagram slug={p.slug} />
                    </Zoomable>
                    {p.images?.slice(0, 1).map((img) => (
                      <figure key={img.src} className="overflow-hidden rounded-2xl border border-navy/10">
                        <Zoomable label={img.caption}>
                          <Image src={withBase(img.src)} alt={img.alt} width={img.width} height={img.height} className="h-auto w-full" />
                        </Zoomable>
                        <figcaption className="bg-white px-3 py-2 text-xs text-navy/60">{img.caption}</figcaption>
                      </figure>
                    ))}
                  </div>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-navy/80">
                    {p.body.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  {p.links && (
                    <div className="mt-3 flex gap-2">
                      {p.links.map((l) => (
                        <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={pill}>
                          {l.label} <Arrow dir="out" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </Section>

          {posts.length > 0 && (
            <Section title="Writing">
              <div className="space-y-10">
                {posts.map((post) => (
                  <article key={post.slug}>
                    <h3 className="text-xl font-bold">
                      {/* each post's own page, from its slug */}
                      <Link
                        href={`/blog/${post.slug}`}
                        className="underline decoration-navy/25 underline-offset-[6px] transition hover:decoration-navy"
                      >
                        {post.title}
                      </Link>
                    </h3>
                    <p className="mt-1 text-sm text-navy/55">
                      <time dateTime={post.date}>{postDate(post.date)}</time>
                    </p>
                    <div className="mt-3 space-y-4 leading-relaxed text-navy/85">
                      {post.body.map((paragraph, i) => (
                        <p key={i}>{paragraph}</p>
                      ))}
                      {post.signoff && (
                        <p>
                          {post.signoff.map((line, i) => (
                            <span key={i} className="block">
                              {line}
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <div className="mt-6">
                <Link href="/blog" className={pill}>
                  All posts on the blog <Arrow />
                </Link>
              </div>
            </Section>
          )}

          <Section title="Experience">
            <Entries items={site.experience} />
          </Section>

          <Section title="Education">
            <Entries items={site.education} />
          </Section>

          <Section title="Skills">
            <ul className="flex flex-wrap gap-2">
              {site.skills.map((s) => (
                <li key={s} className="rounded-full bg-navy/5 px-3 py-1.5 text-sm font-medium">
                  {s}
                </li>
              ))}
            </ul>
            <ul className="mt-5 space-y-1 text-navy/80">
              {site.certifications.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Section>

          <Section title="Contact">
            <p className="text-navy/80">
              Email is the best way to reach me:{" "}
              <a href={`mailto:${site.email}`} className="font-semibold underline underline-offset-4">
                {site.email}
              </a>
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {site.links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={pill}>
                  {l.label} <Arrow dir="out" />
                </a>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
