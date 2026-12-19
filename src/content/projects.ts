// Each project is a trophy in the cabinet. These are placeholders: replace them.
export type Project = {
  slug: string;
  title: string;
  year: string;
  summary: string;
  tags: string[];
  links?: { label: string; href: string }[];
  body: string[];
};

export const projects: Project[] = [
  {
    slug: "project-one",
    title: "Project One",
    year: "2026",
    summary: "A punchy one-liner about what this project does and why it matters.",
    tags: ["Next.js", "TypeScript", "Postgres"],
    links: [{ label: "GitHub", href: "https://github.com/26lenkalaa" }],
    body: [
      "What problem were you solving, and who was it for?",
      "How did you build it? Call out the interesting technical decisions.",
      "What happened: users, results, what you learned.",
    ],
  },
  {
    slug: "project-two",
    title: "Project Two",
    year: "2025",
    summary: "A 3D scene, a hackathon win, or a class project you're proud of.",
    tags: ["Three.js", "Blender", "GLSL"],
    body: ["Describe the project here."],
  },
  {
    slug: "project-three",
    title: "Project Three",
    year: "2025",
    summary: "Something data, ML, or systems flavored to show range.",
    tags: ["Python", "PyTorch"],
    body: ["Describe the project here."],
  },
];
