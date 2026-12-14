import type { WrappedSummary } from "@/lib/wrapped";

export interface RecentWrapEntry {
  username: string;
  avatarUrl: string;
  archetype: string;
  totalContributions: number | null;
  topLanguage: string | null;
  year: number;
  updatedAt: string;
}

const MAX_RECENT_WRAPS = 8;
const KV_KEY = "gh_wrapped:recent_wraps:v1";

const globalForRecentWraps = globalThis as typeof globalThis & {
  __ghWrappedRecentStore?: RecentWrapEntry[];
};

function getMemoryStore(): RecentWrapEntry[] {
  if (!globalForRecentWraps.__ghWrappedRecentStore) {
    globalForRecentWraps.__ghWrappedRecentStore = [];
  }
  return globalForRecentWraps.__ghWrappedRecentStore;
}

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL?.trim() ||
    process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token =
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    return null;
  }
  return { url: url.replace(/\/+$/, ""), token };
}

async function kvCommand<T = unknown>(command: unknown[]): Promise<T | null> {
  const config = getKvConfig();
  if (!config) {
    return null;
  }

  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as { result?: T };
    return payload.result ?? null;
  } catch {
    return null;
  }
}

function mergeRecentEntries(
  existing: RecentWrapEntry[],
  incoming: RecentWrapEntry
): RecentWrapEntry[] {
  const filtered = existing.filter(
    (item) => item.username.toLowerCase() !== incoming.username.toLowerCase()
  );
  return [incoming, ...filtered].slice(0, MAX_RECENT_WRAPS);
}

export function toRecentWrapEntry(summary: WrappedSummary): RecentWrapEntry {
  return {
    username: summary.profile.username,
    avatarUrl: summary.profile.avatarUrl,
    archetype: summary.persona,
    totalContributions: summary.contributions.available
      ? summary.contributions.totalContributions
      : null,
    topLanguage: summary.repos.topLanguages[0]?.language ?? null,
    year: summary.year,
    updatedAt: new Date().toISOString(),
  };
}

export async function getRecentWraps(): Promise<RecentWrapEntry[]> {
  const kvRaw = await kvCommand<string>(["GET", KV_KEY]);
  if (typeof kvRaw === "string" && kvRaw.trim()) {
    try {
      const parsed = JSON.parse(kvRaw) as RecentWrapEntry[];
      if (Array.isArray(parsed)) {
        const sliced = parsed.slice(0, MAX_RECENT_WRAPS);
        globalForRecentWraps.__ghWrappedRecentStore = sliced;
        return sliced;
      }
    } catch {
      // Fall back to in-memory store if KV value is malformed.
    }
  }

  return [...getMemoryStore()];
}

export async function recordRecentWrap(
  summary: WrappedSummary
): Promise<RecentWrapEntry[]> {
  if (summary.includesPrivateStats) {
    return getRecentWraps();
  }

  const entry = toRecentWrapEntry(summary);
  const current = await getRecentWraps();
  const updated = mergeRecentEntries(current, entry);

  globalForRecentWraps.__ghWrappedRecentStore = updated;
  await kvCommand(["SET", KV_KEY, JSON.stringify(updated)]);

  return updated;
}
