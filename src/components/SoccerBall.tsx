/**
 * A classic soccer ball drawn in SVG: a white ball with a navy pentagon in the
 * middle and the edges of the surrounding panels showing around it.
 */
export function SoccerBall({ className = "h-12 w-12" }: { className?: string }) {
  // centre pentagon, then five panels pointing outwards from each of its corners
  const pent = (cx: number, cy: number, r: number, rot: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = rot + (i * 2 * Math.PI) / 5;
      return `${(cx + r * Math.sin(a)).toFixed(2)},${(cy - r * Math.cos(a)).toFixed(2)}`;
    }).join(" ");
  const outer = Array.from({ length: 5 }, (_, i) => {
    const a = Math.PI / 5 + (i * 2 * Math.PI) / 5;
    return { x: 50 + 47 * Math.sin(a), y: 50 - 47 * Math.cos(a), rot: a };
  });
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <clipPath id="ball-clip">
          <circle cx="50" cy="50" r="46" />
        </clipPath>
        <radialGradient id="ball-shade" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#e9edf3" />
          <stop offset="100%" stopColor="#b8c2d3" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="url(#ball-shade)" />
      <g clipPath="url(#ball-clip)" fill="#132257" stroke="#0c1636" strokeWidth="1" strokeLinejoin="round">
        <polygon points={pent(50, 50, 15, 0)} />
        {outer.map((p, i) => (
          <polygon key={i} points={pent(p.x, p.y, 13, p.rot + Math.PI)} />
        ))}
      </g>
      {/* seams from the centre panel out to the edge ones */}
      <g clipPath="url(#ball-clip)" stroke="#132257" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
        {Array.from({ length: 5 }, (_, i) => {
          const a = (i * 2 * Math.PI) / 5;
          return (
            <line
              key={i}
              x1={(50 + 15 * Math.sin(a)).toFixed(2)}
              y1={(50 - 15 * Math.cos(a)).toFixed(2)}
              x2={(50 + 34 * Math.sin(a)).toFixed(2)}
              y2={(50 - 34 * Math.cos(a)).toFixed(2)}
            />
          );
        })}
      </g>
      <circle cx="50" cy="50" r="46" fill="none" stroke="#0c1636" strokeOpacity="0.25" strokeWidth="1.5" />
    </svg>
  );
}

// Without a graphics card the page's own frames are drawn on the CPU too, taking
// turns with the 3D room's. While the room drawn in software is being set up
// and first drawn, the page marks itself `data-room-warmup` (see Scene.tsx) and
// the ball rests on the ground instead of bouncing: its sixty frames a second
// were taking most of those turns, and the room's first frame took about ten
// times as long.
const RESTING = "[html[data-room-warmup]_&]:animate-none!";

/** The loading animation: a soccer ball bouncing, spinning, with a shadow that squashes. */
export function BallLoader({ label = "Loading the room…", children }: { label?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center">
      <div className="relative h-28 w-16">
        <div
          className={`absolute left-1/2 top-0 will-change-transform ${RESTING} [html[data-room-warmup]_&]:[transform:translate3d(-50%,56px,0)]!`}
          style={{ animation: "bounce-ball 0.9s infinite" }}
        >
          <div className={`will-change-transform ${RESTING}`} style={{ animation: "spin-ball 2.4s linear infinite" }}>
            <SoccerBall className="h-14 w-14" />
          </div>
        </div>
        <div
          className={`absolute bottom-0 left-1/2 h-2 w-12 rounded-[50%] bg-black/50 will-change-transform ${RESTING} [html[data-room-warmup]_&]:[transform:translate3d(-50%,0,0)]!`}
          style={{ animation: "ball-shadow 0.9s infinite" }}
        />
      </div>
      <p className="mt-5 max-w-sm px-6 text-center text-sm text-lily/80" role="status">
        {label}
      </p>
      {children}
    </div>
  );
}
