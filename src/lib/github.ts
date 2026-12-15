/**
 * GitHub REST and GraphQL API client for Next.js server routes and pages.
 */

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

export interface RawProfile {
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
  created_at?: string | null;
}

export interface RawRepo {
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

export interface RawContributionDay {
  date?: string;
  contributionCount?: number;
  weekday?: number;
}

export interface RawContributionsCollection {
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

export interface RawGraphQLUserStats {
  createdAt?: string | null;
  repositories?: {
    totalCount?: number;
  } | null;
  contributionsCollection?: RawContributionsCollection | null;
  prevYearContributions?: {
    contributionCalendar?: {
      totalContributions?: number;
    } | null;
  } | null;
}

const REST_API_URL = "https://api.github.com";
const GRAPHQL_API_URL = "https://api.github.com/graphql";
const PER_PAGE = 100;

const WRAPPED_GRAPHQL_QUERY = `
query (
  $username: String!
  $from: DateTime!
  $to: DateTime!
  $prevFrom: DateTime!
  $prevTo: DateTime!
) {
  user(login: $username) {
    createdAt
    repositories(ownerAffiliations: OWNER, isFork: false) {
      totalCount
    }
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
    prevYearContributions: contributionsCollection(from: $prevFrom, to: $prevTo) {
      contributionCalendar {
        totalContributions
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

function buildCacheOptions(useNoStore: boolean): {
  cache?: RequestCache;
  next?: { revalidate?: number };
} {
  return useNoStore ? { cache: "no-store" } : { next: { revalidate: 3600 } };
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

export async function fetchUserProfile(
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

export async function fetchPublicRepos(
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

export async function fetchGraphQLUserStats(
  username: string,
  year: number,
  token?: string | null,
  useNoStore = false
): Promise<RawGraphQLUserStats | null> {
  if (!token) {
    return null;
  }

  const prevYear = year - 1;
  const response = await githubFetch(
    GRAPHQL_API_URL,
    {
      method: "POST",
      headers: {
        ...buildHeaders(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: WRAPPED_GRAPHQL_QUERY,
        variables: {
          username,
          from: `${year}-01-01T00:00:00Z`,
          to: `${year}-12-31T23:59:59Z`,
          prevFrom: `${prevYear}-01-01T00:00:00Z`,
          prevTo: `${prevYear}-12-31T23:59:59Z`,
        },
      }),
      ...buildCacheOptions(useNoStore),
    },
    username
  );

  const payload = (await response.json()) as {
    data?: { user?: RawGraphQLUserStats | null };
    errors?: Array<{ message?: string }>;
  };

  if (payload.errors && payload.errors.length > 0) {
    throw new GitHubFetchError(
      payload.errors.map((e) => e.message ?? "GraphQL error").join("; "),
      502
    );
  }

  return payload.data?.user ?? null;
}
