// Each project is a trophy in the cabinet.
export type Project = {
  slug: string;
  title: string;
  /** Shorter name for tight spots like the team sheet. */
  short?: string;
  year?: string;
  summary: string;
  tags: string[];
  links?: { label: string; href: string }[];
  /** Screenshots in /public/projects. */
  /** width and height are the file's real pixel size, so the page reserves the right space. */
  images?: { src: string; alt: string; caption: string; width: number; height: number }[];
  body: string[];
};

const GITHUB = "https://github.com/26lenkalaa";

export const projects: Project[] = [
  {
    slug: "tabet",
    title: "TaBet",
    summary:
      "A live sports forecasting site. My Premier League model, with confirmed line-ups, comes within 0.008 log loss of Pinnacle's closing odds in a backtest on 2024-26 matches.",
    tags: ["Python", "Node.js", "Express", "PostgreSQL", "GitHub Actions", "Vercel", "Claude Code"],
    links: [
      { label: "Live site", href: "https://ta-bet-ml-model-edition.vercel.app" },
      { label: "GitHub", href: `${GITHUB}/TaBet` },
    ],
    images: [
      {
        src: "/projects/tabet-matches.jpg",
        width: 942,
        height: 588,
        alt: "TaBet's match explorer showing a Brighton v Ipswich forecast next to the market and predicted line-ups",
        caption: "The match explorer: every Premier League match, the forecast next to the market, and predicted line-ups.",
      },
      {
        src: "/projects/tabet-research.jpg",
        width: 942,
        height: 588,
        alt: "Line chart of TaBet's log-loss gap to the market over the 2022-26 backtest",
        caption: "The research page: the full model's cumulative gap to the market over the whole 2022-26 backtest (lower is better). The 0.008 above is a separate figure, for 760 matches in 2024-26.",
      },
    ],
    body: [
      "TaBet forecasts football matches and publishes them live. I own the Premier League model, the shared Express API and database, and the data behind the soccer pages.",
      "The model is a Dixon-Coles setup with expected goals, trained on more than 4,000 Premier League matches since 2015 from FPL, API-Football and Supabase. Bootstrap intervals show how sure I can be that one version of the model really beats another.",
      "How good is that? Log loss scores how much probability a forecast put on what actually happened; lower is better. Pinnacle's closing odds are the sharpest public prices there are, so they are the bar to beat. In a historical backtest over 760 matches from 2024-26, the line-up model trails them by 0.008. A results-only Dixon-Coles model trails them by 0.015.",
      "The live forecasts are a separate, prospective test: a GitHub Actions job runs every 30 minutes, saves each forecast before kickoff and raises an alert when a run fails. More than 270 automated tests check the code, and the main experiments are pre-registered. I compared 15 model designs and published the ones that failed too.",
      "Three teammates built the NFL, NBA and rugby sections and the shared site design. I wrote my part with Claude Code as an AI pair programmer.",
    ],
  },
  {
    slug: "watertracker",
    title: "WaterTracker",
    summary:
      "A macOS iMessage assistant that runs locally, reminds me to drink water and logs what I text back, with optional AI parsing for messy replies.",
    tags: ["Python", "SQLite", "AppleScript", "Claude API", "Claude Code"],
    links: [{ label: "GitHub", href: `${GITHUB}/WaterTracker` }],
    images: [
      {
        src: "/projects/watertracker-imessage.jpg",
        width: 1138,
        height: 340,
        alt: "iMessage thread: a water reminder showing 0 of 128 oz and a progress bar, then a follow-up an hour later asking how much",
        caption: "A reminder in Messages, then the follow-up when no reply comes after an hour.",
      },
    ],
    body: [
      "WaterTracker reads my replies straight from the macOS Messages database with SQLite and turns free-text answers into intake logs.",
      "An optional Claude API parser handles messy replies, with a deterministic fallback for when it's off. A doctor command diagnoses missing permissions.",
      "Reminders and reply processing run on a schedule as a macOS LaunchAgent. Lazy-loading the SDK cut command latency by 88%, from 317 ms to 37 ms, and 284 unit tests plus mutation testing back it up.",
      "I directed Claude Code, which wrote most of the code. I set the requirements, made the design decisions, tested it on my own phone and reported the failures that drove most of the fixes.",
    ],
  },
  {
    slug: "cvc-spectrum-analysis",
    title: "CVC Spectrum Analysis",
    short: "CVC Spectrum",
    summary:
      "A command-line tool that finds vesicle transition points in plate-reader spectra, built from my lab research.",
    tags: ["Python", "pandas", "SciPy", "scikit-learn", "Claude Code"],
    links: [{ label: "GitHub", href: `${GITHUB}/Critical-Vesicle-Concentration-Analysis-Through-ML-Model` }],
    images: [
      {
        src: "/projects/cvc-transition.jpg",
        width: 1296,
        height: 658,
        alt: "Plot of the absorbance ratio across ten wells from lowest to highest concentration, rising steeply then levelling off, with a dashed line marking the detected transition",
        caption: "One sample: the absorbance ratio climbs, then levels off. The dashed line is the transition the tool found, with high confidence.",
      },
    ],
    body: [
      "The tool detects where vesicles transition in plate-reader spectra using an R² drop breakpoint, and reports a confidence level for each one.",
      "Plate maps are written in YAML, and every file gets its own Markdown and JSON report.",
      "I also trained a supervised scikit-learn model to compare against the breakpoint method, and kept it as an experiment. With only 20 labelled wells, I scored it with leave-one-out cross-validation: it put 80% of wells on the correct side of the transition, against 65% for always guessing the more common side. It missed the labelled transition point in both series, so I kept the simpler method. I rebuilt the tool from my original lab scripts with help from Claude Code.",
    ],
  },
  {
    slug: "abhis-clubhouse",
    title: "Abhi's Clubhouse",
    short: "This site",
    summary:
      "This website: a 3D soccer locker room you explore, modelled in Blender and built with Next.js and React Three Fiber.",
    tags: ["Blender", "Next.js", "React Three Fiber", "Three.js", "Tailwind", "GitHub Pages"],
    links: [
      { label: "GitHub", href: "https://github.com/26lenkalaa/personal-website" },
      { label: "Live site", href: "https://26lenkalaa.github.io/personal-website/" },
    ],
    // TODO(Abhinav): edit this in your own words, especially how you describe your role.
    body: [
      "The furniture and props are modelled in Blender from Python scripts (lockers, bench, trophy cabinet, the boot-room wall, the tunnel, shirts and boots) and loaded as compressed glTF. The lighting is baked in Blender's Cycles renderer into light maps, so the walls, lockers and furniture carry real bounced light and soft shadows, and the floodlit stadium at the end of the tunnel is a Cycles render too.",
      "In the browser it's React Three Fiber: photographic CC0 textures from Poly Haven, a polished floor with live reflections, the room captured once as its own environment for reflections on metal and lacquer, depth of field in close-ups and a warm film-style grade. Clicking an object moves the camera to it and opens a card.",
      "Most of the work was keeping it fast and calm: baking light instead of computing it every frame, shader compilation off the main thread so the page doesn't freeze while loading, and lighter paths for phones (no mirror, no depth of field). It's a static export on GitHub Pages, with a plain simple view, a fallback for browsers without WebGL, and reduced-motion support.",
      "I built it with Claude Code as an AI pair programmer: I set the concept and design direction, reviewed every change in the browser, and decided what shipped.",
    ],
  },
];
