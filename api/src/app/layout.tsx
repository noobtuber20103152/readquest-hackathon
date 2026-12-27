import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const display = localFont({ src: [{ path: "./fonts/baloo-700.woff2", weight: "700" }, { path: "./fonts/baloo-800.woff2", weight: "800" }], variable: "--display" });
const body = localFont({ src: [{ path: "./fonts/hind-400.woff2", weight: "400" }, { path: "./fonts/hind-600.woff2", weight: "600" }], variable: "--body" });

const title = "ReadQuest: play the books you read";
const description = "Add your own book and ReadQuest turns every chapter into eleven games. Read, listen and play in 11 languages.";
export const metadata: Metadata = {
  title, description,
  openGraph: { title, description, type: "website", siteName: "ReadQuest" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#EDF5F8" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
