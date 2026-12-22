// The club crest as a filled badge: a navy shield with a gold edge, three gold
// reeds rising through it ("man is but a thinking reed") and, when there's
// room, the initials. Plain canvas drawing with no imports, so the icon script
// (scripts/make-icons.mjs) can bundle it too.

export type CrestColours = { shield: string; edge: string; reed: string; letters: string };

export const CREST_COLOURS: CrestColours = { shield: "#132257", edge: "#c9a55a", reed: "#c9a55a", letters: "#f5f7fb" };

/**
 * Draws the badge centred on (cx, cy), `size` wide (and about 1.18x as tall).
 * `font` is a canvas font family for the initials; leave `initials` empty to
 * draw the badge without them (tiny sizes such as the favicon).
 */
export function drawCrestBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  { initials = "AL", font = "sans-serif", colours = CREST_COLOURS }: { initials?: string; font?: string; colours?: CrestColours } = {},
) {
  const w = size;
  const h = size * 1.18;
  ctx.save();
  ctx.translate(cx, cy - h / 2);
  const shield = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.lineTo(w / 2, h * 0.48);
    ctx.bezierCurveTo(w / 2, h * 0.8, w * 0.22, h * 0.93, 0, h);
    ctx.bezierCurveTo(-w * 0.22, h * 0.93, -w / 2, h * 0.8, -w / 2, h * 0.48);
    ctx.closePath();
  };
  shield();
  ctx.fillStyle = colours.shield;
  ctx.fill();
  ctx.save();
  shield();
  ctx.clip();
  // three reeds from the foot of the shield, each with a seed head and a leaf
  ctx.strokeStyle = colours.reed;
  ctx.fillStyle = colours.reed;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1, size * 0.055);
  const reeds: [number, number, number][] = [
    [-0.16, -0.1, 0.2],
    [0, 0.03, 0.12],
    [0.16, 0.12, 0.22],
  ];
  for (const [x0, bend, top] of reeds) {
    const bx = x0 * w;
    const tx = (x0 + bend) * w;
    const ty = top * h;
    ctx.beginPath();
    ctx.moveTo(bx * 0.4, h);
    ctx.quadraticCurveTo(bx, h * 0.55, tx, ty + size * 0.12);
    ctx.stroke();
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(bend * 1.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.045, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // the initials across the lower shield, on a navy band so the reeds pass behind
  if (initials) {
    const bandY = h * 0.6;
    const bandH = h * 0.2;
    ctx.fillStyle = colours.shield;
    ctx.fillRect(-w * 0.36, bandY, w * 0.72, bandH);
    ctx.fillStyle = colours.letters;
    ctx.font = `700 ${size * 0.3}px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, 0, bandY + bandH / 2 + size * 0.01);
  }
  // the gold edge on top of everything
  shield();
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.strokeStyle = colours.edge;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
