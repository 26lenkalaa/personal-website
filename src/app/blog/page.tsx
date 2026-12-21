import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { FocusCard } from "@/components/FocusCard";
import Link from "next/link";
import { posts } from "@/content/posts";
import { postDate } from "@/lib/postFormat";

export const metadata: Metadata = pageMetadata("Blog", "/blog/");

export default function Blog() {
  if (posts.length === 0) {
    return (
      <FocusCard eyebrow="Blog" title="Nothing here yet">
        <p>
          I&apos;m working on my first few posts. When they&apos;re ready, each one will show up on
          this shelf as a book.
        </p>
      </FocusCard>
    );
  }
  return (
    <FocusCard eyebrow="Blog" title="Writing">
      <p>Each post is a book on the shelf. Pick one to read it.</p>
      <ul className="mt-4 divide-y divide-navy/10 border-y border-navy/10">
        {posts.map((post) => (
          <li key={post.slug}>
            <Link href={`/blog/${post.slug}`} className="group block py-3">
              <span className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-navy transition group-hover:translate-x-0.5">{post.title}</span>
                <span className="shrink-0 text-sm text-navy/50">{postDate(post.date)}</span>
              </span>
              <span className="mt-1 block text-sm text-navy/65">{post.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </FocusCard>
  );
}
