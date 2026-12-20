import type { Metadata } from "next";
import { Archivo, Graduate, Inter, Permanent_Marker } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD } from "@/components/HUD";
import { Providers } from "@/components/Providers";
import { site } from "@/content/site";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// The personal touches: a marker for the team sheet and labels, in block capitals
// the way a coach writes.
const marker = Permanent_Marker({ variable: "--nf-marker", subsets: ["latin"], weight: "400" });
// Collegiate athletic lettering, like a varsity jersey or a club badge.
const varsity = Graduate({ variable: "--nf-varsity", subsets: ["latin"], weight: "400" });

const description = `${site.name}: ${site.tagline}`;

export const metadata: Metadata = {
  // Origin only: Next adds the /personal-website base path to file URLs itself.
  metadataBase: new URL(new URL(site.url).origin),
  title: { default: `${site.brand} · ${site.name}`, template: `%s · ${site.name}` },
  description,
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.brand,
    title: `${site.name} · ${site.brand}`,
    description,
  },
  twitter: { card: "summary_large_image", title: `${site.name} · ${site.brand}`, description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${inter.variable} ${marker.variable} ${varsity.variable} antialiased`}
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
