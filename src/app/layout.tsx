import type { Metadata, Viewport } from "next";
import { Literata } from "next/font/google";
import "./globals.css";
import { Analytics } from "@/components/Analytics";
import { site } from "@/content/site";
import { pageMetadata } from "@/lib/pageMetadata";

// One typeface, drawn for reading books on screens: large letters, sturdy strokes.
const literata = Literata({ variable: "--font-literata", subsets: ["latin"], weight: ["400", "600"] });

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ICON_VERSION = 6; // bump when the icon changes, so browsers fetch it again

export const metadata: Metadata = {
  // Origin only: Next adds the /personal-website base path to file URLs itself.
  metadataBase: new URL(new URL(site.url).origin),
  ...pageMetadata("/"),
  // With the base path spelled out: on GitHub Pages the site isn't at the
  // host's root, where browsers would look for /favicon.ico on their own.
  icons: {
    icon: [
      { url: `${base}/icon-32.png?v=${ICON_VERSION}`, type: "image/png", sizes: "32x32" },
      { url: `${base}/icon-48.png?v=${ICON_VERSION}`, type: "image/png", sizes: "48x48" },
    ],
    apple: { url: `${base}/apple-touch-icon.png?v=${ICON_VERSION}`, sizes: "180x180" },
  },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${literata.variable} antialiased`}>
      <body className="font-reading text-[18px] leading-[1.65] md:text-[19px]">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
