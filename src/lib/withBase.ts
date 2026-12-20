/** Prefixes a /public file path with the site's base path (/personal-website on GitHub Pages). */
export function withBase(path: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
}
