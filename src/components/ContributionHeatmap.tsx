import type { ContributionCalendarWeek } from "@/lib/wrapped";

interface ContributionHeatmapProps {
  weeks: ContributionCalendarWeek[];
  year: number;
  available: boolean;
  totalContributions: number;
  longestStreak: number;
  bestDay: { date: string; count: number } | null;
}

function getCellColor(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) {
    return "#0f1726";
  }
  const ratio = count / maxCount;
  if (ratio <= 0.25) return "rgba(0, 240, 255, 0.26)";
  if (ratio <= 0.5) return "rgba(0, 240, 255, 0.48)";
  if (ratio <= 0.75) return "rgba(0, 240, 255, 0.75)";
  return "#00f0ff";
}

export function ContributionHeatmap({
  weeks,
  year,
  available,
  totalContributions,
  longestStreak,
  bestDay,
}: ContributionHeatmapProps) {
  const maxCount = weeks.reduce((max, week) => {
    const weekMax = week.contributionDays.reduce(
      (innerMax, day) => Math.max(innerMax, day.contributionCount),
      0
    );
    return Math.max(max, weekMax);
  }, 0);

  return (
    <section
      aria-label={`${year} Contribution Heatmap`}
      style={{
        width: "100%",
        boxSizing: "border-box",
        background:
          "linear-gradient(160deg, rgba(14, 20, 32, 0.96), rgba(7, 10, 16, 0.98))",
        border: "1px solid rgba(0, 240, 255, 0.3)",
        borderRadius: "20px",
        padding: "20px",
        boxShadow: "0 0 28px rgba(0, 240, 255, 0.1)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "14px",
        }}
      >
        <div>
          <p
            style={{
              margin: "0 0 2px 0",
              fontSize: "0.72rem",
              fontWeight: 700,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "#00f0ff",
            }}
          >
            {year} Activity Grid
          </p>
          <h2 style={{ margin: 0, fontSize: "1.1rem", color: "#f8fafc" }}>
            Full-Year Contribution Heatmap
          </h2>
        </div>

        {available ? (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              fontSize: "0.8rem",
              color: "#94a3b8",
            }}
          >
            <span>
              <strong style={{ color: "#00f0ff" }}>
                {totalContributions.toLocaleString("en-US")}
              </strong>{" "}
              total
            </span>
            <span>
              <strong style={{ color: "#00f0ff" }}>{longestStreak}d</strong>{" "}
              streak
            </span>
            {bestDay ? (
              <span>
                Peak:{" "}
                <strong style={{ color: "#f8fafc" }}>
                  {bestDay.count} ({bestDay.date})
                </strong>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {!available || weeks.length === 0 ? (
        <div
          style={{
            padding: "20px",
            borderRadius: "14px",
            border: "1px dashed rgba(0, 240, 255, 0.25)",
            backgroundColor: "rgba(9, 13, 20, 0.75)",
            color: "#94a3b8",
            fontSize: "0.88rem",
            textAlign: "center",
          }}
        >
          Sign in with GitHub or configure <code style={{ color: "#00f0ff" }}>GITHUB_TOKEN</code> to
          unlock the full-year {year} contribution heatmap.
        </div>
      ) : (
        <>
          <div
            style={{
              width: "100%",
              overflowX: "auto",
              paddingBottom: "6px",
              WebkitOverflowScrolling: "touch",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "flex-start",
                gap: "8px",
                minWidth: "max-content",
              }}
            >
              {/* Weekday labels */}
              <div
                aria-hidden="true"
                style={{
                  display: "grid",
                  gridTemplateRows: "repeat(7, 11px)",
                  gap: "3px",
                  fontSize: "0.65rem",
                  color: "#64748b",
                  paddingRight: "4px",
                  lineHeight: "11px",
                }}
              >
                <span />
                <span>Mon</span>
                <span />
                <span>Wed</span>
                <span />
                <span>Fri</span>
                <span />
              </div>

              {/* 52/53 week columns */}
              <div
                style={{
                  display: "flex",
                  gap: "3px",
                }}
              >
                {weeks.map((week, wIdx) => (
                  <div
                    key={wIdx}
                    style={{
                      display: "grid",
                      gridTemplateRows: "repeat(7, 11px)",
                      gap: "3px",
                    }}
                  >
                    {week.contributionDays.map((day, dIdx) => {
                      const bg = getCellColor(day.contributionCount, maxCount);
                      const isPeak =
                        day.contributionCount > 0 &&
                        day.contributionCount === maxCount;
                      return (
                        <div
                          key={day.date || `${wIdx}-${dIdx}`}
                          title={`${day.date}: ${day.contributionCount} contributions`}
                          style={{
                            width: "11px",
                            height: "11px",
                            borderRadius: "2.5px",
                            backgroundColor: bg,
                            border:
                              day.contributionCount > 0
                                ? "1px solid rgba(0, 240, 255, 0.18)"
                                : "1px solid rgba(148, 163, 184, 0.08)",
                            boxShadow: isPeak
                              ? "0 0 8px rgba(0, 240, 255, 0.85)"
                              : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "6px",
              marginTop: "8px",
              fontSize: "0.7rem",
              color: "#64748b",
            }}
          >
            <span>Less</span>
            {[0, 0.25, 0.5, 0.75, 1].map((step) => (
              <span
                key={step}
                style={{
                  display: "inline-block",
                  width: "10px",
                  height: "10px",
                  borderRadius: "2px",
                  backgroundColor: getCellColor(step * 100, 100),
                  border: "1px solid rgba(0, 240, 255, 0.16)",
                }}
              />
            ))}
            <span>More</span>
          </div>
        </>
      )}
    </section>
  );
}
