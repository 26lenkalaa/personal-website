import type { Metadata } from "next";
import { pageMetadata } from "@/lib/pageMetadata";
import { canonical } from "../sitePaths";
import Link from "next/link";
import { FocusCard } from "@/components/FocusCard";
import { projects } from "@/content/projects";

export const metadata: Metadata = { ...pageMetadata("Projects", "/projects/"), ...canonical("/projects") };

export default function Projects() {
  return (
    <FocusCard eyebrow="Projects" title="Things I've built">
      <p>Each trophy is a project. Click one to take it out of the cabinet.</p>
      <ul className="mt-4 divide-y divide-navy/10 border-y border-navy/10">
        {projects.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/projects/${p.slug}`}
              className="group flex items-baseline justify-between gap-4 py-3"
            >
              <span className="font-semibold text-navy transition group-hover:translate-x-0.5">
                {p.title}
              </span>
              {p.year && <span className="text-sm text-navy/70">{p.year}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </FocusCard>
  );
}
