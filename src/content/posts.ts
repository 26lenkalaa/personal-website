// Each post is a book on the shelf. The shelf starts empty ("pre-season").
export type Post = {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  summary: string;
};

export const posts: Post[] = [];
