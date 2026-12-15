"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

interface UserShareCompareBarProps {
  username: string;
  year: number;
  ogImageHref: string;
}

export function UserShareCompareBar({
  username,
  year,
  ogImageHref,
}: UserShareCompareBarProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"share" | "compare">("share");
  const [copied, setCopied] = useState(false);
  const [friend, setFriend] = useState("");
  const [friendError, setFriendError] = useState<string | null>(null);

  const sharePath =
    year === 2026
      ? `/${encodeURIComponent(username)}`
      : `/${encodeURIComponent(username)}?year=${year}`;

  async function handleCopy() {
    try {
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${sharePath}`
          : sharePath;
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleCompareSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = friend.trim().replace(/^@+/, "");
    if (!cleaned) {
      setFriendError("Enter a friend's GitHub username.");
      return;
    }
    setFriendError(null);
    const yearSuffix = year !== 2026 ? `&year=${year}` : "";
    router.push(
      `/compare?u1=${encodeURIComponent(username)}&u2=${encodeURIComponent(cleaned)}${yearSuffix}`
    );
  }

  return (
    <section
      aria-label="Share or compare wrapped card"
      style={{
        width: "100%",
        boxSizing: "border-box",
        background:
          "linear-gradient(160deg, rgba(14, 20, 32, 0.96), rgba(7, 10, 16, 0.98))",
        border: "1px solid rgba(0, 240, 255, 0.3)",
        borderRadius: "20px",
        padding: "18px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
      }}
    >
      {/* Quick Toggle */}
      <div
        role="tablist"
        aria-label="Action mode"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "8px",
          padding: "4px",
          borderRadius: "14px",
          backgroundColor: "#080c13",
          border: "1px solid rgba(0, 240, 255, 0.16)",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "share"}
          onClick={() => setMode("share")}
          style={{
            minHeight: "44px",
            borderRadius: "10px",
            border:
              mode === "share"
                ? "1px solid rgba(0, 240, 255, 0.45)"
                : "1px solid transparent",
            backgroundColor:
              mode === "share" ? "rgba(0, 240, 255, 0.14)" : "transparent",
            color: mode === "share" ? "#00f0ff" : "#94a3b8",
            fontWeight: 700,
            fontSize: "0.86rem",
            cursor: "pointer",
          }}
        >
          Copy Share Link
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "compare"}
          onClick={() => setMode("compare")}
          style={{
            minHeight: "44px",
            borderRadius: "10px",
            border:
              mode === "compare"
                ? "1px solid rgba(0, 240, 255, 0.45)"
                : "1px solid transparent",
            backgroundColor:
              mode === "compare" ? "rgba(0, 240, 255, 0.14)" : "transparent",
            color: mode === "compare" ? "#00f0ff" : "#94a3b8",
            fontWeight: 700,
            fontSize: "0.86rem",
            cursor: "pointer",
          }}
        >
          Compare with Friend
        </button>
      </div>

      {mode === "share" ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <div style={{ minWidth: 0, flex: "1 1 200px" }}>
            <div
              style={{
                fontSize: "0.72rem",
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                color: "#94a3b8",
                marginBottom: "2px",
              }}
            >
              Shareable Profile Card
            </div>
            <code
              style={{
                fontSize: "0.85rem",
                color: "#00f0ff",
                wordBreak: "break-all",
              }}
            >
              {sharePath}
            </code>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <button
              type="button"
              onClick={handleCopy}
              style={{
                minHeight: "44px",
                padding: "10px 16px",
                borderRadius: "12px",
                border: "1px solid #00f0ff",
                backgroundColor: copied
                  ? "rgba(0, 240, 255, 0.28)"
                  : "rgba(0, 240, 255, 0.16)",
                color: "#00f0ff",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              {copied ? "Copied!" : "Copy Link"}
            </button>
            <a
              href={ogImageHref}
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: "44px",
                padding: "0 14px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.28)",
                backgroundColor: "rgba(16, 23, 36, 0.9)",
                color: "#cbd5e1",
                textDecoration: "none",
                fontWeight: 600,
                fontSize: "0.84rem",
              }}
            >
              1200×630 Card →
            </a>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleCompareSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <input
              type="text"
              value={friend}
              onChange={(e) => setFriend(e.target.value)}
              placeholder={`Compare @${username} with friend...`}
              aria-label="Friend GitHub username"
              style={{
                flex: "1 1 200px",
                minWidth: 0,
                minHeight: "44px",
                boxSizing: "border-box",
                padding: "10px 14px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.32)",
                backgroundColor: "#090d14",
                color: "#f8fafc",
                fontSize: "0.9rem",
              }}
            />
            <button
              type="submit"
              style={{
                minHeight: "44px",
                padding: "10px 18px",
                borderRadius: "12px",
                border: "1px solid #00f0ff",
                backgroundColor: "rgba(0, 240, 255, 0.18)",
                color: "#00f0ff",
                fontWeight: 700,
                fontSize: "0.86rem",
                cursor: "pointer",
              }}
            >
              Battle Friend
            </button>
          </div>
          {friendError ? (
            <p
              role="alert"
              style={{ margin: 0, fontSize: "0.82rem", color: "#f87171" }}
            >
              {friendError}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
