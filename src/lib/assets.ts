import { withBase } from "./withBase";

// Content hashes of the room's models and light maps, worked out at build time
// (next.config.ts).
const versions: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_ASSET_VERSIONS ?? "{}");

/**
 * The URL of a model or light map in /public, with the base path and a hash of
 * the file's contents, so a deploy that changes the file can't be paired with
 * an old cached copy.
 */
export function assetUrl(path: string) {
  const v = versions[path];
  return withBase(v ? `${path}?v=${v}` : path);
}
