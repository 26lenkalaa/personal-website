import type { Metadata } from "next";
import { Anton, Barlow, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ClubhouseCanvas } from "@/components/clubhouse/ClubhouseCanvas";
import { HUD } from "@/components/HUD";
import { site } from "@/content/site";

const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });
const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${site.name} · The Clubhouse`, template: `%s · ${site.name}` },
  description: site.tagline,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${barlow.variable} ${jetbrains.variable} antialiased`}
    >
      <body className="bg-night font-sans text-chalk">
        <ClubhouseCanvas />
        <HUD />
        {children}
      </body>
    </html>
  );
}
