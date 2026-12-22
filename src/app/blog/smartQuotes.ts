import type { Post } from "@/content/posts";

/**
 * Typographic apostrophes in a post: the text mixes curly ones (team’s,
 * That’s) with the odd straight one typed differently (I've) in the same
 * paragraph. Only the glyph changes, never the words.
 */
export function smartQuotes(text: string) {
  return text.replace(/(\w)'(\w)/g, "$1’$2");
}

/** The post with every paragraph and the sign-off set with typographic apostrophes. */
export function setPost(post: Post): Post {
  return { ...post, body: post.body.map(smartQuotes), signoff: post.signoff?.map(smartQuotes) };
}
