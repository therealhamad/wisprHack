import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Floorpulse — voice-first operations coordination",
  description:
    "Turn dictated shop-floor updates into structured incidents with impact analysis and human-approved actions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${geist.className} min-h-screen`}>{children}</body>
    </html>
  );
}
