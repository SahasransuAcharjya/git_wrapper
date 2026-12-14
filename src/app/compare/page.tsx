import type { Metadata } from "next";
import Link from "next/link";
import { CompareShareButton } from "@/components/CompareShareButton";
import { getWrappedSummary, type WrappedSummary } from "@/lib/wrapped";

export const dynamic = "force-dynamic";

type ComparePageProps = {
  searchParams: Promise<{ u1?: string; u2?: string; year?: string }>;
};

type WinnerSide = "u1" | "u2" | "tie" | null;

function cleanUsername(raw?: string): string {
  return (raw ?? "").trim().replace(/^@+/, "");
}

function resolveYear(rawYear?: string): number {
  const parsed = Number(rawYear ?? "2026");
  if (Number.isInteger(parsed) && parsed >= 2008 && parsed <= 2100) {
    return parsed;
  }
  return 2026;
}

function compareNumbers(
  left: number | null,
  right: number | null
): WinnerSide {
  if (left === null || right === null) return null;
  if (left > right) return "u1";
  if (right > left) return "u2";
  return "tie";
}

function WinnerBadge({
  side,
  target,
  label = "Winner",
}: {
  side: WinnerSide;
  target: "u1" | "u2";
  label?: string;
}) {
  if (side === "tie") {
    return (
      <span
        style={{
          padding: "3px 10px",
          borderRadius: "999px",
          border: "1px solid rgba(148, 163, 184, 0.45)",
          backgroundColor: "rgba(148, 163, 184, 0.12)",
          color: "#cbd5e1",
          fontSize: "0.7rem",
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        Tie
      </span>
    );
  }
  if (side !== target) {
    return null;
  }
  return (
    <span
      style={{
        padding: "3px 10px",
        borderRadius: "999px",
        border: "1px solid #00f0ff",
        backgroundColor: "rgba(0, 240, 255, 0.18)",
        color: "#00f0ff",
        fontSize: "0.7rem",
        fontWeight: 800,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        boxShadow: "0 0 14px rgba(0, 240, 255, 0.35)",
      }}
    >
      {label}
    </span>
  );
}

export async function generateMetadata({
  searchParams,
}: ComparePageProps): Promise<Metadata> {
  const params = await searchParams;
  const u1 = cleanUsername(params.u1);
  const u2 = cleanUsername(params.u2);
  const year = resolveYear(params.year);

  if (u1 && u2) {
    return {
      title: `@${u1} vs @${u2} — GitHub Wrapped ${year} Battle`,
      description: `Side-by-side GitHub Wrapped ${year} comparison between @${u1} and @${u2}.`,
    };
  }

  return {
    title: `Compare Developers — GitHub Wrapped ${year}`,
    description: `Compare two GitHub developers side-by-side across ${year} contributions, streaks, active repos, power weekdays, and top languages.`,
  };
}

function FighterHeader({
  summary,
  wins,
}: {
  summary: WrappedSummary;
  wins: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        padding: "18px",
        borderRadius: "16px",
        backgroundColor: "#0e1522",
        border: "1px solid rgba(0, 240, 255, 0.28)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {summary.profile.avatarUrl ? (
          <img
            src={summary.profile.avatarUrl}
            alt={summary.profile.username}
            width={56}
            height={56}
            style={{
              borderRadius: "999px",
              border: "2px solid #00f0ff",
              boxShadow: "0 0 14px rgba(0, 240, 255, 0.25)",
            }}
          />
        ) : null}
        <div style={{ minWidth: 0 }}>
          <Link
            href={`/${encodeURIComponent(summary.profile.username)}`}
            style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              color: "#f8fafc",
              textDecoration: "none",
              wordBreak: "break-word",
            }}
          >
            @{summary.profile.username}
          </Link>
          <div style={{ fontSize: "0.82rem", color: "#00f0ff", fontWeight: 600 }}>
            {summary.persona}
          </div>
        </div>
      </div>
      <div
        style={{
          fontSize: "0.78rem",
          color: "#94a3b8",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span>{summary.repos.totalStars.toLocaleString("en-US")} total stars</span>
        <strong style={{ color: "#00f0ff" }}>
          {wins} {wins === 1 ? "category win" : "category wins"}
        </strong>
      </div>
    </div>
  );
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const params = await searchParams;
  const u1 = cleanUsername(params.u1);
  const u2 = cleanUsername(params.u2);
  const year = resolveYear(params.year);

  const sharePath =
    u1 && u2
      ? `/compare?u1=${encodeURIComponent(u1)}&u2=${encodeURIComponent(u2)}${year !== 2026 ? `&year=${year}` : ""}`
      : "/compare";

  let leftSummary: WrappedSummary | null = null;
  let rightSummary: WrappedSummary | null = null;
  let fetchError: string | null = null;

  if (u1 && u2) {
    const [res1, res2] = await Promise.allSettled([
      getWrappedSummary(u1, year),
      getWrappedSummary(u2, year),
    ]);

    if (res1.status === "fulfilled" && res2.status === "fulfilled") {
      leftSummary = res1.value;
      rightSummary = res2.value;
    } else {
      const errors: string[] = [];
      if (res1.status === "rejected") {
        errors.push(
          res1.reason instanceof Error
            ? res1.reason.message
            : `Failed to load @${u1}.`
        );
      }
      if (res2.status === "rejected") {
        errors.push(
          res2.reason instanceof Error
            ? res2.reason.message
            : `Failed to load @${u2}.`
        );
      }
      fetchError = errors.join(" ");
    }
  }

  let contribWinner: WinnerSide = null;
  let streakWinner: WinnerSide = null;
  let repoWinner: WinnerSide = null;
  let weekdayWinner: WinnerSide = null;
  let langWinner: WinnerSide = null;
  let leftWins = 0;
  let rightWins = 0;

  let leftWeekdayCount = 0;
  let rightWeekdayCount = 0;

  if (leftSummary && rightSummary) {
    const leftContrib = leftSummary.contributions.available
      ? leftSummary.contributions.totalContributions
      : null;
    const rightContrib = rightSummary.contributions.available
      ? rightSummary.contributions.totalContributions
      : null;
    contribWinner = compareNumbers(leftContrib, rightContrib);

    const leftStreak = leftSummary.contributions.available
      ? leftSummary.contributions.longestStreak
      : null;
    const rightStreak = rightSummary.contributions.available
      ? rightSummary.contributions.longestStreak
      : null;
    streakWinner = compareNumbers(leftStreak, rightStreak);

    repoWinner = compareNumbers(
      leftSummary.repos.activeRepoCount,
      rightSummary.repos.activeRepoCount
    );

    const leftDay = leftSummary.contributions.mostProductiveWeekday;
    const rightDay = rightSummary.contributions.mostProductiveWeekday;
    leftWeekdayCount = leftDay
      ? (leftSummary.contributions.weekdayTotals[leftDay] ?? 0)
      : 0;
    rightWeekdayCount = rightDay
      ? (rightSummary.contributions.weekdayTotals[rightDay] ?? 0)
      : 0;
    weekdayWinner = compareNumbers(
      leftSummary.contributions.available ? leftWeekdayCount : null,
      rightSummary.contributions.available ? rightWeekdayCount : null
    );

    const leftTopLangCount = leftSummary.repos.topLanguages[0]?.count ?? 0;
    const rightTopLangCount = rightSummary.repos.topLanguages[0]?.count ?? 0;
    langWinner = compareNumbers(
      leftSummary.repos.topLanguages.length * 100 + leftTopLangCount,
      rightSummary.repos.topLanguages.length * 100 + rightTopLangCount
    );

    for (const side of [
      contribWinner,
      streakWinner,
      repoWinner,
      weekdayWinner,
      langWinner,
    ]) {
      if (side === "u1") leftWins += 1;
      if (side === "u2") rightWins += 1;
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "32px 24px",
        backgroundImage:
          "radial-gradient(circle at 15% 15%, rgba(0, 240, 255, 0.12), transparent 45%), radial-gradient(circle at 85% 85%, rgba(0, 120, 255, 0.08), transparent 45%)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "880px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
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
          <Link
            href="/"
            style={{
              color: "#00f0ff",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "0.9rem",
            }}
          >
            ← Back to Home
          </Link>
          <span
            style={{
              fontSize: "0.78rem",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#00f0ff",
              fontWeight: 700,
            }}
          >
            GitHub Wrapped {year} Battle
          </span>
        </div>

        {/* Comparison Input Form */}
        <section
          style={{
            background: "linear-gradient(160deg, #0e1420, #070a10)",
            border: "1px solid rgba(0, 240, 255, 0.35)",
            borderRadius: "20px",
            padding: "28px",
            boxShadow: "0 0 32px rgba(0, 240, 255, 0.14)",
          }}
        >
          <h1 style={{ margin: "0 0 8px 0", fontSize: "1.75rem" }}>
            Compare Two Developers
          </h1>
          <p style={{ margin: "0 0 18px 0", color: "#94a3b8", fontSize: "0.94rem" }}>
            Enter two GitHub usernames to compare their {year} Wrapped stats side-by-side.
          </p>

          <form
            action="/compare"
            method="GET"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <input
              type="text"
              name="u1"
              defaultValue={u1}
              placeholder="First username (e.g. octocat)"
              aria-label="First GitHub username"
              required
              style={{
                flex: "1 1 200px",
                minWidth: 0,
                padding: "11px 14px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.32)",
                backgroundColor: "#090d14",
                color: "#f8fafc",
                fontSize: "0.94rem",
              }}
            />
            <span
              style={{
                fontWeight: 800,
                color: "#00f0ff",
                fontSize: "0.9rem",
                padding: "0 4px",
              }}
            >
              VS
            </span>
            <input
              type="text"
              name="u2"
              defaultValue={u2}
              placeholder="Second username (e.g. torvalds)"
              aria-label="Second GitHub username"
              required
              style={{
                flex: "1 1 200px",
                minWidth: 0,
                padding: "11px 14px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.32)",
                backgroundColor: "#090d14",
                color: "#f8fafc",
                fontSize: "0.94rem",
              }}
            />
            {year !== 2026 ? (
              <input type="hidden" name="year" value={String(year)} />
            ) : null}
            <button
              type="submit"
              style={{
                padding: "11px 20px",
                borderRadius: "12px",
                border: "1px solid #00f0ff",
                backgroundColor: "rgba(0, 240, 255, 0.18)",
                color: "#00f0ff",
                fontWeight: 700,
                fontSize: "0.94rem",
                cursor: "pointer",
                boxShadow: "0 0 16px rgba(0, 240, 255, 0.16)",
              }}
            >
              Battle
            </button>
          </form>
        </section>

        {fetchError ? (
          <section
            role="alert"
            style={{
              padding: "22px 24px",
              borderRadius: "16px",
              border: "1px solid rgba(248, 113, 113, 0.45)",
              backgroundColor: "rgba(24, 12, 16, 0.9)",
              color: "#fca5a5",
            }}
          >
            {fetchError}
          </section>
        ) : null}

        {leftSummary && rightSummary ? (
          <section
            aria-label="Side-by-side Battle Card"
            style={{
              background:
                "linear-gradient(160deg, rgba(14, 20, 32, 0.96), rgba(7, 10, 16, 0.98))",
              border: "1px solid rgba(0, 240, 255, 0.38)",
              borderRadius: "20px",
              padding: "28px",
              boxShadow:
                "0 0 36px rgba(0, 240, 255, 0.16), 0 18px 48px rgba(0, 0, 0, 0.6)",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            {/* Fighter Headers */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
                alignItems: "stretch",
              }}
            >
              <FighterHeader summary={leftSummary} wins={leftWins} />
              <FighterHeader summary={rightSummary} wins={rightWins} />
            </div>

            {/* Category Comparison Rows */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {/* Total Contributions */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "14px",
                  backgroundColor: "#0c131f",
                  border: "1px solid rgba(0, 240, 255, 0.18)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    color: "#94a3b8",
                    marginBottom: "10px",
                  }}
                >
                  Total Contributions
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: contribWinner === "u1" ? "#00f0ff" : "#f1f5f9" }}>
                      {leftSummary.contributions.available
                        ? leftSummary.contributions.totalContributions.toLocaleString("en-US")
                        : "N/A"}
                    </span>
                    <WinnerBadge side={contribWinner} target="u1" />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: contribWinner === "u2" ? "#00f0ff" : "#f1f5f9" }}>
                      {rightSummary.contributions.available
                        ? rightSummary.contributions.totalContributions.toLocaleString("en-US")
                        : "N/A"}
                    </span>
                    <WinnerBadge side={contribWinner} target="u2" />
                  </div>
                </div>
              </div>

              {/* Longest Streak */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "14px",
                  backgroundColor: "#0c131f",
                  border: "1px solid rgba(0, 240, 255, 0.18)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    color: "#94a3b8",
                    marginBottom: "10px",
                  }}
                >
                  Longest Streak
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: streakWinner === "u1" ? "#00f0ff" : "#f1f5f9" }}>
                      {leftSummary.contributions.available
                        ? `${leftSummary.contributions.longestStreak} days`
                        : "N/A"}
                    </span>
                    <WinnerBadge side={streakWinner} target="u1" />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: streakWinner === "u2" ? "#00f0ff" : "#f1f5f9" }}>
                      {rightSummary.contributions.available
                        ? `${rightSummary.contributions.longestStreak} days`
                        : "N/A"}
                    </span>
                    <WinnerBadge side={streakWinner} target="u2" />
                  </div>
                </div>
              </div>

              {/* Active Repos */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "14px",
                  backgroundColor: "#0c131f",
                  border: "1px solid rgba(0, 240, 255, 0.18)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    color: "#94a3b8",
                    marginBottom: "10px",
                  }}
                >
                  Active Repos ({year})
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: repoWinner === "u1" ? "#00f0ff" : "#f1f5f9" }}>
                      {leftSummary.repos.activeRepoCount.toLocaleString("en-US")}{" "}
                      <span style={{ fontSize: "0.8rem", fontWeight: 500, color: "#94a3b8" }}>
                        / {leftSummary.repos.totalRepos}
                      </span>
                    </span>
                    <WinnerBadge side={repoWinner} target="u1" />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.35rem", fontWeight: 800, color: repoWinner === "u2" ? "#00f0ff" : "#f1f5f9" }}>
                      {rightSummary.repos.activeRepoCount.toLocaleString("en-US")}{" "}
                      <span style={{ fontSize: "0.8rem", fontWeight: 500, color: "#94a3b8" }}>
                        / {rightSummary.repos.totalRepos}
                      </span>
                    </span>
                    <WinnerBadge side={repoWinner} target="u2" />
                  </div>
                </div>
              </div>

              {/* Power Weekday */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "14px",
                  backgroundColor: "#0c131f",
                  border: "1px solid rgba(0, 240, 255, 0.18)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    color: "#94a3b8",
                    marginBottom: "10px",
                  }}
                >
                  Power Weekday
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.15rem", fontWeight: 800, color: weekdayWinner === "u1" ? "#00f0ff" : "#f1f5f9" }}>
                      {leftSummary.contributions.available
                        ? `${leftSummary.contributions.mostProductiveWeekday || "None"} (${leftWeekdayCount})`
                        : "N/A"}
                    </span>
                    <WinnerBadge side={weekdayWinner} target="u1" />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "1.15rem", fontWeight: 800, color: weekdayWinner === "u2" ? "#00f0ff" : "#f1f5f9" }}>
                      {rightSummary.contributions.available
                        ? `${rightSummary.contributions.mostProductiveWeekday || "None"} (${rightWeekdayCount})`
                        : "N/A"}
                    </span>
                    <WinnerBadge side={weekdayWinner} target="u2" />
                  </div>
                </div>
              </div>

              {/* Top Languages */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "14px",
                  backgroundColor: "#0c131f",
                  border: "1px solid rgba(0, 240, 255, 0.18)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    color: "#94a3b8",
                    marginBottom: "10px",
                  }}
                >
                  Top Languages
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                        @{leftSummary.profile.username}
                      </span>
                      <WinnerBadge side={langWinner} target="u1" label="Edge" />
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {leftSummary.repos.topLanguages.length > 0 ? (
                        leftSummary.repos.topLanguages.map((lang) => (
                          <span
                            key={lang.language}
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(16, 23, 36, 0.95)",
                              border: "1px solid rgba(0, 240, 255, 0.28)",
                              fontSize: "0.8rem",
                              fontWeight: 600,
                            }}
                          >
                            {lang.language}{" "}
                            <strong style={{ color: "#00f0ff" }}>{lang.count}</strong>
                          </span>
                        ))
                      ) : (
                        <span style={{ color: "#64748b", fontSize: "0.84rem" }}>
                          None
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                        @{rightSummary.profile.username}
                      </span>
                      <WinnerBadge side={langWinner} target="u2" label="Edge" />
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {rightSummary.repos.topLanguages.length > 0 ? (
                        rightSummary.repos.topLanguages.map((lang) => (
                          <span
                            key={lang.language}
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(16, 23, 36, 0.95)",
                              border: "1px solid rgba(0, 240, 255, 0.28)",
                              fontSize: "0.8rem",
                              fontWeight: 600,
                            }}
                          >
                            {lang.language}{" "}
                            <strong style={{ color: "#00f0ff" }}>{lang.count}</strong>
                          </span>
                        ))
                      ) : (
                        <span style={{ color: "#64748b", fontSize: "0.84rem" }}>
                          None
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <CompareShareButton path={sharePath} />
          </section>
        ) : null}
      </div>
    </main>
  );
}
