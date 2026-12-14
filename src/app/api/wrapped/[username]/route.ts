import { auth } from "@/auth";
import { recordRecentWrap } from "@/lib/recent-wraps";
import { GitHubFetchError, getWrappedSummary } from "@/lib/wrapped";

function parseYear(url: string): number {
  const { searchParams } = new URL(url);
  const raw = Number(searchParams.get("year") ?? "2026");
  if (Number.isInteger(raw) && raw >= 2008 && raw <= 2100) {
    return raw;
  }
  return 2026;
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const year = parseYear(request.url);

  let accessToken = extractBearerToken(request);
  if (!accessToken) {
    const session = await auth();
    if (
      session?.accessToken &&
      session.username &&
      session.username.toLowerCase() === username.toLowerCase()
    ) {
      accessToken = session.accessToken;
    }
  }

  try {
    const summary = await getWrappedSummary(username, year, { accessToken });
    if (!summary.includesPrivateStats) {
      try {
        await recordRecentWrap(summary);
      } catch {
        // Store errors must never fail the API response.
      }
    }
    return Response.json(summary, {
      status: 200,
      headers: accessToken ? { "Cache-Control": "no-store" } : undefined,
    });
  } catch (err) {
    if (err instanceof GitHubFetchError) {
      return Response.json(
        {
          error: err.message,
          rateLimitResetAt: err.rateLimitResetAt,
        },
        { status: err.statusCode }
      );
    }
    return Response.json(
      { error: "Failed to fetch wrapped summary." },
      { status: 500 }
    );
  }
}
