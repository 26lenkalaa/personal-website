// Each post is a book on the shelf, and gets its own page at /blog/<slug>.
export type Post = {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  /** Sentences quoted word for word from the post, for lists and link previews. */
  summary: string;
  /** The post, paragraph by paragraph, exactly as written. */
  body: string[];
  /** The closing lines, exactly as written. */
  signoff?: string[];
};

export const posts: Post[] = [
  {
    slug: "thinking-reed",
    title: "Thinking Reed",
    date: "2026-12-20",
    summary:
      "Thinking is slowly going extinct. This sounds strange, but with the mass adoption of artificial intelligence, we as a society have had to think less.",
    body: [
      "Ao Ashi follows a young boy from rural Japan who gets scouted to play for a professional team’s academy. At the academy, the boy faces countless challenges but grows through them while also forming lifelong bonds with others pursuing the same dream: reaching the professional stage. The manga is an incredible read, and I've reread it over 10 times. I highly recommend it. However, the biggest lesson I got from Ao Ashi has nothing to do with soccer or friendship; it comes from a line in Chapter 6: “A human being is but a thinking reed”.",
      "Thinking is slowly going extinct. This sounds strange, but with the mass adoption of artificial intelligence, we as a society have had to think less. I am no exception; ever since ChatGPT came out in my first year of high school, my go-to when I struggle with a problem is to ask AI for the solution. That is, in fact, why I decided to create this blog. Each post is my own unfiltered thoughts without any influence coming from any artificial intelligence model. I digress.",
      "Humanity’s greatest asset has always been our ability to think. We are not faster than a cheetah, not stronger than a gorilla, and not able to fly like birds, but we have reached the moon, cured countless diseases, and figured out how to manufacture intelligence. Why? Because humans can think. So what does a world without thinking look like?",
      "That’s a question I have no answer to. As a society, artificial intelligence is without a doubt going to play the most pivotal role in driving innovation. Still, we as a society must learn not to use it as a crutch. I think this is especially important for youth; a child must learn to think critically before they learn to prompt a large language model. We also must not look at artificial intelligence as the villain, because our own choices hinder our growth.",
      "We have witnessed the power of combining artificial intelligence with humanity’s critical thinking many times over the last few weeks as millennium problems continue to be solved. Beyond just those problems, countless discoveries in various fields have been made through the partnership of humans and artificial intelligence. That is what we, as a society, should be looking toward. We must use artificial intelligence as a partner and tool that can help us grow and solve problems, but we must not allow it to become a crutch. We must continue to think, for man is but a thinking reed.",
    ],
    signoff: ["Thank you,", "Abhinav Lenkala"],
  },
];
