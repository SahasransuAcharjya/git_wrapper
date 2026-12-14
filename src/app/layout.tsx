import type { Metadata } from "next";
import type { ReactNode } from "react";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

const rootTitle = "gh-wrapped-2026 | Neon Noir GitHub Wrapped";
const rootDescription =
  "Neon Noir GitHub Wrapped 2026 analytics cards, developer archetypes, head-to-head battles, and dynamic OpenGraph social previews.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: rootTitle,
    template: "%s | gh-wrapped-2026",
  },
  description: rootDescription,
  openGraph: {
    title: rootTitle,
    description: rootDescription,
    type: "website",
    url: "/",
    siteName: "gh-wrapped-2026",
    images: [
      {
        url: "/api/og/octocat",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "gh-wrapped-2026 Neon Noir GitHub Wrapped card preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: rootTitle,
    description: rootDescription,
    images: ["/api/og/octocat"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          backgroundColor: "#05070a",
          color: "#f1f5f9",
          fontFamily:
            'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {children}
      </body>
    </html>
  );
}
