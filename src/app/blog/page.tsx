import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { FocusCard } from "@/components/FocusCard";
import { posts } from "@/content/posts";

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
      <ul className="divide-y divide-navy/10 border-y border-navy/10">
        {posts.map((post) => (
          <li key={post.slug} className="py-3">
            <p className="font-semibold text-navy">{post.title}</p>
            <p className="text-sm text-navy/50">{post.date}</p>
          </li>
        ))}
      </ul>
    </FocusCard>
  );
}
