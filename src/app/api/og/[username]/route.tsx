import { ImageResponse } from "next/og";
import { GitHubFetchError, getWrappedSummary } from "@/lib/wrapped";

export const runtime = "nodejs";

const WIDTH = 1200;
const HEIGHT = 630;

function parseYear(url: string): number {
  const { searchParams } = new URL(url);
  const raw = Number(searchParams.get("year") ?? "2026");
  if (Number.isInteger(raw) && raw >= 2008 && raw <= 2100) {
    return raw;
  }
  return 2026;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const year = parseYear(request.url);

  try {
    const summary = await getWrappedSummary(username, year);
    const { profile, repos, contributions, persona } = summary;

    const totalContributions = contributions.available
      ? contributions.totalContributions.toLocaleString("en-US")
      : "N/A";
    const streakCount = contributions.longestStreak;
    const longestStreak = contributions.available
      ? `${streakCount} ${streakCount === 1 ? "day" : "days"}`
      : "N/A";
    const topThreeLanguages = repos.topLanguages.slice(0, 3);

    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            padding: "36px",
            backgroundColor: "#05070a",
            backgroundImage:
              "radial-gradient(circle at 15% 15%, rgba(0, 240, 255, 0.18), transparent 45%), radial-gradient(circle at 85% 85%, rgba(0, 120, 255, 0.14), transparent 50%)",
            color: "#f1f5f9",
            fontFamily: "sans-serif",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: "40px 44px",
              borderRadius: "28px",
              background: "linear-gradient(155deg, #0d1320 0%, #06090f 100%)",
              border: "2px solid rgba(0, 240, 255, 0.45)",
              boxShadow: "0 0 42px rgba(0, 240, 255, 0.18)",
            }}
          >
            {/* Header Row: Avatar, Username, and Developer Archetype */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "28px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "24px", flex: 1, minWidth: 0 }}>
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.username}
                    width={112}
                    height={112}
                    style={{
                      flexShrink: 0,
                      borderRadius: "999px",
                      border: "3px solid #00f0ff",
                      boxShadow: "0 0 24px rgba(0, 240, 255, 0.35)",
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      flexShrink: 0,
                      width: "112px",
                      height: "112px",
                      borderRadius: "999px",
                      border: "3px solid #00f0ff",
                      backgroundColor: "#0f172a",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "44px",
                      fontWeight: 800,
                      color: "#00f0ff",
                    }}
                  >
                    @
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      fontSize: "18px",
                      fontWeight: 700,
                      letterSpacing: "0.2em",
                      color: "#00f0ff",
                      textTransform: "uppercase",
                    }}
                  >
                    {`GITHUB WRAPPED ${year}`}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      fontSize: "48px",
                      fontWeight: 800,
                      color: "#f8fafc",
                      letterSpacing: "-0.02em",
                    }}
                  >
                    {`@${profile.username}`}
                  </div>
                  {profile.name && profile.name !== profile.username ? (
                    <div
                      style={{
                        display: "flex",
                        fontSize: "22px",
                        color: "#94a3b8",
                      }}
                    >
                      {profile.name}
                    </div>
                  ) : null}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: "6px",
                  padding: "16px 24px",
                  borderRadius: "18px",
                  backgroundColor: "rgba(0, 240, 255, 0.12)",
                  border: "1.5px solid #00f0ff",
                  boxShadow: "0 0 22px rgba(0, 240, 255, 0.2)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: "14px",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#cbd5e1",
                  }}
                >
                  {`${year} Developer Archetype`}
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#00f0ff",
                  }}
                >
                  {persona}
                </div>
              </div>
            </div>

            {/* Middle Row: Total Contributions & Longest Streak */}
            <div style={{ display: "flex", gap: "24px" }}>
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  padding: "24px 28px",
                  borderRadius: "20px",
                  backgroundColor: "#0e1624",
                  border: "1.5px solid rgba(0, 240, 255, 0.28)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#94a3b8",
                    marginBottom: "8px",
                  }}
                >
                  Total Contributions
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "52px",
                    fontWeight: 800,
                    color: "#00f0ff",
                  }}
                >
                  {totalContributions}
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  padding: "24px 28px",
                  borderRadius: "20px",
                  backgroundColor: "#0e1624",
                  border: "1.5px solid rgba(0, 240, 255, 0.28)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#94a3b8",
                    marginBottom: "8px",
                  }}
                >
                  Longest Streak
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "52px",
                    fontWeight: 800,
                    color: "#00f0ff",
                  }}
                >
                  {longestStreak}
                </div>
              </div>
            </div>

            {/* Footer Row: Top 3 Languages */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "18px",
                borderTop: "1px solid rgba(0, 240, 255, 0.18)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <div
                  style={{
                    display: "flex",
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#94a3b8",
                    marginRight: "6px",
                  }}
                >
                  Top 3 Languages
                </div>
                {topThreeLanguages.length > 0 ? (
                  topThreeLanguages.map((item) => (
                    <div
                      key={item.language}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 18px",
                        borderRadius: "999px",
                        backgroundColor: "rgba(16, 23, 36, 0.95)",
                        border: "1.5px solid rgba(0, 240, 255, 0.35)",
                        fontSize: "20px",
                        fontWeight: 700,
                        color: "#f1f5f9",
                      }}
                    >
                      <div
                        style={{
                          width: "10px",
                          height: "10px",
                          borderRadius: "999px",
                          backgroundColor: "#00f0ff",
                        }}
                      />
                      <span>{item.language}</span>
                      <span style={{ color: "#00f0ff" }}>{item.count}</span>
                    </div>
                  ))
                ) : (
                  <div
                    style={{
                      display: "flex",
                      fontSize: "20px",
                      color: "#64748b",
                    }}
                  >
                    No language data
                  </div>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  fontSize: "18px",
                  fontWeight: 700,
                  color: "#64748b",
                }}
              >
                gh-wrapped-2026
              </div>
            </div>
          </div>
        </div>
      ),
      {
        width: WIDTH,
        height: HEIGHT,
      }
    );
  } catch (err) {
    if (err instanceof GitHubFetchError) {
      return Response.json({ error: err.message }, { status: err.statusCode });
    }
    return Response.json(
      { error: "Failed to generate OpenGraph card." },
      { status: 500 }
    );
  }
}
