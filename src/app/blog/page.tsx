import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../sitePaths";
import { FocusCard } from "@/components/FocusCard";
import Link from "next/link";
import { Arrow } from "@/components/Arrow";
import { posts } from "@/content/posts";
import { postDate } from "@/lib/postFormat";

export const metadata: Metadata = { ...pageMetadata("Blog", "/blog/"), ...canonical("/blog") };

export default function Blog() {
  if (posts.length === 0) {
    return (
      <FocusCard eyebrow="Blog" title="Nothing here yet">
        <p>
          I&apos;m working on my first few posts. When they&apos;re ready, each one will be pinned up
          on the boot-room board.
        </p>
      </FocusCard>
    );
  }
  return (
    <FocusCard eyebrow="Blog" title="Writing">
      <p>Each post is a clipping pinned to the boot-room board. Pick one to read it.</p>
      <ul className="mt-4 space-y-2.5">
        {posts.map((post) => (
          <li key={post.slug}>
            {/* the whole box is the link, with a plain "read" line so it's obvious */}
            <Link
              href={`/blog/${post.slug}`}
              className="group block rounded-[4px] border border-navy/15 bg-white/50 px-4 py-3.5 transition-colors hover:border-navy/40 hover:bg-white"
            >
              <span className="flex items-baseline justify-between gap-4">
                <span className="font-display text-[22px] font-bold leading-tight text-navy">{post.title}</span>
                <span className="shrink-0 text-sm text-navy/70">{postDate(post.date)}</span>
              </span>
              <span className="mt-1.5 block text-sm leading-relaxed text-navy/70">{post.summary}</span>
              <span className="mt-2.5 inline-flex items-center gap-1.5 font-label text-[15px] font-semibold tracking-[0.04em] text-navy">
                Read the post <Arrow className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </FocusCard>
  );
}
