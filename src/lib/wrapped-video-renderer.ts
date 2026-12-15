import type { WrappedSummary } from "@/lib/wrapped";

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_DURATION_MS = 7500;

export type WrappedStats = WrappedSummary;

export interface RenderWrappedFrameOptions {
  avatarImage?: CanvasImageSource | null;
  bassIntensity?: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DeltaPill {
  text: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

interface StatTileSpec {
  id: string;
  label: string;
  displayValue: string;
  numericTarget: number | null;
  numericSuffix: string;
  subtitle: string;
  accent: string;
  pill?: DeltaPill | null;
}

const CYAN = "#00f0ff";
const GREEN = "#22c55e";
const AMBER = "#f59e0b";
const BG_VOID = "#05070a";
const TEXT_MAIN = "#f8fafc";
const TEXT_MUTED = "#94a3b8";

const MASTER_FRAME: Rect = {
  x: 72,
  y: 140,
  w: VIDEO_WIDTH - 144, // 936
  h: VIDEO_HEIGHT - 280, // 1640 (bottom = 1780)
};

// 3 rows x 2 columns (6 compact tiles) inside MASTER_FRAME
const GRID_GAP = 24;
const GRID_PAD_X = 48;
const TILE_W = (MASTER_FRAME.w - GRID_PAD_X * 2 - GRID_GAP) / 2; // 408
const TILE_H = 316;
const GRID_TOP = MASTER_FRAME.y + 364; // 504

const MASTER_TILE_TARGETS: Rect[] = Array.from({ length: 6 }, (_, idx) => {
  const col = idx % 2;
  const row = Math.floor(idx / 2);
  return {
    x: MASTER_FRAME.x + GRID_PAD_X + col * (TILE_W + GRID_GAP),
    y: GRID_TOP + row * (TILE_H + GRID_GAP),
    w: TILE_W,
    h: TILE_H,
  };
});

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

function easeOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function easeOutExpo(x: number): number {
  const t = clamp(x, 0, 1);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function springSnap(x: number): number {
  const t = clamp(x, 0, 1);
  if (t === 0 || t === 1) return t;
  const damping = Math.exp(-7.2 * t) * Math.cos(10.8 * t);
  const raw = 1 - damping;
  return lerp(raw, 1, smoothstep(0.75, 1, t));
}

function seededRandom(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function buildYoYPill(stats: WrappedStats): DeltaPill | null {
  const yoy = stats.contributions.yoyComparison;
  if (!yoy || !yoy.available) {
    return null;
  }

  const label = yoy.yoyGrowthPercent;
  const isPositive =
    label.startsWith("+") || label.toLowerCase().includes("first year");
  const isNegative = label.startsWith("-");

  if (isPositive) {
    return {
      text: label,
      color: GREEN,
      bgColor: "rgba(34, 197, 94, 0.16)",
      borderColor: "rgba(34, 197, 94, 0.72)",
    };
  }
  if (isNegative) {
    return {
      text: label,
      color: AMBER,
      bgColor: "rgba(245, 158, 11, 0.16)",
      borderColor: "rgba(245, 158, 11, 0.65)",
    };
  }
  return {
    text: label,
    color: CYAN,
    bgColor: "rgba(0, 240, 255, 0.14)",
    borderColor: "rgba(0, 240, 255, 0.55)",
  };
}

function getTopLanguageWithPct(stats: WrappedStats): {
  language: string;
  pct: number | null;
  count: number;
} {
  const topLang = stats.repos.topLanguages[0];
  if (!topLang) {
    return { language: "Polyglot", pct: null, count: 0 };
  }
  const sumTop = stats.repos.topLanguages.reduce(
    (sum, item) => sum + item.count,
    0
  );
  const denom = Math.max(sumTop, 1);
  const pct = Math.round((topLang.count / denom) * 100);
  return {
    language: topLang.language,
    pct,
    count: topLang.count,
  };
}

function buildFlipCards(stats: WrappedStats): StatTileSpec[] {
  const { contributions, repos, persona, year } = stats;
  const contribVal = contributions.available
    ? contributions.totalContributions.toLocaleString("en-US")
    : "N/A";
  const streakNum = contributions.longestStreak;
  const streakUnit = streakNum === 1 ? "day" : "days";
  const streakVal = contributions.available ? `${streakNum} ${streakUnit}` : "N/A";
  const topLang = getTopLanguageWithPct(stats);
  const yoyPill = buildYoYPill(stats);

  return [
    {
      id: "contributions-yoy",
      label: `${year} CONTRIBUTIONS & YOY`,
      displayValue: contribVal,
      numericTarget: contributions.available
        ? contributions.totalContributions
        : null,
      numericSuffix: "",
      subtitle: contributions.available
        ? `${contributions.activeDays} active days • ${contributions.commits} commits`
        : "Public repo overview",
      accent: CYAN,
      pill: yoyPill,
    },
    {
      id: "streak",
      label: "LONGEST STREAK",
      displayValue: streakVal,
      numericTarget: contributions.available ? streakNum : null,
      numericSuffix: ` ${streakUnit}`,
      subtitle: contributions.bestDay
        ? `Peak: ${contributions.bestDay.count} on ${contributions.bestDay.date}`
        : "Consecutive active days",
      accent: "#38bdf8",
      pill: null,
    },
    {
      id: "repos-total",
      label: `ACTIVE ${year} & TOTAL REPOS`,
      displayValue: `${repos.activeRepoCount} / ${repos.totalRepositories}`,
      numericTarget: null,
      numericSuffix: "",
      subtitle: `${repos.activeRepoCount} Active in ${year} • ${repos.totalRepositories} Total Repos`,
      accent: "#22d3ee",
      pill: {
        text: `${repos.totalStars.toLocaleString("en-US")} ★ earned`,
        color: CYAN,
        bgColor: "rgba(0, 240, 255, 0.14)",
        borderColor: "rgba(0, 240, 255, 0.5)",
      },
    },
    {
      id: "language-archetype",
      label: "TOP LANGUAGE & ARCHETYPE",
      displayValue:
        topLang.pct !== null
          ? `${topLang.language} (${topLang.pct}%)`
          : topLang.language,
      numericTarget: null,
      numericSuffix: "",
      subtitle: persona,
      accent: CYAN,
      pill:
        topLang.count > 0
          ? {
              text: `${topLang.count} repos`,
              color: CYAN,
              bgColor: "rgba(0, 240, 255, 0.14)",
              borderColor: "rgba(0, 240, 255, 0.5)",
            }
          : null,
    },
  ];
}

function buildMasterGridTiles(stats: WrappedStats): StatTileSpec[] {
  const { contributions, repos, year } = stats;
  const contribVal = contributions.available
    ? contributions.totalContributions.toLocaleString("en-US")
    : "N/A";
  const streakNum = contributions.longestStreak;
  const streakUnit = streakNum === 1 ? "day" : "days";
  const streakVal = contributions.available ? `${streakNum} ${streakUnit}` : "N/A";
  const topLang = getTopLanguageWithPct(stats);
  const yoyPill = buildYoYPill(stats);

  const powerWeekday = contributions.mostProductiveWeekday;
  const weekdayCount = powerWeekday
    ? (contributions.weekdayTotals[powerWeekday] ?? 0)
    : 0;

  return [
    {
      id: "master-contributions",
      label: `${year} CONTRIBUTIONS`,
      displayValue: contribVal,
      numericTarget: null,
      numericSuffix: "",
      subtitle: contributions.available
        ? `${contributions.commits.toLocaleString("en-US")} commits • ${contributions.pullRequests} PRs`
        : "Sign in for graph",
      accent: CYAN,
      pill: yoyPill,
    },
    {
      id: "master-streak",
      label: "LONGEST STREAK",
      displayValue: streakVal,
      numericTarget: null,
      numericSuffix: "",
      subtitle: contributions.available
        ? `${contributions.activeDays} active days`
        : "Token required",
      accent: "#38bdf8",
      pill: null,
    },
    {
      id: "master-repos",
      label: `ACTIVE ${year} / TOTAL REPOS`,
      displayValue: `${repos.activeRepoCount} Active`,
      numericTarget: null,
      numericSuffix: "",
      subtitle: `${repos.activeRepoCount} Active / ${repos.totalRepositories} Total`,
      accent: "#22d3ee",
      pill: {
        text: `${repos.totalRepositories} Total Repos`,
        color: CYAN,
        bgColor: "rgba(0, 240, 255, 0.14)",
        borderColor: "rgba(0, 240, 255, 0.45)",
      },
    },
    {
      id: "master-language",
      label: "TOP LANGUAGE",
      displayValue: topLang.language,
      numericTarget: null,
      numericSuffix: "",
      subtitle:
        topLang.pct !== null
          ? `${topLang.pct}% share (${topLang.count} repos)`
          : "No language data",
      accent: CYAN,
      pill:
        topLang.pct !== null
          ? {
              text: `${topLang.pct}% of stack`,
              color: GREEN,
              bgColor: "rgba(34, 197, 94, 0.14)",
              borderColor: "rgba(34, 197, 94, 0.6)",
            }
          : null,
    },
    {
      id: "master-weekday",
      label: "POWER WEEKDAY",
      displayValue: contributions.available
        ? powerWeekday || "None"
        : "N/A",
      numericTarget: null,
      numericSuffix: "",
      subtitle: contributions.available
        ? `${weekdayCount.toLocaleString("en-US")} contributions`
        : "Token required",
      accent: "#38bdf8",
      pill: null,
    },
    {
      id: "master-peak-day",
      label: "PEAK DAY",
      displayValue: contributions.bestDay
        ? `${contributions.bestDay.count.toLocaleString("en-US")} commits`
        : contributions.available
          ? "0 commits"
          : "N/A",
      numericTarget: null,
      numericSuffix: "",
      subtitle: contributions.bestDay
        ? contributions.bestDay.date
        : contributions.available
          ? "No activity recorded"
          : "Token required",
      accent: CYAN,
      pill: null,
    },
  ];
}

function drawGridBackground(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  pulseIntensity: number
): void {
  ctx.fillStyle = BG_VOID;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  const glowRadius = 620 + Math.sin(tMs * 0.004) * 40;
  const radial = ctx.createRadialGradient(
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.45,
    40,
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.45,
    glowRadius
  );
  radial.addColorStop(
    0,
    `rgba(0, 240, 255, ${(0.12 + pulseIntensity * 0.24).toFixed(3)})`
  );
  radial.addColorStop(0.55, "rgba(0, 120, 255, 0.05)");
  radial.addColorStop(1, "rgba(5, 7, 10, 0)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  const step = 60;
  const gridAlpha = 0.055 + pulseIntensity * 0.08;
  ctx.strokeStyle = `rgba(0, 240, 255, ${gridAlpha.toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= VIDEO_WIDTH; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIDEO_HEIGHT);
  }
  for (let y = 0; y <= VIDEO_HEIGHT; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(VIDEO_WIDTH, y);
  }
  ctx.stroke();

  const vignette = ctx.createRadialGradient(
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT / 2,
    380,
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT / 2,
    1150
  );
  vignette.addColorStop(0, "rgba(5, 7, 10, 0)");
  vignette.addColorStop(1, "rgba(5, 7, 10, 0.85)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
}

function drawFloatingParticles(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  alphaScale: number,
  count = 28
): void {
  if (alphaScale <= 0.01) return;
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const baseX = seededRandom(i * 3 + 1) * VIDEO_WIDTH;
    const baseY = seededRandom(i * 3 + 2) * VIDEO_HEIGHT;
    const speed = 0.04 + seededRandom(i * 3 + 3) * 0.08;
    const drift = Math.sin(tMs * 0.0018 + i) * 24;
    const x = (baseX + drift + VIDEO_WIDTH) % VIDEO_WIDTH;
    const y = (baseY - tMs * speed + VIDEO_HEIGHT * 4) % VIDEO_HEIGHT;
    const radius = 2 + seededRandom(i * 7 + 5) * 4.5;
    const alpha = (0.18 + seededRandom(i * 11 + 9) * 0.42) * alphaScale;

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 240, 255, ${alpha.toFixed(3)})`;
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 12;
    ctx.fill();
  }
  ctx.restore();
}

function drawIntroSlam(
  ctx: CanvasRenderingContext2D,
  stats: WrappedStats,
  tMs: number,
  bassIntensity: number
): void {
  const p = clamp(tMs / 900, 0, 1);
  const flash = Math.sin(clamp(tMs / 340, 0, 1) * Math.PI) * 0.85;
  drawGridBackground(ctx, tMs, flash + bassIntensity * 0.42);

  if (tMs >= 140) {
    const ringP = clamp((tMs - 140) / 560, 0, 1);
    const ringRadius = lerp(60, 820, easeOutExpo(ringP));
    const ringAlpha = (1 - ringP) * 0.65;
    ctx.save();
    ctx.beginPath();
    ctx.arc(VIDEO_WIDTH / 2, VIDEO_HEIGHT / 2, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(0, 240, 255, ${ringAlpha.toFixed(3)})`;
    ctx.lineWidth = 4 * (1 - ringP) + 1;
    ctx.stroke();
    ctx.restore();
  }

  const shakeDecay = tMs > 160 ? Math.exp(-(tMs - 160) / 140) : 0;
  const shakeX =
    (seededRandom(Math.floor(tMs / 16) * 5 + 1) - 0.5) * 34 * shakeDecay;
  const shakeY =
    (seededRandom(Math.floor(tMs / 16) * 5 + 2) - 0.5) * 34 * shakeDecay;

  const slamScale = lerp(2.35, 1.0, easeOutExpo(clamp(tMs / 320, 0, 1)));
  const exitWhip = smoothstep(760, 900, tMs);
  const scaleX = slamScale * lerp(1, 0.12, exitWhip);
  const skewX = lerp(0, 0.42, exitWhip);
  const alpha = (1 - exitWhip) * clamp(tMs / 90, 0, 1);

  ctx.save();
  ctx.translate(VIDEO_WIDTH / 2 + shakeX, VIDEO_HEIGHT / 2 + shakeY);
  ctx.transform(1, 0, skewX, 1, 0, 0);
  ctx.scale(scaleX, slamScale);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const yearLabel = `${stats.year} WRAPPED`;
  const usernameLabel = `@${stats.profile.username}`;

  const glitchIntensity =
    tMs >= 110 && tMs <= 460 ? (1 - (tMs - 110) / 350) * 18 : 0;
  if (glitchIntensity > 0.5) {
    const gx = (seededRandom(Math.floor(tMs / 22)) - 0.5) * glitchIntensity * 2;
    ctx.fillStyle = "rgba(0, 240, 255, 0.65)";
    ctx.font = "800 42px Inter, system-ui, sans-serif";
    ctx.fillText(yearLabel, gx, -84);

    ctx.fillStyle = "rgba(255, 45, 149, 0.55)";
    ctx.font = "900 84px Inter, system-ui, sans-serif";
    ctx.fillText(fitText(ctx, usernameLabel, 920), -gx, 24);
  }

  ctx.shadowColor = "rgba(0, 240, 255, 0.6)";
  ctx.shadowBlur = 24;
  ctx.fillStyle = CYAN;
  ctx.font = "800 42px Inter, system-ui, sans-serif";
  ctx.fillText(yearLabel, 0, -84);

  ctx.shadowColor = "rgba(0, 240, 255, 0.35)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = TEXT_MAIN;
  ctx.font = "900 84px Inter, system-ui, sans-serif";
  ctx.fillText(fitText(ctx, usernameLabel, 920), 0, 24);

  const barWidth = lerp(0, 320, easeOutExpo(p));
  ctx.fillStyle = CYAN;
  ctx.fillRect(-barWidth / 2, 108, barWidth, 5);
  ctx.restore();
}

function drawDeltaPill(
  ctx: CanvasRenderingContext2D,
  pill: DeltaPill,
  x: number,
  y: number,
  maxWidth: number,
  compact: boolean
): void {
  ctx.save();
  ctx.font = compact
    ? "700 18px Inter, system-ui, sans-serif"
    : "700 24px Inter, system-ui, sans-serif";
  const padX = compact ? 14 : 20;
  const pillH = compact ? 34 : 46;
  const pillText = fitText(ctx, pill.text, maxWidth - padX * 2);
  const pillW = Math.min(maxWidth, ctx.measureText(pillText).width + padX * 2);

  drawRoundedRectPath(ctx, x, y, pillW, pillH, pillH / 2);
  ctx.fillStyle = pill.bgColor;
  ctx.shadowColor = pill.color;
  ctx.shadowBlur = compact ? 12 : 18;
  ctx.fill();

  ctx.lineWidth = 1.6;
  ctx.strokeStyle = pill.borderColor;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = pill.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, x + padX, y + pillH / 2 + 1);
  ctx.restore();
}

function drawStatCardContent(
  ctx: CanvasRenderingContext2D,
  tile: StatTileSpec,
  rect: Rect,
  valueOverride: string,
  compact: boolean,
  glowBoost = 0
): void {
  const { x, y, w, h } = rect;
  ctx.save();

  drawRoundedRectPath(ctx, x, y, w, h, compact ? 26 : 36);
  const cardGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  cardGrad.addColorStop(0, "rgba(15, 23, 38, 0.96)");
  cardGrad.addColorStop(1, "rgba(7, 11, 18, 0.98)");
  ctx.fillStyle = cardGrad;
  ctx.shadowColor = `rgba(0, 240, 255, ${(0.22 + glowBoost * 0.35).toFixed(3)})`;
  ctx.shadowBlur = compact ? 22 + glowBoost * 18 : 42;
  ctx.fill();

  ctx.lineWidth = compact ? 2 : 3;
  ctx.strokeStyle = `rgba(0, 240, 255, ${(0.38 + glowBoost * 0.55).toFixed(3)})`;
  ctx.stroke();

  // Inner top cyan highlight bar
  ctx.shadowBlur = 0;
  ctx.fillStyle = tile.accent;
  ctx.fillRect(
    x + (compact ? 26 : 44),
    y + (compact ? 22 : 34),
    compact ? 52 : 88,
    compact ? 4 : 6
  );

  const padX = compact ? 26 : 48;
  const maxTextW = w - padX * 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  // Label
  ctx.fillStyle = TEXT_MUTED;
  ctx.font = compact
    ? "700 18px Inter, system-ui, sans-serif"
    : "700 28px Inter, system-ui, sans-serif";
  ctx.fillText(
    fitText(ctx, tile.label, maxTextW),
    x + padX,
    y + (compact ? 40 : 68)
  );

  // Primary value
  ctx.fillStyle = tile.accent;
  ctx.shadowColor = "rgba(0, 240, 255, 0.32)";
  ctx.shadowBlur = compact ? 12 : 24;
  ctx.font = compact
    ? `900 ${valueOverride.length > 11 ? 36 : 48}px Inter, system-ui, sans-serif`
    : `900 ${valueOverride.length > 10 ? 70 : 108}px Inter, system-ui, sans-serif`;
  ctx.fillText(
    fitText(ctx, valueOverride, maxTextW),
    x + padX,
    y + (compact ? 84 : 154)
  );

  // Optional glowing green/cyan delta pill
  if (tile.pill) {
    drawDeltaPill(
      ctx,
      tile.pill,
      x + padX,
      y + (compact ? 162 : 292),
      maxTextW,
      compact
    );
  }

  // Subtitle
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#cbd5e1";
  ctx.font = compact
    ? "500 19px Inter, system-ui, sans-serif"
    : "500 28px Inter, system-ui, sans-serif";
  ctx.fillText(
    fitText(ctx, tile.subtitle, maxTextW),
    x + padX,
    y + h - (compact ? 48 : 74)
  );

  ctx.restore();
}

function drawRapidAttitudeFlips(
  ctx: CanvasRenderingContext2D,
  stats: WrappedStats,
  tMs: number,
  bassIntensity: number
): void {
  const tiles = buildFlipCards(stats);
  const rel = clamp(tMs - 900, 0, 3599.999);
  const cardIndex = Math.floor(rel / 900);
  const localT = rel - cardIndex * 900;
  const tile = tiles[cardIndex];

  const enterP = easeOutExpo(clamp(localT / 260, 0, 1));
  const exitP = smoothstep(710, 900, localT);
  const rollP = easeOutCubic(clamp((localT - 90) / 560, 0, 1));

  drawGridBackground(
    ctx,
    tMs,
    (1 - enterP) * 0.45 + exitP * 0.25 + bassIntensity * 0.45
  );

  const cardW = 860;
  const cardH = 470;
  const centerX = VIDEO_WIDTH / 2;
  const centerY = VIDEO_HEIGHT / 2;

  const scaleX = lerp(0.08, 1, enterP) * lerp(1, 0.1, exitP);
  const skewX = lerp(-0.46, 0, enterP) + lerp(0, 0.44, exitP);
  const offsetX = lerp(340, 0, enterP) + lerp(0, -360, exitP);
  const alpha = clamp(localT / 80, 0, 1) * (1 - exitP);

  const streakStrength = Math.max(1 - enterP, exitP);
  if (streakStrength > 0.04) {
    ctx.save();
    for (let s = 0; s < 5; s += 1) {
      const sy = centerY - 180 + s * 90;
      const sx = centerX + offsetX - 440;
      const len = 180 + streakStrength * 380;
      const grad = ctx.createLinearGradient(sx, sy, sx + len, sy);
      grad.addColorStop(0, "rgba(0, 240, 255, 0)");
      grad.addColorStop(
        0.5,
        `rgba(0, 240, 255, ${(0.55 * streakStrength).toFixed(3)})`
      );
      grad.addColorStop(1, "rgba(0, 240, 255, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(sx, sy, len, 4);
    }
    ctx.restore();
  }

  let displayValue = tile.displayValue;
  if (tile.numericTarget !== null) {
    const rolled = Math.round(tile.numericTarget * rollP);
    displayValue = `${rolled.toLocaleString("en-US")}${tile.numericSuffix}`;
  }

  ctx.save();
  ctx.translate(centerX + offsetX, centerY);
  ctx.transform(1, 0, skewX, 1, 0, 0);
  ctx.scale(scaleX, 1);
  ctx.globalAlpha = alpha;

  drawStatCardContent(
    ctx,
    tile,
    { x: -cardW / 2, y: -cardH / 2, w: cardW, h: cardH },
    displayValue,
    false,
    Math.min(1, streakStrength * 0.4 + bassIntensity * 0.55)
  );

  ctx.globalAlpha = alpha * 0.85;
  for (let i = 0; i < tiles.length; i += 1) {
    const dotX = (i - 1.5) * 32;
    ctx.beginPath();
    ctx.arc(dotX, -cardH / 2 - 48, i === cardIndex ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i === cardIndex ? CYAN : "rgba(148, 163, 184, 0.35)";
    ctx.fill();
  }
  ctx.restore();
}

function drawAvatarCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  avatarImage?: CanvasImageSource | null
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.shadowColor = "rgba(0, 240, 255, 0.45)";
  ctx.shadowBlur = 24;
  ctx.fill();

  if (avatarImage) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      avatarImage,
      cx - radius,
      cy - radius,
      radius * 2,
      radius * 2
    );
    ctx.restore();
  } else {
    ctx.shadowBlur = 0;
    ctx.fillStyle = CYAN;
    ctx.font = `800 ${Math.round(radius * 0.9)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("@", cx, cy + 2);
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = CYAN;
  ctx.stroke();
  ctx.restore();
}

function drawMasterFrameShell(
  ctx: CanvasRenderingContext2D,
  stats: WrappedStats,
  alpha: number,
  tMs: number,
  bassIntensity: number,
  avatarImage?: CanvasImageSource | null
): void {
  if (alpha <= 0.01) return;
  const { x, y, w, h } = MASTER_FRAME;
  const pulse = (Math.sin(tMs * 0.004) + 1) * 0.5;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Master container card
  drawRoundedRectPath(ctx, x, y, w, h, 40);
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, "rgba(13, 19, 32, 0.96)");
  bg.addColorStop(1, "rgba(6, 9, 15, 0.98)");
  ctx.fillStyle = bg;
  ctx.shadowColor = `rgba(0, 240, 255, ${(0.14 + pulse * 0.08 + bassIntensity * 0.28).toFixed(3)})`;
  ctx.shadowBlur = 46 + bassIntensity * 22;
  ctx.fill();

  ctx.lineWidth = 2.5 + bassIntensity * 1.4;
  ctx.strokeStyle = `rgba(0, 240, 255, ${(0.38 + pulse * 0.14 + bassIntensity * 0.36).toFixed(3)})`;
  ctx.stroke();

  // Header: Avatar, @username, Member Since {joinedYear}, Archetype title
  const padX = 48;
  const avatarR = 58;
  const avatarCx = x + padX + avatarR;
  const avatarCy = y + 106;
  drawAvatarCircle(ctx, avatarCx, avatarCy, avatarR, avatarImage);

  const textX = avatarCx + avatarR + 26;
  const maxHeaderTextW = w - (textX - x) - padX;

  ctx.shadowBlur = 0;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = CYAN;
  ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`GITHUB WRAPPED ${stats.year}`, textX, y + 48);

  ctx.fillStyle = TEXT_MAIN;
  ctx.font = "900 50px Inter, system-ui, sans-serif";
  ctx.fillText(
    fitText(ctx, `@${stats.profile.username}`, maxHeaderTextW),
    textX,
    y + 78
  );

  // Member Since {joinedYear} badge
  if (stats.profile.joinedYear !== null) {
    const joinedText = `Member Since ${stats.profile.joinedYear}`;
    ctx.font = "600 20px Inter, system-ui, sans-serif";
    const jW = Math.min(maxHeaderTextW, ctx.measureText(joinedText).width + 28);
    drawRoundedRectPath(ctx, textX, y + 144, jW, 34, 17);
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, joinedText, jW - 20), textX + 14, y + 162);
  }

  // Archetype badge below avatar row
  const badgeY = y + 208;
  const badgeText = `${stats.year} Developer Archetype · ${stats.persona}`;
  ctx.font = "700 23px Inter, system-ui, sans-serif";
  const badgeW = Math.min(w - padX * 2, ctx.measureText(badgeText).width + 44);
  drawRoundedRectPath(ctx, x + padX, badgeY, badgeW, 54, 27);
  ctx.fillStyle = "rgba(0, 240, 255, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = CYAN;
  ctx.stroke();

  ctx.fillStyle = CYAN;
  ctx.textBaseline = "middle";
  ctx.fillText(
    fitText(ctx, badgeText, badgeW - 32),
    x + padX + 22,
    badgeY + 28
  );

  // Divider below header
  ctx.strokeStyle = "rgba(0, 240, 255, 0.16)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + padX, y + 296);
  ctx.lineTo(x + w - padX, y + 296);
  ctx.stroke();

  ctx.textBaseline = "top";
  ctx.fillStyle = TEXT_MUTED;
  ctx.font = "700 20px Inter, system-ui, sans-serif";
  ctx.fillText(`${stats.year} TELEMETRY`, x + padX, y + 324);

  // Footer strip: Top Repo + gh-wrapped-2026 watermark
  const footerStripY = GRID_TOP + TILE_H * 3 + GRID_GAP * 2 + 38;
  const boxW = w - padX * 2;
  drawRoundedRectPath(ctx, x + padX, footerStripY, boxW, 114, 22);
  ctx.fillStyle = "rgba(14, 22, 36, 0.9)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(0, 240, 255, 0.24)";
  ctx.stroke();

  const topRepoLabel = stats.repos.topRepo
    ? `${stats.repos.topRepo.name} (${stats.repos.topRepo.stars.toLocaleString("en-US")} ★ · ${stats.repos.topRepo.size.toLocaleString("en-US")} KB)`
    : "No owned repositories";

  ctx.fillStyle = TEXT_MUTED;
  ctx.font = "700 18px Inter, system-ui, sans-serif";
  ctx.fillText("TOP REPOSITORY", x + padX + 24, footerStripY + 22);

  ctx.fillStyle = TEXT_MAIN;
  ctx.font = "700 28px Inter, system-ui, sans-serif";
  ctx.fillText(
    fitText(ctx, `Top Repo: ${topRepoLabel}`, boxW - 48),
    x + padX + 24,
    footerStripY + 56
  );

  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(0, 240, 255, 0.78)";
  ctx.font = "700 23px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("gh-wrapped-2026", VIDEO_WIDTH / 2, y + h - 38);

  ctx.restore();
}

function drawConvergenceAndLockIn(
  ctx: CanvasRenderingContext2D,
  stats: WrappedStats,
  tMs: number,
  bassIntensity: number,
  options?: RenderWrappedFrameOptions
): void {
  const tiles = buildMasterGridTiles(stats);
  const inConvergence = tMs < 5500;
  const convP = inConvergence ? clamp((tMs - 4500) / 1000, 0, 1) : 1;
  const snap = springSnap(convP);

  const lockPulse = inConvergence
    ? Math.sin(smoothstep(0.65, 1, convP) * Math.PI) * 0.45
    : 0.12 + Math.sin((tMs - 5500) * 0.0035) * 0.08;

  drawGridBackground(ctx, tMs, lockPulse * 0.5 + bassIntensity * 0.42);

  const particleAlpha = inConvergence ? smoothstep(0.4, 1, convP) * 0.75 : 1;
  drawFloatingParticles(ctx, tMs, particleAlpha);

  const shellAlpha = inConvergence ? easeOutCubic(clamp(convP / 0.55, 0, 1)) : 1;
  drawMasterFrameShell(
    ctx,
    stats,
    shellAlpha,
    tMs,
    bassIntensity,
    options?.avatarImage
  );

  // Snap-lock all 6 tiles into the 3x2 Master Card grid
  const startW = 600;
  const startH = 340;
  for (let i = 0; i < tiles.length; i += 1) {
    const target = MASTER_TILE_TARGETS[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const staggerX = (col === 0 ? -1 : 1) * 34 * (1 - snap);
    const staggerY = (row - 1) * 44 * (1 - snap);
    const startX = VIDEO_WIDTH / 2 - startW / 2 + staggerX;
    const startY = VIDEO_HEIGHT / 2 - startH / 2 + staggerY;

    const currentRect: Rect = {
      x: lerp(startX, target.x, snap),
      y: lerp(startY, target.y, snap),
      w: lerp(startW, target.w, snap),
      h: lerp(startH, target.h, snap),
    };

    // Tiles 4 & 5 appear cleanly during the convergence settle
    const tileAlpha =
      i >= 4 && inConvergence ? smoothstep(0.25, 0.85, convP) : 1;
    const cardSnapFlash = inConvergence
      ? Math.sin(smoothstep(0.7, 1, convP) * Math.PI) * 0.5
      : 0.1;

    ctx.save();
    ctx.globalAlpha = tileAlpha;
    drawStatCardContent(
      ctx,
      tiles[i],
      currentRect,
      tiles[i].displayValue,
      true,
      Math.min(1, cardSnapFlash + bassIntensity * 0.45)
    );
    ctx.restore();
  }
}

/**
 * Preload a GitHub avatar URL with CORS enabled for safe HTMLCanvasElement export.
 */
export async function loadAvatarImage(
  avatarUrl?: string | null
): Promise<HTMLImageElement | null> {
  if (!avatarUrl || typeof Image === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = avatarUrl;
  });
}

/**
 * Draw a single 1080x1920 portrait frame of the 7.5s Neon Noir Wrapped animation onto a 2D context.
 */
export function drawWrappedFrame(
  ctx: CanvasRenderingContext2D,
  stats: WrappedStats,
  tMs: number,
  options?: RenderWrappedFrameOptions
): void {
  const clampedT = clamp(tMs, 0, VIDEO_DURATION_MS);
  const bassIntensity = clamp(options?.bassIntensity ?? 0, 0, 1);

  if (clampedT < 900) {
    drawIntroSlam(ctx, stats, clampedT, bassIntensity);
    return;
  }

  if (clampedT < 4500) {
    drawRapidAttitudeFlips(ctx, stats, clampedT, bassIntensity);
    return;
  }

  drawConvergenceAndLockIn(ctx, stats, clampedT, bassIntensity, options);
}

/**
 * Ensure the target canvas is 1080x1920 and render the Neon Noir animation frame at timestamp `t` (ms).
 */
export function renderWrappedFrame(
  canvas: HTMLCanvasElement,
  stats: WrappedStats,
  t: number,
  options?: RenderWrappedFrameOptions
): void {
  if (canvas.width !== VIDEO_WIDTH) {
    canvas.width = VIDEO_WIDTH;
  }
  if (canvas.height !== VIDEO_HEIGHT) {
    canvas.height = VIDEO_HEIGHT;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context is not available.");
  }

  drawWrappedFrame(ctx, stats, t, options);
}
