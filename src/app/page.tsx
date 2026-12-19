import { site } from "@/content/site";

// The room itself is the home page; it lives in the layout so it stays put
// while panels open and close. This text is for screen readers and search.
export default function Home() {
  return (
    <div className="sr-only">
      <h1>{site.name}</h1>
      <p>{site.tagline}</p>
    </div>
  );
}
