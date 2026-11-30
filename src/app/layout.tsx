import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"] });
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Floorpulse — voice-first operations coordination",
  description:
    "Turn dictated shop-floor updates into structured incidents with impact analysis and human-approved actions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.className} ${geistMono.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
