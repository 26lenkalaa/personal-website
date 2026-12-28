import type { Metadata } from "next";
import { Home } from "@/components/Home";
import { pageMetadata } from "@/lib/pageMetadata";

// The home page's old address. My resume links here, so it keeps working and
// shows the same page; search engines are pointed at the home page.
export const metadata: Metadata = pageMetadata("/");

export default function Page() {
  return <Home />;
}
