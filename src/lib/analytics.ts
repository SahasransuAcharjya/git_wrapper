/**
 * Analytics and summary computation for GitHub Wrapped profile, repository,
 * contribution, and year-over-year metrics.
 */

import type {
  RawContributionsCollection,
  RawGraphQLUserStats,
  RawProfile,
  RawRepo,
} from "@/lib/github";

export interface LanguageCount {
  language: string;
  count: number;
}

export interface RepoSummary {
  name: string;
  fullName: string;
  description: string;
  language: string | null;
  stars: number;
  forks: number;
  size: number;
  createdAt: string | null;
  pushedAt: string | null;
  htmlUrl: string;
  createdInYear: boolean;
  pushedInYear: boolean;
}

export interface ContributionCalendarDay {
  date: string;
  contributionCount: number;
  weekday: number;
}

export interface ContributionCalendarWeek {
  contributionDays: ContributionCalendarDay[];
}

export interface YoYComparison {
  available: boolean;
  prevYear: number;
  prevYearTotal: number;
  yoyDelta: number;
  yoyGrowthPercent: string;
}

export interface WrappedSummary {
  year: number;
  profile: {
    username: string;
    name: string;
    bio: string;
    avatarUrl: string;
    htmlUrl: string;
    followers: number;
    following: number;
    publicRepos: number;
    location: string;
    company: string;
    joinedYear: number | null;
  };
  repos: {
    year: number;
    totalRepos: number;
    totalRepositories: number;
    activeRepos: RepoSummary[];
    activeRepoCount: number;
    createdRepoCount: number;
    topLanguages: LanguageCount[];
    totalStars: number;
    topRepo: RepoSummary | null;
  };
  contributions: {
    available: boolean;
    totalContributions: number;
    commits: number;
    pullRequests: number;
    issues: number;
    activeDays: number;
    longestStreak: number;
    bestDay: { date: string; count: number } | null;
    mostProductiveWeekday: string | null;
    weekdayTotals: Record<string, number>;
    calendarWeeks: ContributionCalendarWeek[];
    yoyComparison: YoYComparison;
  };
  persona: string;
  includesPrivateStats: boolean;
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function parseIsoYear(timestamp?: string | null): number | null {
  if (!timestamp) return null;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

function summarizeRepo(repo: RawRepo, year: number): RepoSummary {
  const createdAt = repo.created_at ?? null;
  const pushedAt = repo.pushed_at ?? null;
  return {
    name: repo.name ?? "",
    fullName: repo.full_name ?? repo.name ?? "",
    description: repo.description ?? "",
    language: repo.language ?? null,
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    size: repo.size ?? 0,
    createdAt,
    pushedAt,
    htmlUrl: repo.html_url ?? "",
    createdInYear: parseIsoYear(createdAt) === year,
    pushedInYear: parseIsoYear(pushedAt) === year,
  };
}

export function analyzeRepos(
  repos: RawRepo[],
  year: number,
  graphqlTotalRepositories?: number | null
) {
  const owned = repos.filter((repo) => !repo.fork);
  const activeRepos: RepoSummary[] = [];
  const languageMap = new Map<string, number>();
  let totalStars = 0;

  for (const repo of owned) {
    const summary = summarizeRepo(repo, year);
    if (summary.createdInYear || summary.pushedInYear) {
      activeRepos.push(summary);
    }

    const lang = repo.language?.trim();
    if (lang) {
      languageMap.set(lang, (languageMap.get(lang) ?? 0) + 1);
    }

    totalStars += summary.stars;
  }

  const topLanguages: LanguageCount[] = Array.from(languageMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([language, count]) => ({ language, count }));

  let topRepo: RepoSummary | null = null;
  if (owned.length > 0) {
    const bestRaw = owned.reduce((best, curr) => {
      const bestStars = best.stargazers_count ?? 0;
      const currStars = curr.stargazers_count ?? 0;
      if (currStars !== bestStars) {
        return currStars > bestStars ? curr : best;
      }
      return (curr.size ?? 0) > (best.size ?? 0) ? curr : best;
    });
    topRepo = summarizeRepo(bestRaw, year);
  }

  const totalRepositories =
    typeof graphqlTotalRepositories === "number"
      ? graphqlTotalRepositories
      : owned.length;

  return {
    year,
    totalRepos: owned.length,
    totalRepositories,
    activeRepos,
    activeRepoCount: activeRepos.length,
    createdRepoCount: activeRepos.filter((r) => r.createdInYear).length,
    topLanguages,
    totalStars,
    topRepo,
  };
}

export function computeYoYComparison(
  currentTotal: number,
  prevYearTotal: number | null,
  year: number,
  joinedYear: number | null,
  contributionsAvailable: boolean
): YoYComparison {
  const prevYear = year - 1;

  if (joinedYear !== null && joinedYear >= year) {
    return {
      available: contributionsAvailable,
      prevYear,
      prevYearTotal: 0,
      yoyDelta: currentTotal,
      yoyGrowthPercent: "First Year on GitHub!",
    };
  }

  if (!contributionsAvailable || prevYearTotal === null) {
    return {
      available: false,
      prevYear,
      prevYearTotal: 0,
      yoyDelta: 0,
      yoyGrowthPercent: "Unavailable",
    };
  }

  const yoyDelta = currentTotal - prevYearTotal;
  let yoyGrowthPercent: string;

  if (prevYearTotal === 0) {
    yoyGrowthPercent =
      currentTotal > 0 ? `+100% vs ${prevYear}` : `0% vs ${prevYear}`;
  } else {
    const pct = Math.round((yoyDelta / prevYearTotal) * 100);
    if (pct > 0) {
      yoyGrowthPercent = `+${pct}% vs ${prevYear}`;
    } else if (pct < 0) {
      yoyGrowthPercent = `${pct}% vs ${prevYear}`;
    } else {
      yoyGrowthPercent = `0% vs ${prevYear}`;
    }
  }

  return {
    available: true,
    prevYear,
    prevYearTotal,
    yoyDelta,
    yoyGrowthPercent,
  };
}

export function analyzeContributions(
  contribData: RawContributionsCollection | null | undefined,
  prevYearTotal: number | null,
  year: number,
  joinedYear: number | null
) {
  const weekdayTotals: Record<string, number> = Object.fromEntries(
    WEEKDAY_NAMES.map((name) => [name, 0])
  );

  if (!contribData) {
    return {
      available: false,
      totalContributions: 0,
      commits: 0,
      pullRequests: 0,
      issues: 0,
      activeDays: 0,
      longestStreak: 0,
      bestDay: null,
      mostProductiveWeekday: null,
      weekdayTotals,
      calendarWeeks: [] as ContributionCalendarWeek[],
      yoyComparison: computeYoYComparison(0, prevYearTotal, year, joinedYear, false),
    };
  }

  const weeks = contribData.contributionCalendar?.weeks ?? [];
  const calendarWeeks: ContributionCalendarWeek[] = weeks.map((week) => ({
    contributionDays: (week.contributionDays ?? []).map((day) => ({
      date: day.date ?? "",
      contributionCount: day.contributionCount ?? 0,
      weekday: typeof day.weekday === "number" ? day.weekday : 0,
    })),
  }));

  const days = weeks
    .flatMap((week) => week.contributionDays ?? [])
    .filter((day) => Boolean(day.date))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  let totalFromDays = 0;
  let activeDays = 0;
  let currentStreak = 0;
  let longestStreak = 0;
  let prevActiveMs: number | null = null;
  let bestDay: { date: string; count: number } | null = null;

  for (const day of days) {
    const count = day.contributionCount ?? 0;
    const dateStr = day.date ?? "";
    const parsedMs = Date.parse(`${dateStr}T00:00:00Z`);
    const validDate = !Number.isNaN(parsedMs);

    const weekdayName = validDate
      ? WEEKDAY_NAMES[new Date(parsedMs).getUTCDay()]
      : typeof day.weekday === "number" && day.weekday >= 0 && day.weekday < 7
        ? WEEKDAY_NAMES[day.weekday]
        : null;

    totalFromDays += count;
    if (weekdayName) {
      weekdayTotals[weekdayName] = (weekdayTotals[weekdayName] ?? 0) + count;
    }

    if (count > 0) {
      activeDays += 1;
      if (!bestDay || count > bestDay.count) {
        bestDay = { date: dateStr, count };
      }

      if (validDate) {
        if (prevActiveMs === null) {
          currentStreak = 1;
        } else {
          const diffDays = Math.round((parsedMs - prevActiveMs) / 86_400_000);
          if (diffDays === 1) {
            currentStreak += 1;
          } else if (diffDays > 1) {
            currentStreak = 1;
          }
        }
        prevActiveMs = parsedMs;
      } else {
        currentStreak += 1;
      }

      longestStreak = Math.max(longestStreak, currentStreak);
    } else if (validDate) {
      currentStreak = 0;
      prevActiveMs = null;
    }
  }

  const totalContributions =
    days.length > 0
      ? totalFromDays
      : (contribData.contributionCalendar?.totalContributions ?? 0);

  let mostProductiveWeekday: string | null = null;
  let maxWeekdayCount = 0;
  for (const dayName of WEEKDAY_NAMES) {
    const val = weekdayTotals[dayName] ?? 0;
    if (val > maxWeekdayCount) {
      maxWeekdayCount = val;
      mostProductiveWeekday = dayName;
    }
  }

  return {
    available: true,
    totalContributions,
    commits: contribData.totalCommitContributions ?? 0,
    pullRequests: contribData.totalPullRequestContributions ?? 0,
    issues: contribData.totalIssueContributions ?? 0,
    activeDays,
    longestStreak,
    bestDay,
    mostProductiveWeekday,
    weekdayTotals,
    calendarWeeks,
    yoyComparison: computeYoYComparison(
      totalContributions,
      prevYearTotal,
      year,
      joinedYear,
      true
    ),
  };
}

export function assignPersona(
  topLanguages: LanguageCount[],
  longestStreak: number,
  repoCount: number
): string {
  const langs = new Set(topLanguages.map((item) => item.language.toLowerCase()));
  const hasAny = (group: string[]) => group.some((lang) => langs.has(lang));

  const hasHardware = hasAny([
    "c",
    "c++",
    "rust",
    "arduino",
    "verilog",
    "vhdl",
    "assembly",
    "zig",
  ]);
  const hasAi = hasAny(["python", "jupyter notebook", "r", "julia"]);
  const hasWeb = hasAny([
    "javascript",
    "typescript",
    "html",
    "css",
    "svelte",
    "vue",
  ]);
  const hasMobile = hasAny(["swift", "kotlin", "dart"]);
  const hasBackend = hasAny(["go", "java", "c#", "ruby", "php", "elixir"]);

  if (longestStreak >= 30) return "Relentless Streak Machine";
  if (hasHardware && (hasAi || hasWeb)) return "Full-Stack Hardware & AI Architect";
  if (repoCount >= 15) return "Serial Prototype Builder";
  if (hasAi && hasWeb) return "Full-Stack AI & Web Builder";
  if (hasHardware) return "Systems & Low-Level Crafter";
  if (hasAi) return "AI & Python Alchemist";
  if (hasWeb) return "Frontend & Web Artisan";
  if (hasMobile) return "Mobile Experience Maker";
  if (hasBackend) return "Backend & Cloud Engineer";
  if (longestStreak >= 14) return "Steady Shipping Sprinter";
  if (repoCount >= 5) return "Curious Code Explorer";
  return "Stealth Mode Builder";
}

export function buildWrappedSummary(
  profile: RawProfile,
  repos: RawRepo[],
  graphqlStats: RawGraphQLUserStats | null,
  year: number,
  includesPrivateStats: boolean
): WrappedSummary {
  const joinedYear = parseIsoYear(graphqlStats?.createdAt ?? profile.created_at);
  const graphqlTotalRepos = graphqlStats?.repositories?.totalCount ?? null;
  const prevYearTotal =
    graphqlStats?.prevYearContributions?.contributionCalendar
      ?.totalContributions ?? null;

  const repoStats = analyzeRepos(repos, year, graphqlTotalRepos);
  const contribStats = analyzeContributions(
    graphqlStats?.contributionsCollection,
    prevYearTotal,
    year,
    joinedYear
  );
  const persona = assignPersona(
    repoStats.topLanguages,
    contribStats.longestStreak,
    repoStats.totalRepositories
  );

  return {
    year,
    profile: {
      username: profile.login,
      name: profile.name || profile.login,
      bio: profile.bio || "",
      avatarUrl: profile.avatar_url || "",
      htmlUrl: profile.html_url || "",
      followers: profile.followers ?? 0,
      following: profile.following ?? 0,
      publicRepos: profile.public_repos ?? repoStats.totalRepos,
      location: profile.location || "",
      company: profile.company || "",
      joinedYear,
    },
    repos: repoStats,
    contributions: contribStats,
    persona,
    includesPrivateStats,
  };
}
