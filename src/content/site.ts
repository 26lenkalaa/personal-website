// Your details. Everything here shows up across the site, so edit freely.
export const site = {
  name: "Abhinav Lenkala",
  // What the site is called (browser tab, logotype).
  brand: "Abhi's Clubhouse",
  // Where the site lives (used for link previews).
  url: "https://26lenkalaa.github.io/personal-website/",
  firstName: "Abhinav",
  initials: "AL",
  number: 19,
  tagline:
    "I study AI & Math at Northeastern and build data tools, forecasting models and things for the web.",
  location: "Boston, MA",
  studying: "AI & Math",
  // Shown under my name in the room's corner and the simple view.
  standing: "Northeastern Honors · Class of 2030",
  club: "Tottenham Hotspur",
  emails: [
    { label: "School", address: "lenkala.a@northeastern.edu" },
    { label: "Personal", address: "abhi.lenkala@gmail.com" },
  ],
  links: [
    { label: "GitHub", href: "https://github.com/26lenkalaa" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/abhinav-lenkala" },
  ],
  // A copy of my resume without my phone number, in /public.
  resumeUrl: "/resume.pdf",
  // Square, cropped at the bottom of the tie like my GitHub photo. In /public.
  photo: { src: "/abhinav-336.webp", alt: "Abhinav Lenkala in a navy suit and tie", width: 336, height: 336 },

  bio: [
    "I'm a first-year at Northeastern studying Artificial Intelligence and Mathematics through Khoury College. I like projects where data, code and a real question meet, like whether a model can price a Premier League match as well as the bookmakers.",
    "Outside class I'm an analyst with AI at Northeastern, researching how AI spending turns into real profit, and a software engineer at TAMID, where I work on TaBet. Before college I spent three summers as a research assistant at Central Connecticut State, writing Python to analyze lab data.",
  ],

  // Drawn on the tactics board as a 4-3-3: keeper first, then
  // 4 defenders, 3 midfielders, 3 forwards.
  skills: [
    "Git",
    "SQL",
    "PostgreSQL",
    "SQLite",
    "GitHub Actions",
    "Python",
    "pandas",
    "Express",
    "React",
    "Next.js",
    "Claude API",
  ],

  experience: [
    {
      when: "Oct 2026 – now",
      role: "Software Engineer",
      org: "TAMID Group at Northeastern",
      note: "Building TaBet with three teammates: I own the soccer model and the shared API and database. In spring 2027 I'll also teach Software Engineering Foundations.",
    },
    {
      when: "Sep 2026 – now",
      role: "Analyst",
      org: "AI at Northeastern (AINU)",
      note: "Researching AI companies for a student investment team, using LLMs to pull and structure the data.",
    },
    {
      when: "Jun 2023 – Aug 2025",
      role: "Summer Research Assistant",
      org: "Central Connecticut State University",
      note: "Studied how vesicles form in Dr. Maurer's lab, wrote Python scripts to analyze absorbance data, and prototyped an automated pH probe.",
    },
  ],
  education: [
    {
      when: "Expected May 2030",
      role: "B.S. Artificial Intelligence and Mathematics",
      org: "Northeastern University, Khoury College",
      note: "GPA 4.0 · Discrete Structures, Program Design & Implementation",
    },
  ],
  certifications: ["Microsoft AI & ML Engineering Professional Certificate (Coursera, 2026)"],
};
