// The projects on public/resume.pdf, in the same order: change both together.
export type Project = {
  slug: string;
  title: string;
  when: string;
  summary: string;
  tools: string;
  links: { label: string; href: string }[];
  /** The longer story, under "How it works". */
  body: string[];
  /** In /public/projects. width and height are the file's real size, so the page holds its place. */
  image?: { src: string; alt: string; caption: string; width: number; height: number };
};

const GITHUB = "https://github.com/26lenkalaa";

export const projects: Project[] = [
  {
    slug: "tabet",
    title: "TaBet",
    when: "November 2026 to now",
    summary:
      "A live sports forecasting site I build with three teammates at TAMID. Tested on 760 past games, my model's forecasts came close to matching the closing betting odds, the hardest public prices to beat.",
    tools: "Python, PostgreSQL, Express, Claude Code",
    links: [
      { label: "Live site", href: "https://ta-bet-ml-model-edition.vercel.app" },
      { label: "GitHub", href: `${GITHUB}/TaBet` },
    ],
    body: [
      "My model forecasts each game in Python from team ratings, scoring chances and starting lineups. Adding shot and lineup data cut its gap to the closing odds from 0.015 to 0.008 in log loss, which scores how much probability a forecast put on what actually happened. Lower is better.",
      "I also built a rating model that beat the standard one in two of three pre-registered tests, one of them on 44,352 games. I compared 15 model designs in walk-forward backtests and reported every result, including the ones that failed.",
      "A logger runs every 30 minutes, saves each forecast before the game starts and flags failures. More than 270 tests back it up.",
      "I built the shared backend: an Express REST API on Vercel with input validation, edge caching and a static fallback, and a Supabase Postgres database with row-level security and triggers that lock final forecasts. Tests run on every pull request.",
    ],
  },
  {
    slug: "cvc-spectrum-analysis",
    title: "Spectrum Analysis Pipeline",
    when: "August to November 2026",
    summary: "A command-line tool that finds where vesicles form in absorbance data, rebuilt from scripts in Dr. Maurer's lab, where I was a research assistant.",
    tools: "Python, SciPy, scikit-learn, Claude Code",
    links: [{ label: "GitHub", href: `${GITHUB}/Critical-Vesicle-Concentration-Analysis-Through-ML-Model` }],
    body: [
      "One calibration model kept failing. I traced it to a wrong assumption about which samples were the references.",
      "I trained a logistic regression classifier to 80% leave-one-out accuracy on 20 samples, against 65% for always guessing the majority. It still missed the labelled transition point in both series, so I kept the lab's simpler line-fit method.",
    ],
    image: {
      src: "/projects/cvc-transition.jpg",
      width: 1296,
      height: 658,
      alt: "Plot of the absorbance ratio across ten wells from lowest to highest concentration, rising steeply then levelling off, with a dashed line marking the detected transition",
      caption: "One sample: the absorbance ratio climbs, then levels off. The dashed line is the transition the tool found.",
    },
  },
  {
    slug: "watertracker",
    title: "WaterTracker",
    when: "September to October 2026",
    summary: "An iMessage assistant that reminds me to drink water and turns whatever I text back into a log.",
    tools: "Python, Claude API, Claude Code, SQLite",
    links: [{ label: "GitHub", href: `${GITHUB}/WaterTracker` }],
    body: [
      "I directed Claude Code to build it: I set the requirements, tested it on a real phone and reported the failures that drove most of the fixes. It has 284 automated tests.",
      "I chose to switch the parsing from fixed rules to a language model with structured outputs, and kept the rules as a fallback.",
    ],
    image: {
      src: "/projects/watertracker-imessage.jpg",
      width: 1138,
      height: 340,
      alt: "iMessage thread: a water reminder showing 0 of 128 oz and a progress bar, then a follow-up an hour later asking how much",
      caption: "A reminder in Messages, then the follow-up when no reply comes after an hour.",
    },
  },
];
