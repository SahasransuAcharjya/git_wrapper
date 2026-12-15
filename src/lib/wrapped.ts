/**
 * Orchestrates GitHub API fetching (src/lib/github.ts) and analytics computation
 * (src/lib/analytics.ts) for Next.js pages, API routes, and video rendering.
 */

import { buildWrappedSummary, type WrappedSummary } from "@/lib/analytics";
import {
  fetchGraphQLUserStats,
  fetchPublicRepos,
  fetchUserProfile,
  GitHubFetchError,
} from "@/lib/github";

export type {
  ContributionCalendarDay,
  ContributionCalendarWeek,
  LanguageCount,
  RepoSummary,
  WrappedSummary,
  YoYComparison,
} from "@/lib/analytics";
export { GitHubFetchError } from "@/lib/github";

export interface GetWrappedOptions {
  accessToken?: string | null;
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

  const [profile, repos, graphqlStats] = await Promise.all([
    fetchUserProfile(cleanedUsername, token, useNoStore),
    fetchPublicRepos(cleanedUsername, token, useNoStore),
    fetchGraphQLUserStats(cleanedUsername, year, token, useNoStore),
  ]);

  return buildWrappedSummary(
    profile,
    repos,
    graphqlStats,
    year,
    Boolean(userToken)
  );
}
