"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  exportWrappedToMp4,
  triggerWrappedVideoDownload,
} from "@/lib/export-mp4";
import {
  playLockChime,
  TIMELINE_SFX_CUES,
  triggerSfxCue,
  unlockAudio,
} from "@/lib/synth-sfx";
import {
  loadAvatarImage,
  renderWrappedFrame,
  VIDEO_DURATION_MS,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  type WrappedStats,
} from "@/lib/wrapped-video-renderer";

interface AttitudeEditPlayerProps {
  stats: WrappedStats;
}

interface EditPhase {
  id: string;
  label: string;
  startMs: number;
  endMs: number;
}

const EDIT_PHASES: EditPhase[] = [
  { id: "intro", label: "Intro", startMs: 0, endMs: 900 },
  { id: "metrics", label: "Metrics", startMs: 900, endMs: 2700 },
  { id: "stack", label: "Stack", startMs: 2700, endMs: 4500 },
  { id: "converge", label: "Converge", startMs: 4500, endMs: 5500 },
  { id: "lockin", label: "Lock-In", startMs: 5500, endMs: VIDEO_DURATION_MS },
];

export function AttitudeEditPlayer({ stats }: AttitudeEditPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const avatarRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetMsRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const firedCuesRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef<boolean>(false);

  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawAtTimestamp = useCallback(
    (tMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderWrappedFrame(canvas, stats, tMs, {
        avatarImage: avatarRef.current,
      });
    },
    [stats]
  );

  const startPlaybackFrom = useCallback(
    (fromMs: number) => {
      stopLoop();
      const clampedStart = Math.max(0, Math.min(VIDEO_DURATION_MS, fromMs));
      offsetMsRef.current = clampedStart;
      startTimeRef.current = performance.now();
      lastUiSyncRef.current = 0;

      // Mark cues strictly prior to clampedStart as already passed so phase jumps/replays stay accurate.
      const initialFired = new Set<string>();
      for (const cue of TIMELINE_SFX_CUES) {
        if (cue.atMs < clampedStart) {
          initialFired.add(cue.id);
        }
      }
      firedCuesRef.current = initialFired;
      setCurrentTimeMs(clampedStart);

      const step = (now: number) => {
        const elapsed = Math.min(
          VIDEO_DURATION_MS,
          offsetMsRef.current + (now - startTimeRef.current)
        );
        drawAtTimestamp(elapsed);

        if (soundEnabledRef.current) {
          for (const cue of TIMELINE_SFX_CUES) {
            if (
              elapsed >= cue.atMs &&
              !firedCuesRef.current.has(cue.id) &&
              elapsed - cue.atMs < 180
            ) {
              firedCuesRef.current.add(cue.id);
              triggerSfxCue(cue.type);
            } else if (elapsed - cue.atMs >= 180) {
              firedCuesRef.current.add(cue.id);
            }
          }
        }

        if (now - lastUiSyncRef.current >= 32 || elapsed >= VIDEO_DURATION_MS) {
          lastUiSyncRef.current = now;
          setCurrentTimeMs(elapsed);
        }

        if (elapsed < VIDEO_DURATION_MS) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };

      drawAtTimestamp(clampedStart);
      if (clampedStart < VIDEO_DURATION_MS) {
        rafRef.current = requestAnimationFrame(step);
      }
    },
    [drawAtTimestamp, stopLoop]
  );

  useEffect(() => {
    let active = true;
    loadAvatarImage(stats.profile.avatarUrl).then((img) => {
      if (!active) return;
      avatarRef.current = img;
      // Redraw current frame immediately so avatar appears if already near Lock-In.
      drawAtTimestamp(offsetMsRef.current);
    });
    return () => {
      active = false;
    };
  }, [stats.profile.avatarUrl, drawAtTimestamp]);

  useEffect(() => {
    startPlaybackFrom(0);
    return () => {
      stopLoop();
    };
  }, [startPlaybackFrom, stopLoop]);

  const activePhase = useMemo(() => {
    return (
      EDIT_PHASES.find(
        (phase) =>
          currentTimeMs >= phase.startMs && currentTimeMs < phase.endMs
      ) ?? EDIT_PHASES[EDIT_PHASES.length - 1]
    );
  }, [currentTimeMs]);

  async function handleToggleSound() {
    if (soundEnabled) {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      return;
    }

    const ready = await unlockAudio();
    soundEnabledRef.current = ready;
    setSoundEnabled(ready);
    if (ready) {
      playLockChime();
    }
  }

  async function handleDownloadMp4() {
    if (isExporting) return;
    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);

    try {
      const blob = await exportWrappedToMp4(stats, (pct) => {
        setExportProgress(pct);
      });
      triggerWrappedVideoDownload(blob, stats.profile.username, stats.year);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Unable to export video in this browser."
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleDownloadPng() {
    if (isExportingPng || typeof document === "undefined") return;
    setIsExportingPng(true);
    setExportError(null);

    try {
      const avatarImage =
        avatarRef.current ?? (await loadAvatarImage(stats.profile.avatarUrl));
      const offscreen = document.createElement("canvas");
      offscreen.width = VIDEO_WIDTH;
      offscreen.height = VIDEO_HEIGHT;
      renderWrappedFrame(offscreen, stats, VIDEO_DURATION_MS, { avatarImage });

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob((blob) => resolve(blob), "image/png")
      );
      if (!pngBlob) {
        throw new Error("Unable to generate PNG card in this browser.");
      }

      const safeUser =
        stats.profile.username
          .trim()
          .replace(/^@+/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "-") || "github-user";
      const url = URL.createObjectURL(pngBlob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeUser}-wrapped-${stats.year}.png`;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Unable to export PNG card in this browser."
      );
    } finally {
      setIsExportingPng(false);
    }
  }

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
      }}
    >
      {/* Mobile-first 9:16 Neon Noir Viewport Container */}
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "9 / 16",
          maxHeight: "78vh",
          maxWidth: "min(100%, calc(78vh * 9 / 16))",
          borderRadius: "24px",
          overflow: "hidden",
          backgroundColor: "#05070a",
          border: "1px solid rgba(0, 240, 255, 0.42)",
          boxShadow:
            "0 0 38px rgba(0, 240, 255, 0.18), 0 22px 54px rgba(0, 0, 0, 0.72)",
        }}
      >
        <canvas
          ref={canvasRef}
          aria-label={`GitHub Wrapped ${stats.year} attitude edit animation for @${stats.profile.username}`}
          style={{
            width: "100%",
            height: "100%",
            display: "block",
          }}
        />

        {/* Top subtle live phase pill & Sound ON/OFF toggle */}
        <div
          style={{
            position: "absolute",
            top: "14px",
            left: "14px",
            right: "14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
            pointerEvents: "none",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                backgroundColor: "rgba(5, 7, 10, 0.72)",
                border: "1px solid rgba(0, 240, 255, 0.3)",
                color: "#00f0ff",
                fontSize: "0.7rem",
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                backdropFilter: "blur(6px)",
              }}
            >
              {activePhase.label}
            </span>
            <span
              style={{
                padding: "4px 9px",
                borderRadius: "999px",
                backgroundColor: "rgba(5, 7, 10, 0.72)",
                color: "#94a3b8",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "0.7rem",
                fontWeight: 600,
                backdropFilter: "blur(6px)",
              }}
            >
              {(currentTimeMs / 1000).toFixed(1)}s / 7.5s
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "Mute edit sound effects" : "Enable edit sound effects"}
            style={{
              pointerEvents: "auto",
              padding: "5px 11px",
              borderRadius: "999px",
              border: soundEnabled
                ? "1px solid #00f0ff"
                : "1px solid rgba(148, 163, 184, 0.35)",
              backgroundColor: soundEnabled
                ? "rgba(0, 240, 255, 0.18)"
                : "rgba(5, 7, 10, 0.78)",
              color: soundEnabled ? "#00f0ff" : "#cbd5e1",
              fontSize: "0.7rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: "pointer",
              backdropFilter: "blur(6px)",
              boxShadow: soundEnabled
                ? "0 0 12px rgba(0, 240, 255, 0.28)"
                : undefined,
            }}
          >
            {soundEnabled ? "Sound ON" : "Sound OFF"}
          </button>
        </div>

        {/* Bottom Sleek Overlay Controls */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            padding: "36px 14px 14px",
            background:
              "linear-gradient(to top, rgba(5, 7, 10, 0.96) 0%, rgba(5, 7, 10, 0.78) 62%, rgba(5, 7, 10, 0) 100%)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          {/* 5-Phase Segmented Progress Bar */}
          <div
            role="group"
            aria-label="Edit timeline phases"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              width: "100%",
            }}
          >
            {EDIT_PHASES.map((phase) => {
              const duration = phase.endMs - phase.startMs;
              const phaseProgress = Math.max(
                0,
                Math.min(1, (currentTimeMs - phase.startMs) / duration)
              );

              return (
                <button
                  key={phase.id}
                  type="button"
                  title={`${phase.label} (${(phase.startMs / 1000).toFixed(1)}s)`}
                  aria-label={`Jump to ${phase.label} phase`}
                  onClick={() => startPlaybackFrom(phase.startMs)}
                  style={{
                    flex: duration,
                    height: "6px",
                    padding: 0,
                    border: "none",
                    borderRadius: "999px",
                    backgroundColor: "rgba(148, 163, 184, 0.25)",
                    overflow: "hidden",
                    cursor: "pointer",
                    position: "relative",
                  }}
                >
                  <span
                    style={{
                      display: "block",
                      height: "100%",
                      width: `${Math.round(phaseProgress * 100)}%`,
                      backgroundColor: "#00f0ff",
                      boxShadow: "0 0 10px rgba(0, 240, 255, 0.75)",
                      borderRadius: "999px",
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Overlay Playback Controls */}
          <div
            style={{
              display: "flex",
              alignItems: "stretch",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => startPlaybackFrom(0)}
              style={{
                flex: "1 1 110px",
                padding: "10px 12px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.35)",
                backgroundColor: "rgba(12, 18, 29, 0.9)",
                color: "#f8fafc",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Replay Edit
            </button>

            <button
              type="button"
              onClick={() => startPlaybackFrom(5500)}
              style={{
                flex: "1.4 1 150px",
                padding: "10px 12px",
                borderRadius: "12px",
                border: "1px solid rgba(0, 240, 255, 0.55)",
                backgroundColor: "rgba(0, 240, 255, 0.14)",
                color: "#00f0ff",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Jump to Master Card
            </button>
          </div>
        </div>
      </div>

      {/* Primary Download Actions below 9:16 Player */}
      <div
        style={{
          width: "100%",
          maxWidth: "min(100%, max(420px, calc(78vh * 9 / 16)))",
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <button
          type="button"
          onClick={handleDownloadMp4}
          disabled={isExporting}
          style={{
            position: "relative",
            flex: "1 1 190px",
            minHeight: "46px",
            overflow: "hidden",
            padding: "12px 16px",
            borderRadius: "14px",
            border: "1px solid #00f0ff",
            backgroundColor: isExporting
              ? "rgba(8, 15, 26, 0.95)"
              : "rgba(0, 240, 255, 0.2)",
            color: "#00f0ff",
            fontWeight: 800,
            fontSize: "0.88rem",
            cursor: isExporting ? "wait" : "pointer",
            boxShadow: "0 0 22px rgba(0, 240, 255, 0.25)",
          }}
        >
          {isExporting ? (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                width: `${exportProgress}%`,
                backgroundColor: "rgba(0, 240, 255, 0.22)",
                transition: "width 120ms linear",
              }}
            />
          ) : null}
          <span style={{ position: "relative", zIndex: 1 }}>
            {isExporting
              ? `Encoding MP4... ${exportProgress}%`
              : "Download Video (MP4)"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={isExportingPng}
          style={{
            flex: "1 1 170px",
            minHeight: "46px",
            padding: "12px 16px",
            borderRadius: "14px",
            border: "1px solid rgba(0, 240, 255, 0.45)",
            backgroundColor: "rgba(12, 18, 29, 0.94)",
            color: "#f8fafc",
            fontWeight: 700,
            fontSize: "0.88rem",
            cursor: isExportingPng ? "wait" : "pointer",
            boxShadow: "0 0 16px rgba(0, 240, 255, 0.12)",
          }}
        >
          {isExportingPng ? "Exporting PNG..." : "Download Card (PNG)"}
        </button>
      </div>

      {exportError ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.84rem",
            color: "#f87171",
            textAlign: "center",
          }}
        >
          {exportError}
        </p>
      ) : null}
    </div>
  );
}
