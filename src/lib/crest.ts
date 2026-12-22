// The club crest as a filled badge, drawn like an embroidered kit crest: a deep
// navy shield with a gold edge, three tapered reeds rising through it ("man is
// but a thinking reed") in gold thread, and the initials in the motto's serif
// on a banner. Plain canvas drawing with no imports, so the icon script
// (scripts/make-icons.mjs) can bundle it too.
//
// Every line is at least ~2% of the badge's width, so nothing goes thinner
// than about a pixel and a half where the badge is small on screen (a hairline
// there only blurs or shimmers). `embroidered` adds what makes it read as a
// stitched patch on a shirt: a navy merrowed border, a little lift off the
// fabric and bevelled thread edges.

export type CrestColours = {
  shield: string;
  edge: string;
  reed: string;
  letters: string;
  /** the navy field's top colour (it shades down to `shield`) */
  field?: string;
  /** the gold thread's lit top and shaded foot (defaults suit a neutral light) */
  light?: string;
  deep?: string;
};

export const CREST_COLOURS: CrestColours = { shield: "#101c4a", edge: "#c9a55a", reed: "#c9a55a", letters: "#e9c97c" };

/** Gold thread: a gentle light-to-dark vertical shade across the given height, so it reads as metallic. */
function gold(ctx: CanvasRenderingContext2D, top: number, bottom: number, base: string, light = "#f6e2a8", deep = "#a07e3c") {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, light);
  g.addColorStop(0.5, base);
  g.addColorStop(1, deep);
  return g;
}

/**
 * Raised-thread shading inside a filled shape: a light edge along its top and
 * a dark edge along its bottom, as satin stitches catch an overhead light.
 */
