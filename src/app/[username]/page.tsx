import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { GitHubSignInButton } from "@/components/GitHubSignInButton";
import { RateLimitNotice } from "@/components/RateLimitNotice";
import {
  GitHubFetchError,
  getWrappedSummary,
  type WrappedSummary,
} from "@/lib/wrapped";

type PageProps = {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ year?: string }>;
};

function resolveYear(rawYear?: string): number {
  const parsed = Number(rawYear ?? "2026");
  if (Number.isInteger(parsed) && parsed >= 2008 && parsed <= 2100) {
    return parsed;
  }
  return 2026;
}

async function fetchWrappedWithSessionToken(
  username: string,
  year: number,
  accessToken: string
): Promise<WrappedSummary> {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") || reqHeaders.get("host");
  const proto = reqHeaders.get("x-forwarded-proto") || "http";

  if (host) {
    const encodedUser = encodeURIComponent(username);
    const apiUrl = `${proto}://${host}/api/wrapped/${encodedUser}?year=${year}`;
    try {
      const response = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });
      if (response.ok) {
        return (await response.json()) as WrappedSummary;
      }
      const errBody = (await response.json().catch(() => ({}))) as {
        error?: string;
        rateLimitResetAt?: number | null;
      };
      if (response.status >= 400 && response.status < 500) {
        throw new GitHubFetchError(
          errBody.error || `GitHub API error (${response.status})`,
          response.status,
          errBody.rateLimitResetAt ?? null
        );
      }
    } catch (err) {
      if (err instanceof GitHubFetchError) {
        throw err;
      }
      // Fall back to direct internal helper if loopback fetch is unavailable.
    }
  }

  return getWrappedSummary(username, year, { accessToken });
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const { username } = await params;
  const resolvedSearch = await searchParams;
  const year = resolveYear(resolvedSearch.year);
  const encodedUser = encodeURIComponent(username);
  const ogImageUrl =
    year === 2026
      ? `/api/og/${encodedUser}`
      : `/api/og/${encodedUser}?year=${year}`;
  const pagePath =
    year === 2026 ? `/${encodedUser}` : `/${encodedUser}?year=${year}`;

  let title = `@${username} — GitHub Wrapped ${year}`;
  let description = `Explore @${username}'s ${year} GitHub Wrapped stats, streak, and developer archetype.`;

  try {
    const summary = await getWrappedSummary(username, year);
    const langs = summary.repos.topLanguages
      .slice(0, 3)
      .map((l) => l.language)
      .join(", ");
    const contribSummary = summary.contributions.available
      ? `${summary.contributions.totalContributions.toLocaleString("en-US")} contributions • ${summary.contributions.longestStreak}-day streak`
      : `${summary.repos.activeRepoCount} active repos • ${summary.repos.totalStars.toLocaleString("en-US")} stars`;
    title = `@${summary.profile.username} — GitHub Wrapped ${year}`;
    description = `${summary.persona} • ${contribSummary}${langs ? ` • Top: ${langs}` : ""}`;
  } catch {
    // Keep fallback metadata so social crawlers still resolve the OG image URL.
  }

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: pagePath,
      siteName: "gh-wrapped-2026",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${title} Neon Noir preview card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function UserWrappedPage({
  params,
  searchParams,
}: PageProps) {
  const { username } = await params;
  const resolvedSearch = await searchParams;
  const year = resolveYear(resolvedSearch.year);

  const session = await auth();
  const isOwnProfile = Boolean(
    session?.accessToken &&
      session?.username &&
      session.username.toLowerCase() === username.toLowerCase()
  );

  let summary: WrappedSummary;
  try {
    summary =
      isOwnProfile && session?.accessToken
        ? await fetchWrappedWithSessionToken(
            username,
            year,
            session.accessToken
          )
        : await getWrappedSummary(username, year);
  } catch (err) {
    if (err instanceof GitHubFetchError && err.statusCode === 404) {
      notFound();
    }
    const message =
      err instanceof Error
        ? err.message
        : "Unable to load GitHub Wrapped stats right now.";
    const isRateLimit =
      err instanceof GitHubFetchError &&
      (err.statusCode === 403 ||
        err.statusCode === 429 ||
        err.rateLimitResetAt !== null);
    const resetAtMs =
      err instanceof GitHubFetchError && err.rateLimitResetAt
        ? err.rateLimitResetAt
        : Date.now() + 60_000;

    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "560px",
            width: "100%",
            padding: "28px",
            borderRadius: "18px",
            border: "1px solid rgba(0, 240, 255, 0.35)",
            backgroundColor: "#0b1018",
            boxShadow: "0 0 28px rgba(0, 240, 255, 0.12)",
          }}
        >
          <h1 style={{ margin: "0 0 12px 0", color: "#00f0ff" }}>
            GitHub Wrapped {year}
          </h1>
          {isRateLimit ? (
            <RateLimitNotice resetAtMs={resetAtMs} message={message} />
          ) : (
            <p style={{ margin: "0 0 18px 0", color: "#cbd5e1" }}>{message}</p>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
            <GitHubSignInButton
              currentUsername={username}
              redirectTo={`/${encodeURIComponent(username)}`}
            />
            <Link href="/" style={{ color: "#00f0ff" }}>
              Back to home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { profile, repos, contributions, persona, includesPrivateStats } =
    summary;
  const ogPreviewHref =
    year === 2026
      ? `/api/og/${encodeURIComponent(profile.username)}`
      : `/api/og/${encodeURIComponent(profile.username)}?year=${year}`;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(0, 240, 255, 0.12), transparent 42%), radial-gradient(circle at 82% 85%, rgba(0, 140, 255, 0.08), transparent 45%)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "680px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <GitHubSignInButton
            currentUsername={profile.username}
            redirectTo={`/${encodeURIComponent(profile.username)}`}
          />
          {includesPrivateStats ? (
            <span
              style={{
                padding: "5px 12px",
                borderRadius: "999px",
                border: "1px solid rgba(0, 240, 255, 0.45)",
                backgroundColor: "rgba(0, 240, 255, 0.12)",
                color: "#00f0ff",
                fontSize: "0.78rem",
                fontWeight: 700,
              }}
            >
              Private Contributions Included
            </span>
          ) : null}
        </div>

        <article
          style={{
            width: "100%",
            background:
              "linear-gradient(160deg, rgba(14, 20, 32, 0.96), rgba(7, 10, 16, 0.98))",
            border: "1px solid rgba(0, 240, 255, 0.35)",
            borderRadius: "20px",
            padding: "32px",
            boxShadow:
              "0 0 32px rgba(0, 240, 255, 0.14), 0 18px 48px rgba(0, 0, 0, 0.65)",
          }}
        >
          <header
            style={{
              display: "flex",
              alignItems: "center",
              gap: "18px",
              paddingBottom: "24px",
              borderBottom: "1px solid rgba(0, 240, 255, 0.14)",
            }}
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.username}
                width={72}
                height={72}
                style={{
                  borderRadius: "999px",
                  border: "2px solid #00f0ff",
                  boxShadow: "0 0 16px rgba(0, 240, 255, 0.28)",
                }}
              />
            ) : null}
            <div>
              <p
                style={{
                  margin: "0 0 4px 0",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#00f0ff",
                }}
              >
                GitHub Wrapped {year}
              </p>
              <h1 style={{ margin: 0, fontSize: "2rem" }}>@{profile.username}</h1>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  marginTop: "10px",
                  padding: "6px 14px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(0, 240, 255, 0.16)",
                  border: "1px solid #00f0ff",
                  color: "#00f0ff",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                }}
              >
                <span>{year} Developer Archetype:</span>
                <strong>{persona}</strong>
              </div>
            </div>
          </header>

          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "14px",
              margin: "24px 0",
            }}
          >
            <div
              style={{
                backgroundColor: "#101724",
                border: "1px solid rgba(0, 240, 255, 0.18)",
                borderRadius: "14px",
                padding: "18px 20px",
              }}
            >
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "#94a3b8",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                Total Contributions
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  color: "#00f0ff",
                  marginTop: "6px",
                }}
              >
                {contributions.available
                  ? contributions.totalContributions.toLocaleString("en-US")
                  : "N/A"}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#101724",
                border: "1px solid rgba(0, 240, 255, 0.18)",
                borderRadius: "14px",
                padding: "18px 20px",
              }}
            >
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "#94a3b8",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                Longest Streak
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  color: "#00f0ff",
                  marginTop: "6px",
                }}
              >
                {contributions.available
                  ? `${contributions.longestStreak} ${contributions.longestStreak === 1 ? "day" : "days"}`
                  : "N/A"}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#101724",
                border: "1px solid rgba(0, 240, 255, 0.18)",
                borderRadius: "14px",
                padding: "18px 20px",
              }}
            >
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "#94a3b8",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                Active Repos
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  color: "#00f0ff",
                  marginTop: "6px",
                }}
              >
                {repos.activeRepoCount.toLocaleString("en-US")}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#101724",
                border: "1px solid rgba(0, 240, 255, 0.18)",
                borderRadius: "14px",
                padding: "18px 20px",
              }}
            >
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "#94a3b8",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                Peak Weekday
              </div>
              <div
                style={{
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  color: "#00f0ff",
                  marginTop: "6px",
                }}
              >
                {contributions.available
                  ? contributions.mostProductiveWeekday || "None"
                  : "N/A"}
              </div>
            </div>
          </section>

          <section style={{ marginBottom: "24px" }}>
            <h2
              style={{
                fontSize: "0.78rem",
                textTransform: "uppercase",
                letterSpacing: "0.14em",
                color: "#94a3b8",
                margin: "0 0 12px 0",
              }}
            >
              Top Languages
            </h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              {repos.topLanguages.length > 0 ? (
                repos.topLanguages.map((item) => (
                  <span
                    key={item.language}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "7px 13px",
                      borderRadius: "999px",
                      backgroundColor: "rgba(16, 23, 36, 0.95)",
                      border: "1px solid rgba(0, 240, 255, 0.26)",
                      fontSize: "0.86rem",
                      fontWeight: 600,
                    }}
                  >
                    <span>{item.language}</span>
                    <span style={{ color: "#00f0ff" }}>{item.count}</span>
                  </span>
                ))
              ) : (
                <span style={{ color: "#64748b" }}>No language data</span>
              )}
            </div>
          </section>

          <footer
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              paddingTop: "18px",
              borderTop: "1px solid rgba(0, 240, 255, 0.14)",
              fontSize: "0.9rem",
              color: "#cbd5e1",
            }}
          >
            <div>
              <strong>Top Repo:</strong>{" "}
              {repos.topRepo
                ? `${repos.topRepo.name} (${repos.topRepo.stars.toLocaleString("en-US")} ★)`
                : "None"}
            </div>
            <a
              href={ogPreviewHref}
              style={{
                color: "#00f0ff",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Open 1200×630 OG Image →
            </a>
          </footer>
        </article>
      </div>
    </main>
  );
}
