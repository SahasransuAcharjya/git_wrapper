import Link from "next/link";
import { GitHubSignInButton } from "@/components/GitHubSignInButton";
import { RecentWrapsGrid } from "@/components/RecentWrapsGrid";
import { UsernameSearchForm } from "@/components/UsernameSearchForm";
import { getRecentWraps } from "@/lib/recent-wraps";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const recentWraps = await getRecentWraps();

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 24px",
        backgroundImage:
          "radial-gradient(circle at 20% 20%, rgba(0, 240, 255, 0.12), transparent 45%)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "660px",
          background: "linear-gradient(160deg, #0e1420, #070a10)",
          border: "1px solid rgba(0, 240, 255, 0.35)",
          borderRadius: "20px",
          padding: "36px",
          boxShadow: "0 0 36px rgba(0, 240, 255, 0.14)",
        }}
      >
        <p
          style={{
            margin: "0 0 8px 0",
            fontSize: "0.8rem",
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "#00f0ff",
            fontWeight: 700,
          }}
        >
          GitHub Wrapped 2026
        </p>
        <h1 style={{ margin: "0 0 12px 0", fontSize: "2rem" }}>
          Neon Noir Developer Cards
        </h1>
        <p style={{ margin: "0 0 22px 0", color: "#94a3b8", lineHeight: 1.6 }}>
          Search any GitHub username to generate their 2026 Wrapped card with
          dynamic <code style={{ color: "#00f0ff" }}>1200×630</code> OpenGraph
          previews for X, LinkedIn, and WhatsApp.
        </p>

        <UsernameSearchForm />

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <GitHubSignInButton redirectTo="/" />
          <Link
            href="/octocat"
            style={{
              display: "inline-block",
              padding: "10px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(0, 240, 255, 0.35)",
              backgroundColor: "rgba(16, 23, 36, 0.9)",
              color: "#f1f5f9",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "0.9rem",
            }}
          >
            View Example (@octocat)
          </Link>
          <Link
            href="/compare"
            style={{
              display: "inline-block",
              padding: "10px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(0, 240, 255, 0.35)",
              backgroundColor: "rgba(16, 23, 36, 0.9)",
              color: "#00f0ff",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "0.9rem",
            }}
          >
            Compare Devs
          </Link>
        </div>
      </section>

      <RecentWrapsGrid wraps={recentWraps} />
    </main>
  );
}
