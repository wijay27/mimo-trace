import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MiMo Trace — Onchain Transaction Explainer",
  description:
    "Paste any tx hash. MiMo + Claude explain what happened, gas burned, decoded calls, and whether it succeeded.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
