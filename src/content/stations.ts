// The objects in the room you can click, the page each opens, and where the
// camera goes when you do. Meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = { position: Vec3; look: Vec3 };

/** The overview: where its camera stands. CameraRig zooms the lens to fit the room's width from here. */
// Near the front of the room, a little left of centre and a touch below eye
// height, like a camera operator on the dressing-room floor: from dead centre
// the room read as a symmetrical diorama, and from higher up as a miniature.
// (`look` is where it aims on a 16:10 screen; the rig works it out for each screen.)
export const homeView: View = { position: [-1, 1.5, 8.5], look: [0.1, 1.67, -2.4] };

// The order the bottom bar, the phones' link bar and the arrow keys step
// through, wrapping at the ends: About, Projects, Resume, Blog, Contact. It's
// one lap around the room, starting at my locker and heading right.
export const stations = [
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
    // Far enough back to show the whole TaBet TV above the cabinet as well as
    // the cabinet's base (from closer in, the TV's bottom edge was cut off by
    // the top of the screen), and high enough that the PROJECTS sign doesn't
    // hide the TV's bottom line.
    view: { position: [3.35, 1.75, -0.2], look: [3.75, 1.5, -5] },
    // Phones keep the closer view: their card covers the lower half, and from
    // here the TV sits wholly above the screen instead of half on it.
    phoneView: { position: [3.35, 1.55, -1.15], look: [3.75, 1.15, -5] },
  },
  {
    href: "/resume",
    label: "Tactics board",
    section: "Resume",
    view: { position: [1.15, 1.55, -0.48], look: [4.35, 1.3, -1.3] },
  },
  {
    href: "/blog",
    label: "Boot room",
    section: "Blog",
    view: { position: [-1.0, 1.55, -1.36], look: [-4.3, 1.35, -2.2] },
  },
  {
    href: "/contact",
    label: "Tunnel",
    section: "Contact",
    view: { position: [-3.75, 1.45, -5.55], look: [-3.75, 1.3, -10] },
    // The tunnel is too narrow to slide the camera sideways for the card.
    centered: true,
  },
] satisfies { href: string; label: string; section: string; view: View; phoneView?: View; centered?: boolean }[];

export function stationIndex(pathname: string) {
  return stations.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
export function stationFor(pathname: string) {
  return stations[stationIndex(pathname)];
}