function bevel(ctx: CanvasRenderingContext2D, path: () => void, d: number, light = 0.55, dark = 0.4) {
  for (const [dy, colour] of [
    [d, `rgba(255,248,225,${light})`],
    [-d, `rgba(20,14,4,${dark})`],
  ] as const) {
    ctx.save();
    path();
    ctx.clip();
    // the shape's own outline, moved: what shows inside the clip is a crescent along one side
    ctx.translate(0, dy);
    path();
    ctx.lineWidth = Math.abs(d) * 2;
    ctx.strokeStyle = colour;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws the badge centred on (cx, cy), `size` wide (and about 1.2x as tall).
 * `font` is a canvas font family for the initials (the motto's serif reads
 * best); leave `initials` empty for tiny sizes such as the favicon, where a
 * simpler badge is drawn. `embroidered` draws it as a stitched patch (for the
 * shirt); without it the badge is flat (the site icons).
 */
export function drawCrestBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  {
    initials = "AL",
    font = "serif",
    colours = CREST_COLOURS,
    embroidered = false,
  }: { initials?: string; font?: string; colours?: CrestColours; embroidered?: boolean } = {},
) {
  const w = size;
  const h = size * 1.2;
  const tiny = size < 40;
  const stitched = embroidered && !tiny;
  ctx.save();
  ctx.translate(cx, cy - h / 2);
  const shield = (inset: number) => {
    const hw = w / 2 - inset;
    ctx.beginPath();
    ctx.moveTo(-hw, inset);
    // a shallow dip in the top edge, like a modern club shield
    ctx.quadraticCurveTo(0, inset + h * 0.05, hw, inset);
    ctx.lineTo(hw, h * 0.46);
    ctx.bezierCurveTo(hw, h * 0.78, hw * 0.45, h * 0.9, 0, h - inset * 1.2);
    ctx.bezierCurveTo(-hw * 0.45, h * 0.9, -hw, h * 0.78, -hw, h * 0.46);
    ctx.closePath();
  };

  if (stitched) {
    // the patch sits a touch proud of the shirt: a soft contact shadow under it
    const border = size * 0.03;
    ctx.save();
    ctx.shadowColor = "rgba(18,22,40,0.28)";
    ctx.shadowBlur = size * 0.018;
    ctx.shadowOffsetY = size * 0.008;
    shield(-border);
    ctx.fillStyle = colours.shield;
    ctx.fill();
    ctx.restore();
    // merrowed edge: the navy overlocked border catches the light along its top
    bevel(ctx, () => shield(-border), size * 0.008, 0.18, 0.25);
  }

  // outer gold rim
  shield(0);
  ctx.fillStyle = gold(ctx, 0, h, colours.edge, colours.light, colours.deep);
  ctx.fill();
  if (stitched) bevel(ctx, () => shield(0), size * 0.012, 0.6, 0.3);
  // navy field inside it
  const rim = Math.max(1.2, size * 0.075);
  shield(rim);
  const field = ctx.createLinearGradient(0, 0, 0, h);
  field.addColorStop(0, colours.field ?? "#1b2b66");
  field.addColorStop(1, colours.shield);
  ctx.fillStyle = field;
  ctx.fill();
  if (stitched) {
    // the field sits under the rim's thread: a thin shadow just inside it
    ctx.save();
    shield(rim);
    ctx.clip();
    shield(rim);
    ctx.lineWidth = size * 0.03;
    ctx.strokeStyle = "rgba(4,8,24,0.45)";
    ctx.stroke();
    ctx.restore();
  }
  // inner gold line
  if (!tiny) {
    shield(rim * 1.8);
    ctx.lineWidth = size * 0.026;
    ctx.strokeStyle = colours.edge;
    ctx.stroke();
  }

  ctx.save();
  shield(rim);
  ctx.clip();
  // three reeds: tapered stems (filled, wide at the foot, fine at the tip),
  // slim seed heads and a leaf off each
  // mirror-symmetric about the shield's centre line: the outer reeds lean out
  // by the same amount and reach the same height, the middle one stands straight
  const reeds: [number, number, number][] = [
    [-0.15, -0.1, 0.2],
    [0.0, 0.0, 0.12],
    [0.15, 0.1, 0.2],
  ];
  // each reed is three stitched pieces, drawn stem, leaf, head: each one is
  // filled and bevelled on its own, the way embroidery lays one element over another
  const pieces: (() => void)[][] = [];
  for (const [x0, bend, top] of reeds) {
    const bx = x0 * w * 0.5;
    const tx = (x0 + bend) * w;
    const ty = top * h + size * 0.16;
    const midX = x0 * w;
    const foot = Math.max(1, size * (tiny ? 0.05 : 0.042));
    const tip = Math.max(0.6, size * (tiny ? 0.01 : 0.018));
    const reed: (() => void)[] = [];
    reed.push(() => {
      ctx.beginPath();
      ctx.moveTo(bx - foot, h);
      ctx.quadraticCurveTo(midX - foot * 0.6, h * 0.55, tx - tip, ty);
      ctx.lineTo(tx + tip, ty);
      ctx.quadraticCurveTo(midX + foot * 0.6, h * 0.55, bx + foot, h);
      ctx.closePath();
    });
    if (!tiny && x0 !== 0) {
      // a leaf curling away from each outer stem, to a clean point (none on the
      // middle one, which would lean the design to one side)
      const side = x0 >= 0 ? 1 : -1;
      const lx = midX * 0.85;
      const ly = h * 0.68;
      reed.push(() => {
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx + side * size * 0.17, ly - size * 0.03, lx + side * size * 0.23, ly - size * 0.21);
        ctx.quadraticCurveTo(lx + side * size * 0.1, ly - size * 0.1, lx, ly - size * 0.045);
        ctx.closePath();
      });
    }
    // seed head: a slim spindle with pointed ends, leaning with the stem
    const hx = tx;
    const hy = ty - size * 0.075;
    const len = size * 0.105;
    const half = size * (tiny ? 0.05 : 0.034);
    const a = bend * 1.1;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const p = (u: number, v: number): [number, number] => [hx + u * ca - v * sa, hy + u * sa + v * ca];
    reed.push(() => {
      ctx.beginPath();
      ctx.moveTo(...p(0, -len));
      ctx.bezierCurveTo(...p(half * 1.35, -len * 0.55), ...p(half * 1.35, len * 0.55), ...p(0, len));
      ctx.bezierCurveTo(...p(-half * 1.35, len * 0.55), ...p(-half * 1.35, -len * 0.55), ...p(0, -len));
      ctx.closePath();
    });
    pieces.push(reed);
  }
  const thread = gold(ctx, h * 0.1, h, colours.reed, colours.light, colours.deep);
  for (const reed of pieces) {
    reed.forEach((piece, i) => {
      piece();
      ctx.fillStyle = thread;
      ctx.fill();
      // the stems are too slim for a dark edge (it splits them in two): a light one only
      if (stitched) bevel(ctx, piece, size * 0.008, 0.5, i === 0 ? 0 : 0.3);
    });
  }
  ctx.restore();

  // the initials on a banner across the lower shield, so the reeds pass behind it
  if (initials && !tiny) {
    const by = h * 0.585;
    const bh = h * 0.2;
    const bw = w * 0.76;
    const banner = () => {
      ctx.beginPath();
      ctx.moveTo(-bw / 2, by);
      ctx.lineTo(bw / 2, by);
      ctx.lineTo(bw / 2 - bh * 0.25, by + bh / 2);
      ctx.lineTo(bw / 2, by + bh);
      ctx.lineTo(-bw / 2, by + bh);
      ctx.lineTo(-bw / 2 + bh * 0.25, by + bh / 2);
      ctx.closePath();
    };
    if (stitched) {
      // the banner is stitched over the reeds: a little shadow beneath it
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = size * 0.02;
      ctx.shadowOffsetY = size * 0.01;
      banner();
      ctx.fillStyle = colours.shield;
      ctx.fill();
      ctx.restore();
    }
    banner();
    ctx.fillStyle = colours.shield;
    ctx.fill();
    ctx.lineWidth = size * 0.022;
    ctx.lineJoin = "miter";
    ctx.strokeStyle = gold(ctx, by, by + bh, colours.edge, colours.light, colours.deep);
    ctx.stroke();
    ctx.font = `700 ${size * 0.235}px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ty = by + bh / 2 + size * 0.01;
    if (stitched) {
      // raised letters: a dark edge below each, then the thread itself
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillText(initials, 0, ty + size * 0.012);
    }
    ctx.fillStyle = gold(ctx, by, by + bh, colours.letters, colours.light, colours.deep);
    ctx.fillText(initials, 0, ty);
  }
  ctx.restore();
}
