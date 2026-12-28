import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { posts } from "@/content/posts";
import { pageMetadata } from "@/lib/pageMetadata";
import { postDate } from "@/lib/postFormat";
import { setPost } from "@/lib/smartQuotes";

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);
  return post ? pageMetadata(`/blog/${post.slug}`, post.title, post.summary) : {};
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const found = posts.find((p) => p.slug === slug);
  if (!found) notFound();
  const post = setPost(found);
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-28 pt-6 md:px-10 md:pt-8">
      <Link href="/" className="link inline-block py-2">
        Abhinav Lenkala
      </Link>
      <article className="max-w-[660px] pt-14 md:pt-20">
        <h1 className="text-[2.05em] font-semibold leading-[1.1] md:text-[2.4em]">{post.title}</h1>
        <p className="mt-3 text-quiet">
          <time dateTime={post.date}>{postDate(post.date)}</time>
        </p>
        <div className="mt-9 space-y-6 leading-[1.7]">
          {post.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {post.signoff && (
            <p>
              {post.signoff.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </p>
          )}
        </div>
      </article>
    </main>
  );
}
