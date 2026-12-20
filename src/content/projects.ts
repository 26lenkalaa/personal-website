// Each project is a trophy in the cabinet.
export type Project = {
  slug: string;
  title: string;
  /** Shorter name for tight spots like the team sheet. */
  short?: string;
  /** A few words for the team sheet, under the name. */
  note: string;
  year?: string;
  summary: string;
  tags: string[];
  links?: { label: string; href: string }[];
  body: string[];
};

// TODO: point each GitHub link at the project's repo instead of the profile.
const GITHUB = "https://github.com/26lenkalaa";

export const projects: Project[] = [
  {
    slug: "tabet",
    title: "TaBet",
    note: "Premier League forecasts",
    summary:
      "A live Premier League forecasting site. My model gets within 0.008 log loss of the bookmakers' closing odds.",
    tags: ["Python", "Node.js", "Express", "PostgreSQL", "GitHub Actions", "Vercel"],
    links: [{ label: "GitHub", href: GITHUB }],
    body: [
      "TaBet forecasts football matches and publishes them live. I built the Express API and the match, research and notebook pages, and kept an eye on how fast they load.",
      "The model is a Dixon-Coles setup with expected goals, trained on more than 4,000 Premier League matches since 2015 from FPL, API-Football and Supabase. Bootstrap intervals show how uncertain each forecast is.",
      "Forecasts are logged every 30 minutes by GitHub Actions into append-only logs, with alerts when a run fails. 247 automated tests and 20 pre-registered experiments keep it honest.",
      "Teammates built the NFL and NBA sections, and we worked through pull requests and code review.",
    ],
  },
  {
    slug: "watertracker",
    title: "WaterTracker",
    note: "iMessage hydration assistant",
    summary:
      "An iMessage assistant that reminds me to drink water and logs what I text back. Runs entirely on my Mac.",
    tags: ["Python", "SQLite", "AppleScript", "Claude API"],
    links: [{ label: "GitHub", href: GITHUB }],
    body: [
      "WaterTracker reads my replies straight from the macOS Messages database with SQLite and turns free-text answers into intake logs.",
      "An optional Claude API parser handles messy replies, with a deterministic fallback for when it's off. A doctor command diagnoses missing permissions.",
      "Reminders and reply processing run on a schedule as a macOS LaunchAgent. Lazy-loading the SDK cut command latency by 88%, from 317 ms to 37 ms, and 284 unit tests plus mutation testing back it up.",
    ],
  },
  {
    slug: "cvc-spectrum-analysis",
    title: "CVC Spectrum Analysis",
    short: "CVC Spectrum",
    note: "lab spectra analysis tool",
    summary:
      "A command-line tool that finds vesicle transition points in plate-reader spectra, built from my lab research.",
    tags: ["Python", "pandas", "SciPy", "scikit-learn"],
    links: [{ label: "GitHub", href: GITHUB }],
    body: [
      "The tool detects where vesicles transition in plate-reader spectra using an R² drop breakpoint, and reports a confidence level for each one.",
      "Plate maps are written in YAML, and every file gets its own Markdown and JSON report.",
      "I also trained a supervised scikit-learn model to compare against the breakpoint method, and kept it as an experiment. GitHub Actions runs CI, and an optional Claude API review flags unusual results for a person to check.",
    ],
  },
];
