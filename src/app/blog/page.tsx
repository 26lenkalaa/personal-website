import type { Metadata } from "next";
import { Panel } from "@/components/Panel";
import { posts } from "@/content/posts";

export const metadata: Metadata = { title: "Blog" };

export default function Blog() {
  return (
    <Panel section="The Bookshelf" kicker="Notes, write-ups, match reports" title="Blog">
      {posts.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-ink/20 p-8 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-kit">
            Notice to supporters
          </p>
          <p className="mt-3 font-display text-5xl uppercase">Pre-season</p>
          <p className="mx-auto mt-3 max-w-sm text-lg text-ink/70">
            The shelf is empty for now. The first posts are still in training, so check back soon.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-ink/10">
          {posts.map((post) => (
            <li key={post.slug} className="py-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/50">
                {post.date}
              </p>
              <h2 className="mt-1 font-display text-3xl uppercase">{post.title}</h2>
              <p className="mt-1 text-ink/70">{post.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
