import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import {
  BEAT_SAMPLE_RATE,
  computeBassIntensity,
  renderAttitudeAudioBuffer,
  type AudioPreset,
} from "@/lib/attitude-beat";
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
export const EXPORT_AUDIO_BITRATE = 192_000; // 192 kbps AAC
const KEYFRAME_INTERVAL = 30;
const AUDIO_CHUNK_FRAMES = 4096;

const AVC_CODEC_CANDIDATES = [
  "avc1.64002a", // High Profile Level 4.2 (1080p+ @ 30/60fps)
  "avc1.4d002a", // Main Profile Level 4.2
  "avc1.42002a", // Baseline Profile Level 4.2
  "avc1.640028", // High Profile Level 4.0
  "avc1.4d0028", // Main Profile Level 4.0
  "avc1.42001f", // Baseline Profile Level 3.1
];

const AAC_CODEC_CANDIDATES = ["mp4a.40.2", "aac"];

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

async function resolveSupportedAacConfig(
  sampleRate = BEAT_SAMPLE_RATE,
  numberOfChannels = 2
): Promise<AudioEncoderConfig | null> {
  if (
    typeof AudioEncoder === "undefined" ||
    typeof AudioData === "undefined"
  ) {
    return null;
  }

  for (const codec of AAC_CODEC_CANDIDATES) {
    for (const bitrate of [EXPORT_AUDIO_BITRATE, 128_000]) {
      const candidate: AudioEncoderConfig = {
        codec,
        sampleRate,
        numberOfChannels,
        bitrate,
      };
      try {
        const support = await AudioEncoder.isConfigSupported(candidate);
        if (support.supported) {
          return support.config ?? candidate;
        }
      } catch {
        // Try next AAC candidate/bitrate.
      }
    }
  }

  return null;
}

interface EncodedAudioPacket {
  chunk: EncodedAudioChunk;
  meta?: EncodedAudioChunkMetadata;
}

interface PreparedAudioTrack {
  sampleRate: number;
  numberOfChannels: number;
  packets: EncodedAudioPacket[];
}

async function prepareEncodedAudioTrack(
  audioPreset: AudioPreset
): Promise<PreparedAudioTrack | null> {
  if (
    audioPreset === "muted" ||
    typeof AudioEncoder === "undefined" ||
    typeof AudioData === "undefined"
  ) {
    return null;
  }

  try {
    const audioBuffer = await renderAttitudeAudioBuffer(audioPreset);
    const audioConfig = await resolveSupportedAacConfig(
      audioBuffer.sampleRate,
      audioBuffer.numberOfChannels
    );
    if (!audioConfig) {
      return null;
    }

    const packets: EncodedAudioPacket[] = [];
    let audioFailure: Error | null = null;
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        packets.push({ chunk, meta });
      },
      error: (err) => {
        audioFailure =
          err instanceof Error ? err : new Error("AudioEncoder failed.");
      },
    });

    audioEncoder.configure(audioConfig);

    const numChannels = audioBuffer.numberOfChannels;
    const totalFrames = audioBuffer.length;
    const sampleRate = audioBuffer.sampleRate;

    try {
      for (let offset = 0; offset < totalFrames; offset += AUDIO_CHUNK_FRAMES) {
        if (audioFailure) {
          return null;
        }

        const frameCount = Math.min(AUDIO_CHUNK_FRAMES, totalFrames - offset);
        const planar = new Float32Array(
          new ArrayBuffer(frameCount * numChannels * 4)
        );
        for (let ch = 0; ch < numChannels; ch += 1) {
          const channelSlice = audioBuffer
            .getChannelData(ch)
            .subarray(offset, offset + frameCount);
          planar.set(channelSlice, ch * frameCount);
        }

        const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfChannels: numChannels,
          numberOfFrames: frameCount,
          timestamp: timestampUs,
          data: planar,
        });

        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }

      await audioEncoder.flush();
      if (audioFailure || packets.length === 0) {
        return null;
      }

      return {
        sampleRate,
        numberOfChannels: numChannels,
        packets,
      };
    } finally {
      if (audioEncoder.state !== "closed") {
        audioEncoder.close();
      }
    }
  } catch {
    return null;
  }
}

async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  stats: WrappedStats,
  avatarImage: CanvasImageSource | null,
  config: VideoEncoderConfig,
  audioPreset: AudioPreset,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const audioTrack = await prepareEncodedAudioTrack(audioPreset);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      frameRate: EXPORT_FPS,
    },
    ...(audioTrack
      ? {
          audio: {
            codec: "aac",
            numberOfChannels: audioTrack.numberOfChannels,
            sampleRate: audioTrack.sampleRate,
          },
        }
      : {}),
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
      renderWrappedFrame(canvas, stats, tMs, {
        avatarImage,
        bassIntensity: computeBassIntensity(tMs),
      });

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
        92,
        Math.round(((frameIndex + 1) / EXPORT_TOTAL_FRAMES) * 92)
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

    if (audioTrack) {
      onProgress(95);
      for (const packet of audioTrack.packets) {
        muxer.addAudioChunk(packet.chunk, packet.meta);
      }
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
  renderWrappedFrame(canvas, stats, 0, {
    avatarImage,
    bassIntensity: computeBassIntensity(0),
  });
  recorder.start();

  try {
    for (let frameIndex = 0; frameIndex < EXPORT_TOTAL_FRAMES; frameIndex += 1) {
      const tMs = (frameIndex / EXPORT_FPS) * 1000;
      renderWrappedFrame(canvas, stats, tMs, {
        avatarImage,
        bassIntensity: computeBassIntensity(tMs),
      });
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

export interface ExportMp4Options {
  audioPreset?: AudioPreset;
}

/**
 * Render all 225 frames (7.5s @ 30fps, 1080x1920) and encode to an MP4 Blob via WebCodecs + mp4-muxer,
 * falling back cleanly to MediaRecorder WebM when VideoEncoder is unavailable.
 */
export async function exportWrappedToMp4(
  stats: WrappedStats,
  onProgress: (pct: number) => void = () => {},
  options?: ExportMp4Options
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Video export is only supported in a browser environment.");
  }

  onProgress(0);
  const audioPreset: AudioPreset = options?.audioPreset ?? "phonk";

  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;

  const avatarImage = await loadAvatarImage(stats.profile.avatarUrl);
  const avcConfig = await resolveSupportedAvcConfig();

  if (avcConfig) {
    return encodeWithWebCodecs(
      canvas,
      stats,
      avatarImage,
      avcConfig,
      audioPreset,
      onProgress
    );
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
