import type { Metadata } from "next";
import { Barlow_Condensed, Cormorant_Garamond, Permanent_Marker } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD } from "@/components/HUD";
import { Providers } from "@/components/Providers";
import { site } from "@/content/site";
import { siteDescription } from "@/lib/pageMetadata";

// Two typefaces throughout: Cormorant Garamond (headings and reading text) and
// Barlow Condensed (signs, labels, navigation, kit lettering). Only they are on the first screen, so
// only they are preloaded; the 3D room loads Archivo and the marker itself
// before drawing (see ClubhouseCanvas), and pages load them as they use them.
// The room's lettering by role (see TYPE in clubhouse/looks.ts): kit names and
// numbers, wall signs and the motto. Loaded by the room before it draws.
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
// The personal touches: a marker for the team sheet and labels, in block capitals
// the way a coach writes.
const marker = Permanent_Marker({ variable: "--nf-marker", subsets: ["latin"], weight: "400", preload: false });

const description = siteDescription;
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ICON_VERSION = 3;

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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${cormorant.variable} ${marker.variable} antialiased`}
    >
      <body className="bg-night font-sans text-lily">
        <Providers>
          <ClubhouseCanvas />
          <HUD />
          {children}
        </Providers>
      </body>
    </html>
  );
}
