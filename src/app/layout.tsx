import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Cormorant_Garamond } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD, HUDDock } from "@/components/HUD";
import { Providers } from "@/components/Providers";
import { Analytics } from "@/components/Analytics";
import { Sound } from "@/components/Sound";
import { site } from "@/content/site";
import { siteDescription } from "@/lib/pageMetadata";
import { sitePaths } from "./sitePaths";

// Two typefaces throughout: Cormorant Garamond (headings and reading text) and
// Barlow Condensed (signs, labels, navigation, kit lettering). Only they are on the first screen, so
// only they are preloaded; the 3D room loads Archivo and the marker itself
// before drawing (see ClubhouseCanvas), and pages load them as they use them.
// The room's lettering by role (see TYPE in clubhouse/looks.ts): kit names and
// numbers, wall signs and the motto. Loaded by the room before it draws.
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

const description = siteDescription;
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ICON_VERSION = 5;

export const metadata: Metadata = {
  // Origin only: Next adds the /personal-website base path to file URLs itself.
  metadataBase: new URL(new URL(site.url).origin),
  title: { default: site.brand, template: `%s · ${site.brand}` },
  // Declared explicitly with the base path: on GitHub Pages the site lives in
  // /personal-website/, where browsers won't find a root /favicon.ico on their own.
  // Plain PNGs come first, sized for tab bars (32px is 16pt on Retina): Safari
  // showed its letter placeholder instead of the icon, so there's no SVG for it
  // to trip over. The ?v= suffix gives the icons fresh URLs so browsers that
  // cached "no icon" for this site fetch them again; bump it if the icon changes.
  icons: {
    icon: [
      { url: `${base}/icon-32.png?v=${ICON_VERSION}`, type: "image/png", sizes: "32x32" },
      { url: `${base}/icon-48.png?v=${ICON_VERSION}`, type: "image/png", sizes: "48x48" },
      { url: `${base}/favicon.ico?v=${ICON_VERSION}`, sizes: "32x32 48x48" },
    ],
    shortcut: `${base}/favicon.ico?v=${ICON_VERSION}`,
    apple: { url: `${base}/apple-touch-icon.png?v=${ICON_VERSION}`, sizes: "180x180" },
  },
  description,
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.brand,
    title: site.brand,
    description,
  },
  twitter: { card: "summary_large_image", title: site.brand, description },
};

// Phone browsers paint their toolbar in this colour: the HUD's navy, instead
// of a light bar over a dark site.
// cover: iOS then reports the safe-area insets the dock and corners use (home indicator, notch)
export const viewport: Viewport = { themeColor: "#0c1636", viewportFit: "cover" };

// Without JavaScript the room can't load, but every card and the post are in
// the page's HTML. Their entrance animations start them hidden (they fade in
// once the camera arrives), so without JavaScript they stayed hidden: this
// shows them as they are (marked data-enter). The cover hides the room's
// loading screen, which would otherwise wait forever.
// React also holds a large page back (its HTML past ~12.8 KB, all told) in a
// hidden <div id="S:0"> at the end, for a script to move into place: without
// JavaScript that stays hidden, so it's shown where it is (every card and
// page is a fixed overlay, so where it sits in the HTML doesn't matter). In
// Tailwind's theme layer: its base layer hides [hidden] with !important, and
// between !important rules the earlier layer wins.
const noScriptStyle =
  '[data-enter]{opacity:1!important;transform:none!important}@layer theme{div[hidden][id^="S:"]{display:block!important}}';

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${cormorant.variable} antialiased`}
    >
      <body className="bg-night font-sans text-lily">
        <noscript dangerouslySetInnerHTML={{ __html: `<style>${noScriptStyle}</style><div class="fixed inset-0 z-[1] bg-night"></div>` }} />
        <Providers>
          {/* (the paths: any other address is a not-found page, which doesn't start the room) */}
          <ClubhouseCanvas paths={sitePaths} />
          {/* the corner, then the page (a card), then the bottom bar: the order Tab takes */}
          <HUD paths={sitePaths} />
          {children}
          <HUDDock paths={sitePaths} />
          {/* last in the Tab order: an extra, after the page and its links */}
          <Sound />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
