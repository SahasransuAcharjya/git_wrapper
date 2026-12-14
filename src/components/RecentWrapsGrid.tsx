import Link from "next/link";
import type { RecentWrapEntry } from "@/lib/recent-wraps";

interface RecentWrapsGridProps {
  wraps: RecentWrapEntry[];
}

export function RecentWrapsGrid({ wraps }: RecentWrapsGridProps) {
  return (
    <section
      aria-label="Recent 2026 Wrapped Cards"
      style={{
        width: "100%",
        maxWidth: "920px",
        marginTop: "28px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "0.82rem",
            textTransform: "uppercase",
            letterSpacing: "0.16em",
            color: "#94a3b8",
          }}
        >
          Recently Generated Wrapped Cards
        </h2>
        <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
          Last {wraps.length} of 8 public cards
        </span>
      </div>

      {wraps.length === 0 ? (
        <div
          style={{
            padding: "22px 24px",
            borderRadius: "16px",
            border: "1px dashed rgba(0, 240, 255, 0.25)",
            backgroundColor: "rgba(11, 16, 24, 0.72)",
            color: "#94a3b8",
            fontSize: "0.9rem",
            textAlign: "center",
          }}
        >
          No public Wrapped cards generated yet. Search a GitHub username above
          to add the first one!
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
            gap: "14px",
          }}
        >
          {wraps.map((entry) => {
            const href =
              entry.year === 2026
                ? `/${encodeURIComponent(entry.username)}`
                : `/${encodeURIComponent(entry.username)}?year=${entry.year}`;

            return (
              <Link
                key={`${entry.username}-${entry.year}`}
                href={href}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "16px",
                  borderRadius: "16px",
                  background:
                    "linear-gradient(160deg, rgba(16, 23, 36, 0.94), rgba(8, 12, 20, 0.96))",
                  border: "1px solid rgba(0, 240, 255, 0.24)",
                  textDecoration: "none",
                  color: "#f1f5f9",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    minWidth: 0,
                  }}
                >
                  {entry.avatarUrl ? (
                    <img
                      src={entry.avatarUrl}
                      alt={entry.username}
                      width={40}
                      height={40}
                      style={{
                        flexShrink: 0,
                        borderRadius: "999px",
                        border: "1.5px solid #00f0ff",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        flexShrink: 0,
                        width: "40px",
                        height: "40px",
                        borderRadius: "999px",
                        border: "1.5px solid #00f0ff",
                        backgroundColor: "#0f172a",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#00f0ff",
                        fontWeight: 700,
                      }}
                    >
                      @
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "0.96rem",
                        color: "#f8fafc",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      @{entry.username}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "#00f0ff",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {entry.archetype}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    paddingTop: "10px",
                    borderTop: "1px solid rgba(0, 240, 255, 0.12)",
                    fontSize: "0.78rem",
                  }}
                >
                  <span style={{ color: "#94a3b8" }}>
                    {entry.totalContributions !== null
                      ? `${entry.totalContributions.toLocaleString("en-US")} contribs`
                      : "Public stats"}
                  </span>
                  <span
                    style={{
                      padding: "3px 9px",
                      borderRadius: "999px",
                      backgroundColor: "rgba(0, 240, 255, 0.12)",
                      border: "1px solid rgba(0, 240, 255, 0.3)",
                      color: "#00f0ff",
                      fontWeight: 600,
                      maxWidth: "100px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {entry.topLanguage || "Polyglot"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
