import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import {
  loadAvatarImage,
  renderWrappedFrame,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  type WrappedStats,
} from "@/lib/wrapped-video-renderer";

export const EXPORT_FPS = 30;
export const EXPORT_TOTAL_FRAMES = 225; // 7.5 seconds at 30fps
export const EXPORT_BITRATE = 6_000_000; // 6 Mbps
const KEYFRAME_INTERVAL = 30;

const AVC_CODEC_CANDIDATES = [
  "avc1.64002a", // High Profile Level 4.2 (1080p+ @ 30/60fps)
  "avc1.4d002a", // Main Profile Level 4.2
  "avc1.42002a", // Baseline Profile Level 4.2
  "avc1.640028", // High Profile Level 4.0
  "avc1.4d0028", // Main Profile Level 4.0
  "avc1.42001f", // Baseline Profile Level 3.1
];

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function resolveSupportedAvcConfig(): Promise<VideoEncoderConfig | null> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }

  for (const codec of AVC_CODEC_CANDIDATES) {
    const candidate: VideoEncoderConfig = {
      codec,
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      bitrate: EXPORT_BITRATE,
      framerate: EXPORT_FPS,
    };

    try {
      const support = await VideoEncoder.isConfigSupported(candidate);
      if (support.supported) {
        return support.config ?? candidate;
      }
    } catch {
      // Try next H.264 profile/level candidate.
    }
  }

  return null;
}

async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  stats: WrappedStats,
  avatarImage: CanvasImageSource | null,
  config: VideoEncoderConfig,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      frameRate: EXPORT_FPS,
    },
    fastStart: "in-memory",
  });

  let encoderFailure: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderFailure =
        err instanceof Error ? err : new Error("VideoEncoder failed.");
    },
  });

  encoder.configure(config);

  const frameDurationUs = Math.round(1_000_000 / EXPORT_FPS);

  try {
    for (let frameIndex = 0; frameIndex < EXPORT_TOTAL_FRAMES; frameIndex += 1) {
      if (encoderFailure) {
        throw encoderFailure;
      }

      while (encoder.encodeQueueSize > 8) {
        await yieldToMainThread();
        if (encoderFailure) {
          throw encoderFailure;
        }
      }

      const tMs = (frameIndex / EXPORT_FPS) * 1000;
      renderWrappedFrame(canvas, stats, tMs, { avatarImage });

      const timestampUs = Math.round((frameIndex * 1_000_000) / EXPORT_FPS);
      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(frame, {
          keyFrame: frameIndex % KEYFRAME_INTERVAL === 0,
        });
      } finally {
        frame.close();
      }

      const pct = Math.min(
        99,
        Math.round(((frameIndex + 1) / EXPORT_TOTAL_FRAMES) * 95)
      );
      onProgress(pct);

      if (frameIndex % 4 === 0) {
        await yieldToMainThread();
      }
    }

    await encoder.flush();
    if (encoderFailure) {
      throw encoderFailure;
    }

    muxer.finalize();
    onProgress(100);
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") {
      encoder.close();
    }
  }
}

function pickWebmMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

async function encodeWithMediaRecorder(
  canvas: HTMLCanvasElement,
  stats: WrappedStats,
  avatarImage: CanvasImageSource | null,
  onProgress: (pct: number) => void
): Promise<Blob> {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof canvas.captureStream !== "function"
  ) {
    throw new Error(
      "Neither WebCodecs VideoEncoder nor MediaRecorder is supported in this browser."
    );
  }

  const mimeType = pickWebmMimeType();
  const stream = canvas.captureStream(EXPORT_FPS);
  const chunks: BlobPart[] = [];

  const recorder = new MediaRecorder(
    stream,
    mimeType
      ? { mimeType, videoBitsPerSecond: EXPORT_BITRATE }
      : { videoBitsPerSecond: EXPORT_BITRATE }
  );

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onerror = () => {
      reject(new Error("MediaRecorder failed while encoding video."));
    };
    recorder.onstop = () => {
      const outputType = mimeType || "video/webm";
      onProgress(100);
      resolve(new Blob(chunks, { type: outputType }));
    };
  });

  const frameIntervalMs = 1000 / EXPORT_FPS;
  renderWrappedFrame(canvas, stats, 0, { avatarImage });
  recorder.start();

  try {
    for (let frameIndex = 0; frameIndex < EXPORT_TOTAL_FRAMES; frameIndex += 1) {
      const tMs = (frameIndex / EXPORT_FPS) * 1000;
      renderWrappedFrame(canvas, stats, tMs, { avatarImage });
      onProgress(
        Math.min(99, Math.round(((frameIndex + 1) / EXPORT_TOTAL_FRAMES) * 95))
      );
      await new Promise((resolve) => setTimeout(resolve, frameIntervalMs));
    }
  } finally {
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  return stopped;
}

/**
 * Render all 225 frames (7.5s @ 30fps, 1080x1920) and encode to an MP4 Blob via WebCodecs + mp4-muxer,
 * falling back cleanly to MediaRecorder WebM when VideoEncoder is unavailable.
 */
export async function exportWrappedToMp4(
  stats: WrappedStats,
  onProgress: (pct: number) => void = () => {}
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Video export is only supported in a browser environment.");
  }

  onProgress(0);

  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;

  const avatarImage = await loadAvatarImage(stats.profile.avatarUrl);
  const avcConfig = await resolveSupportedAvcConfig();

  if (avcConfig) {
    return encodeWithWebCodecs(canvas, stats, avatarImage, avcConfig, onProgress);
  }

  return encodeWithMediaRecorder(canvas, stats, avatarImage, onProgress);
}

/**
 * Build the download filename for a generated Wrapped video blob.
 */
export function getWrappedVideoFilename(
  username: string,
  blob?: Blob,
  year = 2026
): string {
  const safeUser =
    username
      .trim()
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "-") || "github-user";
  const ext = blob?.type.includes("webm") ? "webm" : "mp4";
  return `${safeUser}-wrapped-${year}.${ext}`;
}

/**
 * Trigger a browser file download for the generated Wrapped video Blob.
 */
export function triggerWrappedVideoDownload(
  blob: Blob,
  username: string,
  year = 2026
): string {
  if (typeof document === "undefined") {
    throw new Error("Video download can only be triggered in a browser.");
  }

  const filename = getWrappedVideoFilename(username, blob, year);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return filename;
}
