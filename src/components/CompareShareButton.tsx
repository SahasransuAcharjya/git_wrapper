"use client";

import { useState } from "react";

interface CompareShareButtonProps {
  path: string;
}

export function CompareShareButton({ path }: CompareShareButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      const shareUrl =
        typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        padding: "14px 18px",
        borderRadius: "14px",
        backgroundColor: "#0c121d",
        border: "1px solid rgba(0, 240, 255, 0.25)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "2px",
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: "0.72rem",
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "#94a3b8",
          }}
        >
          Shareable Compare Link
        </span>
        <code
          style={{
            fontSize: "0.86rem",
            color: "#00f0ff",
            wordBreak: "break-all",
          }}
        >
          {path}
        </code>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        style={{
          padding: "9px 16px",
          borderRadius: "999px",
          border: "1px solid #00f0ff",
          backgroundColor: copied
            ? "rgba(0, 240, 255, 0.28)"
            : "rgba(0, 240, 255, 0.14)",
          color: "#00f0ff",
          fontWeight: 700,
          fontSize: "0.84rem",
          cursor: "pointer",
          boxShadow: "0 0 14px rgba(0, 240, 255, 0.18)",
        }}
      >
        {copied ? "Copied Link!" : "Copy Compare Link"}
      </button>
    </div>
  );
}
