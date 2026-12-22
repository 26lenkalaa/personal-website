import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostView } from "@/components/PostView";
import { posts } from "@/content/posts";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../../sitePaths";
import { setPost } from "../smartQuotes";

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);
  if (!post) return { title: "Blog" };
  return { ...pageMetadata(post.title, `/blog/${post.slug}/`, post.summary), ...canonical(`/blog/${post.slug}`) };
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const i = posts.findIndex((p) => p.slug === slug);
  if (i < 0) notFound();
  return <PostView post={setPost(posts[i])} number={i + 1} />;
}
