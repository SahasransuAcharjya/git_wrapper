"""Repository analytics and aggregation for gh-wrapped-2026."""

from __future__ import annotations

from collections import Counter
from datetime import datetime
from typing import Any, Optional


def _parse_year(timestamp: Optional[str]) -> Optional[int]:
    """Extract the calendar year from an ISO-8601 timestamp string."""
    if not timestamp or not isinstance(timestamp, str):
        return None
    normalized = timestamp.strip()
    if normalized.endswith("Z"):
        normalized = f"{normalized[:-1]}+00:00"
    try:
        return datetime.fromisoformat(normalized).year
    except ValueError:
        return None


def _summarize_repo(repo: dict[str, Any], year: int) -> dict[str, Any]:
    """Build a normalized summary dictionary for a GitHub repository."""
    created_at = repo.get("created_at")
    pushed_at = repo.get("pushed_at")
    return {
        "name": repo.get("name", ""),
        "full_name": repo.get("full_name", repo.get("name", "")),
        "description": repo.get("description") or "",
        "language": repo.get("language"),
        "stars": repo.get("stargazers_count") or 0,
        "forks": repo.get("forks_count") or 0,
        "size": repo.get("size") or 0,
        "created_at": created_at,
        "pushed_at": pushed_at,
        "html_url": repo.get("html_url", ""),
        "created_in_year": _parse_year(created_at) == year,
        "pushed_in_year": _parse_year(pushed_at) == year,
    }


def analyze_repos(repos: list[dict[str, Any]], year: int = 2026) -> dict[str, Any]:
    """Analyze owned GitHub repositories for yearly activity, languages, stars, and top repo.

    Args:
        repos: List of repository dictionaries from the GitHub REST API.
        year: Target year to evaluate repository creation and push activity.

    Returns:
        A dictionary containing aggregated repository metrics for the user.
    """
    owned_repos = [repo for repo in repos if not repo.get("fork", False)]

    active_repos: list[dict[str, Any]] = []
    language_counts: Counter[str] = Counter()
    total_stars = 0

    for repo in owned_repos:
        summary = _summarize_repo(repo, year)
        if summary["created_in_year"] or summary["pushed_in_year"]:
            active_repos.append(summary)

        language = repo.get("language")
        if isinstance(language, str) and language.strip():
            language_counts[language.strip()] += 1

        total_stars += summary["stars"]

    top_repo_raw = (
        max(
            owned_repos,
            key=lambda r: (r.get("stargazers_count") or 0, r.get("size") or 0),
        )
        if owned_repos
        else None
    )
    top_repo = _summarize_repo(top_repo_raw, year) if top_repo_raw else None

    return {
        "year": year,
        "total_repos": len(owned_repos),
        "active_repos": active_repos,
        "active_repo_count": len(active_repos),
        "created_repo_count": sum(1 for r in active_repos if r["created_in_year"]),
        "top_languages": language_counts.most_common(5),
        "total_stars": total_stars,
        "top_repo": top_repo,
    }
