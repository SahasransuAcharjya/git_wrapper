"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

interface UsernameSearchFormProps {
  placeholder?: string;
  buttonLabel?: string;
}

export function UsernameSearchForm({
  placeholder = "Enter GitHub username (e.g. octocat)",
  buttonLabel = "Generate Wrapped",
}: UsernameSearchFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = username.trim().replace(/^@+/, "");
    if (!cleaned) {
      setError("Enter a GitHub username.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const encoded = encodeURIComponent(cleaned);
      const response = await fetch(`/api/wrapped/${encoded}?year=2026`);
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error || `Could not load stats for @${cleaned}.`);
        setLoading(false);
        return;
      }

      router.push(`/${encoded}`);
      router.refresh();
    } catch {
      setError("Network error while fetching GitHub Wrapped.");
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        marginBottom: "20px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={placeholder}
          aria-label="GitHub username"
          disabled={loading}
          style={{
            flex: "1 1 240px",
            minWidth: 0,
            padding: "12px 16px",
            borderRadius: "12px",
            border: "1px solid rgba(0, 240, 255, 0.32)",
            backgroundColor: "#090d14",
            color: "#f8fafc",
            fontSize: "0.95rem",
            outline: "none",
          }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "12px 20px",
            borderRadius: "12px",
            border: "1px solid #00f0ff",
            backgroundColor: loading
              ? "rgba(0, 240, 255, 0.08)"
              : "rgba(0, 240, 255, 0.18)",
            color: "#00f0ff",
            fontWeight: 700,
            fontSize: "0.94rem",
            cursor: loading ? "wait" : "pointer",
            boxShadow: "0 0 18px rgba(0, 240, 255, 0.16)",
          }}
        >
          {loading ? "Generating..." : buttonLabel}
        </button>
      </div>
      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.86rem",
            color: "#f87171",
          }}
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
