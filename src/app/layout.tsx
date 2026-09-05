import type { Metadata } from "next";
import { Instrument_Serif, Outfit } from "next/font/google";
import { SmoothScroll } from "@/components/smooth-scroll";
import { ScrollProgress } from "@/components/ui/scroll-fx";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["italic", "normal"],
  variable: "--font-instrument",
});

export const metadata: Metadata = {
  title: "BuyBound | Razorpay AI Buildathon Track 01",
  description:
    "BuyBound — simulate AI buyers, diagnose lost opportunities, optimize within policy, and settle via Razorpay.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${instrument.variable} font-sans antialiased`}
        suppressHydrationWarning
      >
        <SmoothScroll>
          <ScrollProgress />
          {children}
        </SmoothScroll>
      </body>
    </html>
  );
}
