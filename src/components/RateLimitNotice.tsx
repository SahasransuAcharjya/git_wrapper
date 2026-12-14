"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface RateLimitNoticeProps {
  resetAtMs: number;
  message: string;
}

function formatRemaining(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RateLimitNotice({ resetAtMs, message }: RateLimitNoticeProps) {
  const router = useRouter();
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.ceil((resetAtMs - Date.now()) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      setRemainingSeconds(
        Math.max(0, Math.ceil((resetAtMs - Date.now()) / 1000))
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resetAtMs]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        padding: "16px 18px",
        borderRadius: "14px",
        backgroundColor: "#0e1624",
        border: "1px solid rgba(0, 240, 255, 0.32)",
        marginBottom: "18px",
      }}
    >
      <div
        style={{
          fontSize: "0.78rem",
          textTransform: "uppercase",
          letterSpacing: "0.14em",
          color: "#00f0ff",
          fontWeight: 700,
        }}
      >
        Rate Limit Cooldown
      </div>
      <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.92rem" }}>
        {message} Sign in with GitHub below to use your own token quota, or
        wait for the public window to reset.
      </p>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div
          style={{
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: "1.45rem",
            fontWeight: 800,
            color: "#00f0ff",
          }}
        >
          {remainingSeconds > 0
            ? `Resets in ${formatRemaining(remainingSeconds)}`
            : "Window reset — ready to retry"}
        </div>
        <button
          type="button"
          onClick={() => router.refresh()}
          style={{
            padding: "8px 16px",
            borderRadius: "999px",
            border: "1px solid #00f0ff",
            backgroundColor: "rgba(0, 240, 255, 0.16)",
            color: "#00f0ff",
            fontWeight: 700,
            fontSize: "0.84rem",
            cursor: "pointer",
          }}
        >
          Retry Now
        </button>
      </div>
    </div>
  );
}
