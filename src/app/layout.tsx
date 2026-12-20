import type { Metadata } from "next";
import { Archivo, Graduate, Inter, Permanent_Marker } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD } from "@/components/HUD";
import { site } from "@/content/site";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// The personal touches: a marker for the team sheet and labels, in block capitals
// the way a coach writes.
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
      className={`${archivo.variable} ${inter.variable} ${marker.variable} ${varsity.variable} antialiased`}
    >
      <body className="bg-night font-sans text-lily">
        <ClubhouseCanvas />
        <HUD />
        {children}
      </body>
    </html>
  );
}
