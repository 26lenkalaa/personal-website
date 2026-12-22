// The objects in the room you can click, the page each opens, and where the
// camera goes when you do. Meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = { position: Vec3; look: Vec3 };

/** The overview. The camera backs up as far as it needs to fit the room's width. */
// Near eye level and only slightly downward: a high camera looking down made
// the room read like a toy diorama, and showed a lot of empty floor.
// At standing eye height and looking nearly level, like a photographer in the
// room: from higher up the room read as a miniature model. A touch below eye
// height (1.55 m), like a broadcast camera on the dressing-room floor.
export const homeView: View = { position: [0, 1.5, 6.6], look: [0, 1.32, -2.8] };

// The order the bottom bar, the phones' link bar and the arrow keys step
// through, wrapping at the ends: About, Projects, Resume, Blog, Contact. It's
// one lap around the room, starting at my locker and heading right.
export const stations = [
  {
    href: "/about",
    label: "My locker",
    section: "About",
    // Back far enough, and looking level enough, for the whole motto across
    // the top of the frame, clear of the Back button in the corner.
    view: { position: [0, 1.58, 0.1], look: [0, 1.5, -4.8] },
    // Turned only half as far for the card as the other spots: the motto runs
    // across above the card, and turning the full way pushed its start ("MAN
    // IS") off the left edge, behind the Back button.
    cardShift: 0.5,
    // With the card below (phones, portrait tablets) the room is too narrow
    // for the whole motto: aimed higher, so what shows of it sits below the
    // Back button instead of behind it, with the sign and shirts under it.
    phoneView: { position: [0, 1.58, 0.6], look: [0, 2.0, -4.8] },
    tallView: { position: [0, 1.58, 0.6], look: [0, 2.0, -4.8] },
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
    // Portrait tablets: a little further back and aimed higher, so the
    // PROJECTS sign and the clock show above the cabinet, the card below it.
    tallView: { position: [3.3, 1.8, 0.4], look: [3.75, 1.6, -5] },
  },
  {
    href: "/resume",
    label: "Tactics board",
    section: "Resume",
    view: { position: [1.15, 1.55, -0.48], look: [4.35, 1.3, -1.3] },
    // Portrait tablets: further back along the same line, so the whole board
    // and its sign fit between the Back button and the card below.
    tallView: { position: [-0.48, 1.68, -0.06], look: [4.35, 1.45, -1.3] },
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
    // Never turned for the card: the corridor is too narrow, and turning it
    // aims the camera at the side wall. (The card sits over that wall.)
    cardShift: 0,
  },
] satisfies {
  href: string;
  label: string;
  section: string;
  view: View;
  /** The view on phones, where the card sits below the object. */
  phoneView?: View;
  /** The view on portrait tablets (taller than wide, 768px and up), where the card also sits below. */
  tallView?: View;
  /** How far the view turns to make room for the card beside it (1: the card's half-width; 0: not at all). */
  cardShift?: number;
}[];

export function stationIndex(pathname: string) {
  return stations.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
export function stationFor(pathname: string) {
  return stations[stationIndex(pathname)];
}
