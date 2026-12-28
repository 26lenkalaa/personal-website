import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[1120px] px-6 pt-24 md:px-10">
      <h1 className="text-[2em] font-semibold leading-tight">This page isn&rsquo;t here</h1>
      <p className="mt-4 max-w-[620px]">
        The link may be old or mistyped. Everything on the site is on{" "}
        <Link href="/" className="link">
          the home page
        </Link>
        .
      </p>
    </main>
  );
}
