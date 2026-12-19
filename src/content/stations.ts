// The objects in the room you can click, the page each opens, and where the
// camera goes. Positions are in meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = { position: Vec3; look: Vec3 };

export const homeView: View = { position: [0, 2.8, 10.5], look: [0, 1.25, -2] };

export const stations = [
  {
    href: "/about",
    object: "Locker",
    section: "About",
    view: { position: [-1.0, 1.55, -1.0], look: [-1.0, 1.35, -4.7] },
  },
  {
    href: "/projects",
    object: "Trophy cabinet",
    section: "Projects",
    view: { position: [3.4, 1.5, -1.0], look: [3.4, 1.2, -4.7] },
  },
  {
    href: "/blog",
    object: "Bookshelf",
    section: "Blog",
    view: { position: [-2.2, 1.5, -1.6], look: [-5.75, 1.2, -1.6] },
  },
  {
    href: "/resume",
    object: "Tactics board",
    section: "Resume",
    view: { position: [2.4, 1.65, -1.6], look: [5.8, 1.6, -1.6] },
  },
  {
    href: "/contact",
    object: "Tunnel",
    section: "Contact",
    view: { position: [-4.4, 1.55, -1.2], look: [-4.4, 1.3, -7] },
  },
] satisfies { href: string; object: string; section: string; view: View }[];

export function stationFor(pathname: string) {
  return stations.find((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
