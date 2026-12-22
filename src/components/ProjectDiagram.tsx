/**
 * Simple architecture diagrams for each project, drawn as SVG from what the
 * projects' own READMEs describe. Boxes are placed by hand on a 520-wide grid;
 * arrows run between box edges.
 */

type Node = { id: string; x: number; y: number; w: number; label: string; sub?: string; tone?: "navy" | "gold" | "soft" };
type Edge = { from: string; to: string; label?: string; dashed?: boolean };
type Diagram = { title: string; height: number; nodes: Node[]; edges: Edge[] };

const H = 50; // box height

const diagrams: Record<string, Diagram> = {
  tabet: {
    title: "How a TaBet forecast is made and published",
    height: 380,
    nodes: [
      { id: "data", x: 10, y: 10, w: 160, label: "FPL + API-Football", sub: "4,000+ matches since 2015", tone: "soft" },
      { id: "xi", x: 180, y: 10, w: 160, label: "Line-up sources", sub: "Scout · RotoWire", tone: "soft" },
      { id: "odds", x: 350, y: 10, w: 160, label: "Market odds", sub: "benchmark, never an input", tone: "soft" },
      { id: "db", x: 10, y: 115, w: 150, label: "Supabase", sub: "private match data", tone: "soft" },
      { id: "model", x: 175, y: 115, w: 165, label: "Model", sub: "Dixon-Coles + xG + XI", tone: "navy" },
      { id: "api", x: 10, y: 220, w: 150, label: "Express API", sub: "on Vercel", tone: "navy" },
      { id: "log", x: 290, y: 220, w: 220, label: "GitHub Actions logger", sub: "every 30 min · append-only", tone: "navy" },
      { id: "site", x: 110, y: 320, w: 300, label: "Website", sub: "Matches · Research · Notebook", tone: "gold" },
    ],
    edges: [
      { from: "data", to: "db" },
      { from: "data", to: "model" },
      { from: "xi", to: "model" },
      { from: "odds", to: "log", label: "archived", dashed: true },
      { from: "model", to: "log", label: "forecasts" },
      { from: "db", to: "api" },
      { from: "api", to: "site" },
      { from: "log", to: "site" },
    ],
  },
  watertracker: {
    title: "Runs on the Mac; AI parsing is an optional cloud call",
    height: 350,
    nodes: [
      { id: "agent", x: 10, y: 10, w: 220, label: "Reminder loop", sub: "macOS LaunchAgent", tone: "navy" },
      { id: "send", x: 290, y: 10, w: 220, label: "AppleScript → Messages", sub: "sends the nudge", tone: "soft" },
      { id: "phone", x: 290, y: 110, w: 220, label: "Your phone", sub: "iMessage self-chat", tone: "gold" },
      { id: "chatdb", x: 10, y: 110, w: 220, label: "chat.db (SQLite)", sub: "read with Full Disk Access", tone: "soft" },
      { id: "parse", x: 10, y: 210, w: 220, label: "Reply parser", sub: "Claude API · pattern fallback", tone: "navy" },
      { id: "json", x: 290, y: 210, w: 220, label: "JSON log on disk", sub: "no account, no server", tone: "soft" },
      { id: "cli", x: 150, y: 295, w: 220, label: "CLI: status · week · log", sub: "37 ms (was 317 ms)", tone: "gold" },
    ],
    edges: [
      { from: "agent", to: "send" },
      { from: "send", to: "phone" },
      { from: "phone", to: "chatdb", label: "reply" },
      { from: "chatdb", to: "parse" },
      { from: "parse", to: "json" },
      { from: "json", to: "cli" },
    ],
  },
  "cvc-spectrum-analysis": {
    title: "From plate-reader spectra to a transition point",
    height: 340,
    nodes: [
      { id: "csv", x: 10, y: 10, w: 240, label: "Plate-reader CSV", sub: "absorbance spectra", tone: "soft" },
      { id: "map", x: 270, y: 10, w: 240, label: "YAML plate map", sub: "which wells form which group", tone: "soft" },
      { id: "ratio", x: 100, y: 105, w: 320, label: "Ratio at a fixed wavelength pair", sub: "pair auto-picked from the data", tone: "navy" },
      { id: "groups", x: 100, y: 190, w: 320, label: "Group typing", sub: "series · replicate · baseline", tone: "navy" },
      { id: "r2", x: 10, y: 280, w: 240, label: "R² breakpoint", sub: "reported with a confidence level", tone: "gold" },
      { id: "ml", x: 270, y: 280, w: 240, label: "Logistic regression", sub: "experiment · 80% of 20 wells (LOOCV)", tone: "soft" },
    ],
    edges: [
      { from: "csv", to: "ratio" },
      { from: "map", to: "ratio" },
      { from: "ratio", to: "groups" },
      { from: "groups", to: "r2" },
      { from: "groups", to: "ml", dashed: true },
    ],
  },
  "abhis-clubhouse": {
    title: "How a click becomes a camera move",
    height: 300,
    nodes: [
      { id: "click", x: 10, y: 10, w: 230, label: "Click an object", sub: "or a team-sheet link", tone: "soft" },
      { id: "route", x: 280, y: 10, w: 230, label: "Next.js route", sub: "/about, /projects/…", tone: "navy" },
      { id: "camera", x: 10, y: 115, w: 230, label: "Camera rig", sub: "eases to the station", tone: "navy" },
      { id: "card", x: 280, y: 115, w: 230, label: "Focus card", sub: "slides in beside it", tone: "navy" },
      { id: "scene", x: 10, y: 220, w: 230, label: "React Three Fiber room", sub: "Blender models · baked light", tone: "gold" },
      { id: "pages", x: 280, y: 220, w: 230, label: "Static export", sub: "GitHub Pages · lint + smoke test", tone: "soft" },
    ],
    edges: [
      { from: "click", to: "route" },
      { from: "route", to: "camera" },
      { from: "route", to: "card" },
      { from: "camera", to: "scene" },
      { from: "route", to: "pages", dashed: true },
    ],
  },
};

