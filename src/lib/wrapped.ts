/**
 * Internal GitHub API client and wrapped analytics helper for Next.js routes/pages.
 * Mirrors the Python analytics logic in src/github_client.py and src/analyzer.py.
 */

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
  };
  repos: {
    year: number;
    totalRepos: number;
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
  };
  persona: string;
  includesPrivateStats: boolean;
}

export interface GetWrappedOptions {
  accessToken?: string | null;
}

export class GitHubFetchError extends Error {
  statusCode: number;
  rateLimitResetAt: number | null;

  constructor(
    message: string,
    statusCode: number,
    rateLimitResetAt: number | null = null
  ) {
    super(message);
    this.name = "GitHubFetchError";
    this.statusCode = statusCode;
    this.rateLimitResetAt = rateLimitResetAt;
  }
}

interface RawProfile {
  login: string;
  name?: string | null;
  bio?: string | null;
  avatar_url?: string;
  html_url?: string;
  followers?: number;
  following?: number;
  public_repos?: number;
  location?: string | null;
  company?: string | null;
}

interface RawRepo {
  name: string;
  full_name?: string;
  description?: string | null;
  language?: string | null;
  stargazers_count?: number | null;
  forks_count?: number | null;
  size?: number | null;
  created_at?: string | null;
  pushed_at?: string | null;
  html_url?: string;
  fork?: boolean;
  private?: boolean;
}

interface RawContributionDay {
  date?: string;
  contributionCount?: number;
  weekday?: number;
}

interface RawContributionsCollection {
  totalCommitContributions?: number;
  totalPullRequestContributions?: number;
  totalIssueContributions?: number;
  contributionCalendar?: {
    totalContributions?: number;
    weeks?: Array<{
      contributionDays?: RawContributionDay[];
    }>;
  };
}

const REST_API_URL = "https://api.github.com";
const GRAPHQL_API_URL = "https://api.github.com/graphql";
const PER_PAGE = 100;
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const CONTRIBUTIONS_QUERY = `
query ($username: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $username) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
          }
        }
      }
    }
  }
}
`.trim();

