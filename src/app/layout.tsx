import type { Metadata } from "next";
import { Archivo, Caveat, DM_Serif_Display, Graduate, Inter, Permanent_Marker } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD } from "@/components/HUD";
import { site } from "@/content/site";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// The personal touches: a serif for the logotype, handwriting for notes and
// labels, and a marker for the team sheet.
const serif = DM_Serif_Display({ variable: "--nf-serif", subsets: ["latin"], weight: "400" });
const hand = Caveat({ variable: "--nf-hand", subsets: ["latin"] });
const marker = Permanent_Marker({ variable: "--nf-marker", subsets: ["latin"], weight: "400" });
// Collegiate athletic lettering, like a varsity jersey or a club badge.
const varsity = Graduate({ variable: "--nf-varsity", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: site.brand, template: `%s · ${site.brand}` },
  description: site.tagline,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${inter.variable} ${serif.variable} ${hand.variable} ${marker.variable} ${varsity.variable} antialiased`}
    >
      <body className="bg-night font-sans text-lily">
        <ClubhouseCanvas />
        <HUD />
        {children}
      </body>
    </html>
  );
}