const fills = {
  navy: { bg: "#132257", fg: "#f5f7fb", sub: "rgba(245,247,251,0.72)" },
  gold: { bg: "#f6efdf", fg: "#132257", sub: "rgba(19,34,87,0.7)", stroke: "#c9a55a" },
  soft: { bg: "#ffffff", fg: "#132257", sub: "rgba(19,34,87,0.72)", stroke: "rgba(19,34,87,0.18)" },
};

/** Where the line from a box's centre toward (tx, ty) leaves the box. */
function edgePoint(n: Node, tx: number, ty: number) {
  const cx = n.x + n.w / 2;
  const cy = n.y + H / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  const sx = dx === 0 ? Infinity : n.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : H / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [cx + dx * s, cy + dy * s];
}

/**
 * An arrow's label: above a sideways arrow, beside an upright one. A slanted
 * arrow gets it beside its middle, on the open side, clear of the line
 * (centred above it, the line ran through the word: TaBet's "forecasts").
 */
function EdgeLabel({ x1, y1, x2, y2, text }: { x1: number; y1: number; x2: number; y2: number; text: string }) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const slanted = Math.min(Math.abs(dx), Math.abs(dy)) > 0.35 * Math.max(Math.abs(dx), Math.abs(dy));
  const sideways = Math.abs(dx) > Math.abs(dy);
  // a slanted line leaves the corner above it free on one side: up-right of
  // a line running down to the right, up-left of one running down to the left
  const pos: { x: number; y: number; anchor: "start" | "middle" | "end" } = slanted
    ? { x: mx + (dx * dy > 0 ? 8 : -8), y: my - 2, anchor: dx * dy > 0 ? "start" : "end" }
    : sideways
      ? { x: mx, y: my - 5, anchor: "middle" }
      : { x: mx + 6, y: my - 5, anchor: "start" };
  return (
    <text x={pos.x} y={pos.y} textAnchor={pos.anchor} fontSize={10.5} fill="#132257" fillOpacity={0.7} fontStyle="italic">
      {text}
    </text>
  );
}

export function hasDiagram(slug: string) {
  return slug in diagrams;
}

export const diagramTitle = (slug: string) => diagrams[slug]?.title ?? "Diagram";

export function ProjectDiagram({ slug, idSuffix = "" }: { slug: string; idSuffix?: string }) {
  const markerId = `arrow-${slug}${idSuffix}`;
  const d = diagrams[slug];
  if (!d) return null;
  const byId = Object.fromEntries(d.nodes.map((n) => [n.id, n]));
  return (
    <figure className="overflow-hidden rounded-2xl border border-navy/10 bg-[#f8f9fc] p-3">
      <svg viewBox={`0 0 520 ${d.height}`} className="h-auto w-full" role="img" aria-label={d.title}>
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="#132257" />
          </marker>
        </defs>
        {d.edges.map((e) => {
          const a = byId[e.from];
          const b = byId[e.to];
          const [x1, y1] = edgePoint(a, b.x + b.w / 2, b.y + H / 2);
          const [x2, y2] = edgePoint(b, a.x + a.w / 2, a.y + H / 2);
          return (
            <g key={`${e.from}-${e.to}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#132257"
                strokeOpacity={0.55}
                strokeWidth={1.6}
                strokeDasharray={e.dashed ? "5 4" : undefined}
                markerEnd={`url(#${markerId})`}
              />
              {e.label && <EdgeLabel x1={x1} y1={y1} x2={x2} y2={y2} text={e.label} />}
            </g>
          );
        })}
        {d.nodes.map((n) => {
          const f = fills[n.tone ?? "soft"];
          return (
            <g key={n.id}>
              <rect
                x={n.x}
                y={n.y}
                width={n.w}
                height={H}
                rx={10}
                fill={f.bg}
                stroke={"stroke" in f ? f.stroke : "none"}
                strokeWidth={1.2}
              />
              <text x={n.x + n.w / 2} y={n.y + (n.sub ? 21 : 30)} textAnchor="middle" fontSize={13} fontWeight={700} fill={f.fg}>
                {n.label}
              </text>
              {n.sub && (
                <text x={n.x + n.w / 2} y={n.y + 38} textAnchor="middle" fontSize={10.5} fill={f.sub}>
                  {n.sub}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 px-1 text-xs text-navy/75">{d.title}</figcaption>
    </figure>
  );
}
