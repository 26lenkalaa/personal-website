// Your details. Everything here shows up on the site, so edit freely.
// Experience, education and skills follow public/resume.pdf: change both together.
export type Entry = { role: string; org: string; when: string; note?: string };

export const site = {
  name: "Abhinav Lenkala",
  // Where the site lives (used for link previews).
  url: "https://26lenkalaa.github.io/personal-website/",
  tagline: "I study AI & Math at Northeastern and build data tools, forecasting models and things for the web.",
  email: "lenkala.a@northeastern.edu",
  links: [
    { label: "GitHub", href: "https://github.com/26lenkalaa" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/abhinav-lenkala" },
  ],
  // A copy of my resume without my phone number, in /public (see scripts/public_resume.py).
  resumeUrl: "/resume.pdf",
  photo: { src: "/abhinav-336.webp", alt: "Abhinav Lenkala in a navy suit and tie", width: 336, height: 336 },

  bio: [
    "I'm a first-year at Northeastern studying Artificial Intelligence and Mathematics through Khoury College. I like projects where data, code and a real question meet, like whether a model can price something uncertain as well as the market does.",
    "Outside class I'm a software engineer at TAMID and an analyst with AI at Northeastern, researching how AI spending turns into real profit. Before college I spent three summers as a research assistant at Central Connecticut State, automating lab analysis in Python.",
  ],

  experience: [
    {
      role: "Software Engineer, incoming SWEF instructor",
      org: "TAMID Group at Northeastern",
      when: "October 2026 to now",
      note: "I build TaBet with three teammates and own its shared backend and one of its four models. I'll also teach Git, React, Next.js, REST APIs and database design in Software Engineering Foundations.",
    },
    {
      role: "Research Assistant, Dr. Maurer's Lab",
      org: "Central Connecticut State University",
      when: "summers, 2023 to 2025",
      note: "I studied pH changes and the formation of vesicles, tiny membrane sacs used in drug delivery. I wrote Python that finds peaks in absorbance data people had been picking by hand, and designed a prototype that moves a handheld pH sensor across a plate of samples. It matched manual measurements within 5% on two test samples.",
    },
  ] satisfies Entry[] as Entry[],

  education: [
    {
      role: "B.S. in Artificial Intelligence and Mathematics",
      org: "Northeastern University, Khoury College of Computer Sciences",
      when: "expected May 2030",
      note: "GPA 4.0, John Martinson Honors Program.",
    },
  ] satisfies Entry[] as Entry[],
  coursework:
    "Program Design & Implementation 1, Advanced Programming with Data, Discrete Structures, Statistics & Software, Intro to Mathematical Reasoning, Calculus 1 and 2, AI and Society",

  skills: [
    { kind: "Languages", list: "Python, SQL (Postgres), JavaScript, TypeScript, HTML and CSS" },
    { kind: "Frameworks", list: "Express, Flask, React, Next.js, Tailwind CSS, pytest" },
    { kind: "Libraries", list: "pandas, NumPy, SciPy, scikit-learn" },
    { kind: "Tools", list: "Git, GitHub Actions, Supabase, Vercel, Claude API, OpenAI API, Claude Code" },
    { kind: "Certification", list: "Microsoft AI & ML Engineering Professional Certificate (Coursera, September 2026)" },
  ],
};
