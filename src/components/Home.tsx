import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Reeds } from "@/components/Reeds";
import { posts } from "@/content/posts";
import { projects } from "@/content/projects";
import { site, type Entry } from "@/content/site";
import { postDate } from "@/lib/postFormat";
import { withBase } from "@/lib/withBase";

const sections = ["About", "Projects", "Writing", "Contact"] as const;

function Section({ title, children }: { title: (typeof sections)[number]; children: ReactNode }) {
  return (
    <section id={title.toLowerCase()} className="scroll-mt-6 pt-16 md:pt-20">
      <h2 className="text-[1.7em] font-semibold leading-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** A part of About, under its own smaller heading. */
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-11">
      <h3 className="text-[1.22em] font-semibold leading-tight">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function Entries({ items }: { items: Entry[] }) {
  return (
    <ul className="space-y-7">
      {items.map((item) => (
        <li key={item.role}>
          <h4 className="font-semibold leading-snug">{item.role}</h4>
          <p className="text-quiet">
            {item.org}, {item.when}
          </p>
          {item.note && <p className="mt-1.5">{item.note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Every page's own site, email and files, as a row of plain links. */
function Links({ items }: { items: { label: string; href: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1">
      {items.map((l) => (
        <li key={l.href}>
          <a href={l.href} {...(l.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noreferrer" })} className="link inline-block py-1">
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The whole site: one page made for reading. One column, one typeface, no
 * boxes, and four places to go.
 */
export function Home() {
  return (
    <>
      {/* the reeds stand beside the introduction, or under it on a phone */}
      <div className="relative border-b border-line">
        <div className="relative z-10 mx-auto max-w-[1120px] px-6 pt-5 md:px-10 md:pt-8">
          <nav aria-label="Sections" className="-mx-2 flex flex-wrap gap-x-1 md:gap-x-3">
            {sections.map((s) => (
              <a key={s} href={`#${s.toLowerCase()}`} className="px-2 py-2 underline-offset-[0.2em] hover:text-blue hover:underline">
                {s}
              </a>
            ))}
          </nav>
          <header data-intro-text className="max-w-[620px] pb-8 pt-10 lg:pb-28 lg:pt-24">
            <Image
              src={withBase(site.photo.src)}
              alt={site.photo.alt}
              width={site.photo.width}
              height={site.photo.height}
              priority
              className="h-24 w-24 rounded-full object-cover"
            />
            <h1 className="mt-6 text-[2.05em] font-semibold leading-[1.1] md:text-[2.4em]">{site.name}</h1>
            <p className="mt-5 text-[1.12em] leading-[1.6]">{site.tagline}</p>
            <div className="mt-5">
              <Links items={[{ label: "Email", href: `mailto:${site.email}` }, ...site.links, { label: "Resume", href: withBase(site.resumeUrl) }]} />
            </div>
          </header>
        </div>
        <Reeds className="block h-44 w-full lg:absolute lg:inset-0 lg:h-full" />
      </div>

      <main className="mx-auto max-w-[1120px] px-6 pb-28 md:px-10">
        {/* the line the reeds are drawn from, and the post it led to */}
        <p className="pt-3 text-[17px] text-quiet lg:text-right">
          <Link href="/blog/thinking-reed" className="underline-offset-[0.2em] hover:text-blue hover:underline">
            “Man is but a thinking reed.”
          </Link>
        </p>

        <div className="max-w-[660px]">
          <Section title="About">
            <div className="space-y-5">
              {site.bio.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <Part title="Experience">
              <Entries items={site.experience} />
            </Part>
            <Part title="Education">
              <Entries items={site.education} />
              <p className="mt-3">Courses so far: {site.coursework}.</p>
            </Part>
            <Part title="Skills">
              <dl className="space-y-3">
                {site.skills.map((s) => (
                  <div key={s.kind}>
                    <dt className="text-quiet">{s.kind}</dt>
                    <dd>{s.list}</dd>
                  </div>
                ))}
              </dl>
            </Part>
          </Section>

          <Section title="Projects">
            <ul className="space-y-12">
              {projects.map((p) => (
                <li key={p.slug} id={p.slug} className="scroll-mt-8">
                  <h3 className="text-[1.22em] font-semibold leading-snug">{p.title}</h3>
                  <p className="text-quiet">{p.when}</p>
                  <p className="mt-1.5">{p.summary}</p>
                  <div className="mt-2">
                    <Links items={p.links} />
                  </div>
                  {/* native details: works without JavaScript, and find-in-page can open it */}
                  <details className="group">
                    <summary className="link w-fit cursor-pointer list-none py-1 [&::-webkit-details-marker]:hidden">
                      <span className="group-open:hidden">How it works</span>
                      <span className="hidden group-open:inline">Show less</span>
                    </summary>
                    <div className="mt-4 space-y-4 border-l border-line pl-5">
                      {p.body.map((b) => (
                        <p key={b}>{b}</p>
                      ))}
                      <p>Built with {p.tools}.</p>
                      {p.image && (
                        <figure>
                          <Image src={withBase(p.image.src)} alt={p.image.alt} width={p.image.width} height={p.image.height} className="h-auto w-full" />
                          <figcaption className="mt-2 text-[16px] leading-normal text-quiet">{p.image.caption}</figcaption>
                        </figure>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Writing">
            <ul className="space-y-10">
              {posts.map((post) => (
                <li key={post.slug}>
                  <h3 className="text-[1.22em] font-semibold leading-snug">
                    <Link href={`/blog/${post.slug}`} className="link">
                      {post.title}
                    </Link>
                  </h3>
                  <p className="text-quiet">
                    <time dateTime={post.date}>{postDate(post.date)}</time>
                  </p>
                  <p className="mt-1.5">{post.summary}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Contact">
            <p>
              Email is the best way to reach me:{" "}
              <a href={`mailto:${site.email}`} className="link">
                {site.email}
              </a>
            </p>
          </Section>
        </div>
      </main>
    </>
  );
}
