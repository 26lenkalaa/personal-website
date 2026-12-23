// The objects in the room you can click, the page each opens, and where the
// camera goes when you do. Meters; the back wall is at z = -5.
type Vec3 = [number, number, number];
export type View = {
  position: Vec3;
  look: Vec3;
  /**
   * With the card below the object (phones, portrait tablets): the width and
   * height (m) of what has to show around `look`. The camera backs away from
   * `look`, along the line from `position`, until that fits between the Back
   * button and the card (a phone's card can leave a third of the screen),
   * but no further than `maxDistance`. (CameraRig shifts the lens so `look`
   * sits in the middle of that space.)
   */
  fit?: [number, number];
  maxDistance?: number;
};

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
    // Back far enough, and looking level enough, for the whole motto across
    // the top of the frame, clear of the Back button in the corner.
    view: { position: [0, 1.58, 0.1], look: [0, 1.5, -4.8] },
    // Turned only half as far for the card as the other spots: the motto runs
    // across above the card, and turning the full way pushed its start ("MAN
    // IS") off the left edge, behind the Back button.
    cardShift: 0.5,
    // With the card below (phones, portrait tablets) the room is too narrow
    // for the whole motto: my shirt and its sign, and what fits of the motto
    // over them (from the bench top to the motto's middle).
    phoneView: { position: [0, 1.62, 0.2], look: [0, 1.9, -4.6], fit: [1.0, 1.7], maxDistance: 8 },
    tallView: { position: [0, 1.62, 0.6], look: [0, 1.95, -4.6], fit: [2.8, 2.0], maxDistance: 8 },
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
    // Phones: the row of trophies, the width of the screen above the card.
    phoneView: { position: [3.55, 1.6, -1.6], look: [3.75, 1.47, -4.69], fit: [1.5, 0.65], maxDistance: 7.5 },
    // Portrait tablets: the whole glass case, with the PROJECTS sign and the
    // clock above it, the card below.
    tallView: { position: [3.3, 1.85, 0.4], look: [3.75, 2.1, -4.69], fit: [1.6, 1.95], maxDistance: 7.5 },
    // A project's own page, with the card below: its trophy, lifted out and
    // enlarged in front of the cabinet (see TrophyCabinet), whole above the card.
    itemView: { position: [3.6, 1.6, -1.6], look: [3.75, 1.53, -3.89], fit: [0.45, 0.78], maxDistance: 7.5 },
  },
  {
    href: "/resume",
    label: "Tactics board",
    section: "Resume",
    view: { position: [1.15, 1.55, -0.48], look: [4.35, 1.3, -1.3] },
    // With the card below, square on to the board (slid out on this page):
    // phones the board itself, portrait tablets the board and its sign.
    phoneView: { position: [1.35, 1.5, -0.54], look: [3.87, 1.38, -1.18], fit: [1.75, 1.15], maxDistance: 7.5 },
    tallView: { position: [-0.44, 1.68, -0.08], look: [3.87, 1.5, -1.18], fit: [1.75, 1.4], maxDistance: 7.5 },
  },
  {
    href: "/blog",
    label: "Boot room",
    section: "Blog",
    view: { position: [-1.0, 1.55, -1.36], look: [-4.3, 1.35, -2.2] },
    // With the card below, square on to the cork board: phones the board
    // (the clippings on it), portrait tablets the board, its sign and the boots.
    phoneView: { position: [-1.96, 1.58, -1.61], look: [-4.48, 1.66, -2.25], fit: [1.65, 1.08], maxDistance: 6.5 },
    tallView: { position: [-1.0, 1.6, -1.36], look: [-4.45, 1.8, -2.24], fit: [1.9, 1.6], maxDistance: 6.5 },
  },
  {
    href: "/contact",
    label: "Tunnel",
    section: "Contact",
    // The walk-out: down the tunnel to about 2 m short of the pitch, where the
    // stadium's big screen (StadiumScreen, 1.74 m up at z = -10) reads clearly
    // over the exit, with the exit's crest above it.
    view: { position: [-3.75, 1.45, -7.8], look: [-3.75, 1.56, -10] },
    // Turned only a quarter as far as the other spots: enough to keep the exit
    // clear of the card on a 1280 px screen. Further aimed the camera at the
    // corridor's side wall.
    cardShift: 0.25,
    // With the card below, the screen is the target (CameraRig lifts it into
    // the space above the card). Phones stand a little further back, so the
    // whole screen fits their narrow frame.
    phoneView: { position: [-3.75, 1.45, -7.4], look: [-3.75, 1.74, -10] },
    tallView: { position: [-3.75, 1.45, -7.8], look: [-3.75, 1.74, -10] },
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
  /** The view of one of its items (a project's trophy) on a sub-page, with the card below. */
  itemView?: View;
  /** How far the view turns to make room for the card beside it (1: the card's half-width; 0: not at all). */
  cardShift?: number;
}[];

export function stationIndex(pathname: string) {
  return stations.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + "/"));
}
export function stationFor(pathname: string) {
  return stations[stationIndex(pathname)];
}