function buildHeaders(token?: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "gh-wrapped-2026",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function githubFetch(
  url: string,
  options: RequestInit & { next?: { revalidate?: number } },
  username: string
): Promise<Response> {
  const response = await fetch(url, options);
  if (response.ok) {
    return response;
  }

  let apiMessage = "";
  try {
    const body = (await response.json()) as { message?: string };
    apiMessage = body?.message ?? "";
  } catch {
    apiMessage = "";
  }

  if (response.status === 404) {
    throw new GitHubFetchError(`GitHub user '${username}' was not found.`, 404);
  }
  if (response.status === 401) {
    throw new GitHubFetchError(
      "GitHub API authentication failed. Verify GITHUB_TOKEN.",
      401
    );
  }
  if (
    response.status === 403 ||
    response.status === 429 ||
    apiMessage.toLowerCase().includes("rate limit")
  ) {
    const resetHeader = response.headers.get("x-ratelimit-reset");
    const retryAfterHeader = response.headers.get("retry-after");
    let resetAtMs: number | null = null;

    if (resetHeader && /^\d+$/.test(resetHeader.trim())) {
      resetAtMs = Number(resetHeader.trim()) * 1000;
    } else if (retryAfterHeader && /^\d+$/.test(retryAfterHeader.trim())) {
      resetAtMs = Date.now() + Number(retryAfterHeader.trim()) * 1000;
    } else {
      resetAtMs = Date.now() + 60_000;
    }

    throw new GitHubFetchError(
      "GitHub API rate limit exceeded.",
      response.status,
      resetAtMs
    );
  }

  throw new GitHubFetchError(
    apiMessage || `GitHub API error (${response.status})`,
    response.status
  );
}

function buildCacheOptions(useNoStore: boolean): {
  cache?: RequestCache;
  next?: { revalidate?: number };
} {
  return useNoStore ? { cache: "no-store" } : { next: { revalidate: 3600 } };
}

async function fetchUserProfile(
  username: string,
  token?: string | null,
  useNoStore = false
): Promise<RawProfile> {
  const response = await githubFetch(
    `${REST_API_URL}/users/${encodeURIComponent(username)}`,
    {
      headers: buildHeaders(token),
      ...buildCacheOptions(useNoStore),
    },
    username
  );
  return (await response.json()) as RawProfile;
}

async function fetchPublicRepos(
  username: string,
  token?: string | null,
  useNoStore = false
): Promise<RawRepo[]> {
  const repos: RawRepo[] = [];
  let page = 1;

  while (true) {
    const url = `${REST_API_URL}/users/${encodeURIComponent(username)}/repos?type=owner&per_page=${PER_PAGE}&page=${page}`;
    const response = await githubFetch(
      url,
      {
        headers: buildHeaders(token),
        ...buildCacheOptions(useNoStore),
      },
      username
    );

    const batch = (await response.json()) as RawRepo[];
    if (!Array.isArray(batch) || batch.length === 0) {
      break;
    }

    for (const repo of batch) {
      if (!repo.fork && !repo.private) {
        repos.push(repo);
      }
    }

    const linkHeader = response.headers.get("link") ?? "";
    const hasNext = linkHeader.includes('rel="next"');
    if (hasNext || batch.length >= PER_PAGE) {
      page += 1;
    } else {
      break;
    }
  }

  return repos;
}

async function fetchContributions(
  username: string,
  year: number,
  token?: string | null,
  useNoStore = false
): Promise<RawContributionsCollection | null> {
  if (!token) {
    return null;
  }

  const response = await githubFetch(
    GRAPHQL_API_URL,
    {
      method: "POST",
      headers: {
        ...buildHeaders(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: CONTRIBUTIONS_QUERY,
        variables: {
          username,
          from: `${year}-01-01T00:00:00Z`,
          to: `${year}-12-31T23:59:59Z`,
        },
      }),
      ...buildCacheOptions(useNoStore),
    },
    username
  );

  const payload = (await response.json()) as {
    data?: { user?: { contributionsCollection?: RawContributionsCollection } | null };
    errors?: Array<{ message?: string }>;
  };

  if (payload.errors && payload.errors.length > 0) {
    throw new GitHubFetchError(
      payload.errors.map((e) => e.message ?? "GraphQL error").join("; "),
      502
    );
  }

  return payload.data?.user?.contributionsCollection ?? null;
}

function parseIsoYear(timestamp?: string | null): number | null {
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

function analyzeRepos(repos: RawRepo[], year: number) {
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

  return {
    year,
    totalRepos: owned.length,
    activeRepos,
    activeRepoCount: activeRepos.length,
    createdRepoCount: activeRepos.filter((r) => r.createdInYear).length,
    topLanguages,
    totalStars,
    topRepo,
  };
}

function analyzeContributions(contribData: RawContributionsCollection | null) {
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
  };
}

function assignPersona(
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

export async function getWrappedSummary(
  username: string,
  year = 2026,
  options?: GetWrappedOptions
): Promise<WrappedSummary> {
  const cleanedUsername = username.trim();
  if (!cleanedUsername) {
    throw new GitHubFetchError("GitHub username must be non-empty.", 400);
  }

  const userToken = options?.accessToken?.trim() || null;
  const token = userToken || process.env.GITHUB_TOKEN?.trim() || null;
  const useNoStore = Boolean(userToken);

  const [profile, repos, contribData] = await Promise.all([
    fetchUserProfile(cleanedUsername, token, useNoStore),
    fetchPublicRepos(cleanedUsername, token, useNoStore),
    fetchContributions(cleanedUsername, year, token, useNoStore),
  ]);

  const repoStats = analyzeRepos(repos, year);
  const contribStats = analyzeContributions(contribData);
  const persona = assignPersona(
    repoStats.topLanguages,
    contribStats.longestStreak,
    repoStats.totalRepos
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
    },
    repos: repoStats,
    contributions: contribStats,
    persona,
    includesPrivateStats: Boolean(userToken),
  };
}
