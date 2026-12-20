// The objects in the room you can click, the page each opens, and where the
// camera goes when you do. Meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = { position: Vec3; look: Vec3 };

/** The overview. The camera backs up as far as it needs to fit the room's width. */
export const homeView: View = { position: [0, 3.1, 9], look: [0, 1.15, -2.5] };

// Ordered left to right, so the arrow keys move around the room in order.
export const stations = [
  {
    href: "/blog",
    label: "Bookshelf",
    section: "Blog",
    view: { position: [-2.3, 1.5, -0.88], look: [-5.4, 1.25, -2.0] },
  },
  {
    href: "/contact",
    label: "Tunnel",
    section: "Contact",
    view: { position: [-4.7, 1.45, -4.1], look: [-4.7, 1.3, -10] },
    // The tunnel is too narrow to slide the camera sideways for the card.
    centered: true,
  },
  {
    href: "/about",
    label: "My locker",
    section: "About",
    view: { position: [-1.22, 1.6, -0.4], look: [-1.22, 1.35, -4.8] },
  },
  {
    href: "/projects",
    label: "Trophy cabinet",
    section: "Projects",
    view: { position: [3.35, 1.5, -1.1], look: [3.35, 1.15, -5] },
  },
  {
    href: "/resume",
    label: "Tactics board",
    section: "Resume",
    view: { position: [2.3, 1.55, -0.88], look: [5.4, 1.45, -2.0] },
  },
] satisfies { href: string; label: string; section: string; view: View; centered?: boolean }[];

export function stationIndex(pathname: string) {
  return stations.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
export function stationFor(pathname: string) {
  return stations[stationIndex(pathname)];
}
