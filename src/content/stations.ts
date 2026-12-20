import { posts } from "./posts";

// The objects in the room you can click, the page each opens, and where the
// camera goes when you do. Meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = { position: Vec3; look: Vec3 };

/** The overview. The camera backs up as far as it needs to fit the room's width. */
// Near eye level and only slightly downward: a high camera looking down made
// the room read like a toy diorama, and showed a lot of empty floor.
export const homeView: View = { position: [0, 2.15, 6.6], look: [0, 1.2, -2.8] };

// Ordered left to right, so the arrow keys move around the room in order.
export const stations = [
  {
    href: "/blog",
    label: "Bookshelf",
    section: "Blog",
    view: { position: [-1.0, 1.55, -1.36], look: [-4.3, 1.35, -2.2] },
    // Left out of the menus (the team sheet, the link bar, the arrow keys) while
    // the blog has no posts. The bookshelf and /blog still work, and adding the
    // first post to posts.ts puts it back in the menus on its own.
    hidden: posts.length === 0,
  },
  {
    href: "/contact",
    label: "Tunnel",
    section: "Contact",
    view: { position: [-3.75, 1.45, -5.55], look: [-3.75, 1.3, -10] },
    // The tunnel is too narrow to slide the camera sideways for the card.
    centered: true,
  },
  {
    href: "/about",
    label: "My locker",
    section: "About",
    view: { position: [0, 1.6, -0.4], look: [0, 1.35, -4.8] },
  },
  {
    href: "/projects",
    label: "Trophy cabinet",
    section: "Projects",
    view: { position: [3.35, 1.55, -1.15], look: [3.75, 1.15, -5] },
  },
  {
    href: "/resume",
    label: "Tactics board",
    section: "Resume",
    view: { position: [1.15, 1.55, -0.48], look: [4.35, 1.3, -1.3] },
  },
] satisfies { href: string; label: string; section: string; view: View; centered?: boolean; hidden?: boolean }[];

/** The spots the menus list, in the same left-to-right order. */
export const navStations = stations.filter((s) => !("hidden" in s && s.hidden));

export function stationIndex(pathname: string) {
  return stations.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
export function stationFor(pathname: string) {
  return stations[stationIndex(pathname)];
}
