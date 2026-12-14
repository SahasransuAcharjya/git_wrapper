"""Repository and contribution analytics for gh-wrapped-2026."""

from __future__ import annotations

from collections import Counter
from datetime import date, datetime
from typing import Any, Optional

WEEKDAY_NAMES = (
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
)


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


def _parse_calendar_day(day: dict[str, Any]) -> tuple[Optional[date], str, int, Optional[str]]:
    """Parse a GraphQL contributionCalendar day into date, raw date string, count, and weekday name."""
    raw_date = day.get("date")
    date_str = raw_date.strip() if isinstance(raw_date, str) else ""
    count = day.get("contributionCount") or 0

    parsed_date: Optional[date] = None
    weekday_name: Optional[str] = None
    if date_str:
        try:
            parsed_date = date.fromisoformat(date_str)
            weekday_name = parsed_date.strftime("%A")
        except ValueError:
            parsed_date = None

    if weekday_name is None:
        weekday_idx = day.get("weekday")
        if isinstance(weekday_idx, int) and 0 <= weekday_idx < len(WEEKDAY_NAMES):
            weekday_name = WEEKDAY_NAMES[weekday_idx]

    return parsed_date, date_str, count, weekday_name


def analyze_contributions(contrib_data: Optional[dict[str, Any]]) -> dict[str, Any]:
    """Analyze GitHub GraphQL contribution data and calendar days.

    Args:
        contrib_data: Dictionary returned by `GitHubClient.get_contributions`, or None.

    Returns:
        Aggregated contribution totals, streak length, peak day, and weekday breakdown.
    """
    weekday_totals: dict[str, int] = {name: 0 for name in WEEKDAY_NAMES}
    if contrib_data is None:
        return {
            "available": False,
            "total_contributions": 0,
            "commits": 0,
            "pull_requests": 0,
            "issues": 0,
            "active_days": 0,
            "longest_streak": 0,
            "best_day": None,
            "most_productive_weekday": None,
            "weekday_totals": weekday_totals,
            "calendar_weeks": [],
        }

    calendar = contrib_data.get("contributionCalendar") or {}
    weeks = calendar.get("weeks") or []

    parsed_days = [
        _parse_calendar_day(day)
        for week in weeks
        for day in (week.get("contributionDays") or [])
    ]
    parsed_days.sort(key=lambda item: (item[0] is None, item[0] or date.min))

    total_from_days = 0
    active_days = 0
    current_streak = 0
    longest_streak = 0
    prev_active_date: Optional[date] = None
    best_day: Optional[dict[str, Any]] = None

    for parsed_date, date_str, count, weekday_name in parsed_days:
        total_from_days += count
        if weekday_name is not None:
            weekday_totals[weekday_name] += count

        if count > 0:
            active_days += 1
            if best_day is None or count > best_day["count"]:
                best_day = {"date": date_str, "count": count}

            if parsed_date is not None:
                if prev_active_date is None:
                    current_streak = 1
                else:
                    delta = (parsed_date - prev_active_date).days
                    if delta == 1:
                        current_streak += 1
                    elif delta > 1:
                        current_streak = 1
                prev_active_date = parsed_date
            else:
                current_streak += 1

            longest_streak = max(longest_streak, current_streak)
        elif parsed_date is not None:
            current_streak = 0
            prev_active_date = None

    total_contributions = (
        total_from_days
        if parsed_days
        else (calendar.get("totalContributions") or 0)
    )

    most_productive_weekday: Optional[str] = None
    if any(count > 0 for count in weekday_totals.values()):
        most_productive_weekday = max(
            WEEKDAY_NAMES, key=lambda name: weekday_totals[name]
        )

    return {
        "available": True,
        "total_contributions": total_contributions,
        "commits": contrib_data.get("totalCommitContributions") or 0,
        "pull_requests": contrib_data.get("totalPullRequestContributions") or 0,
        "issues": contrib_data.get("totalIssueContributions") or 0,
        "active_days": active_days,
        "longest_streak": longest_streak,
        "best_day": best_day,
        "most_productive_weekday": most_productive_weekday,
        "weekday_totals": weekday_totals,
        "calendar_weeks": weeks,
    }


def _assign_persona(
    top_languages: list[tuple[str, int]],
    longest_streak: int = 0,
    repo_count: int = 0,
) -> str:
    """Classify the developer into a wrapped archetype based on languages, streak, and repo count."""
    langs = {lang.lower() for lang, _ in top_languages}

    hardware_langs = {"c", "c++", "rust", "arduino", "verilog", "vhdl", "assembly", "zig"}
    ai_langs = {"python", "jupyter notebook", "r", "julia"}
    web_langs = {"javascript", "typescript", "html", "css", "svelte", "vue"}
    mobile_langs = {"swift", "kotlin", "dart"}
    backend_langs = {"go", "java", "c#", "ruby", "php", "elixir"}

    has_hardware = bool(langs & hardware_langs)
    has_ai = bool(langs & ai_langs)
    has_web = bool(langs & web_langs)
    has_mobile = bool(langs & mobile_langs)
    has_backend = bool(langs & backend_langs)

    if longest_streak >= 30:
        return "Relentless Streak Machine"
    if has_hardware and (has_ai or has_web):
        return "Full-Stack Hardware & AI Architect"
    if repo_count >= 15:
        return "Serial Prototype Builder"
    if has_ai and has_web:
        return "Full-Stack AI & Web Builder"
    if has_hardware:
        return "Systems & Low-Level Crafter"
    if has_ai:
        return "AI & Python Alchemist"
    if has_web:
        return "Frontend & Web Artisan"
    if has_mobile:
        return "Mobile Experience Maker"
    if has_backend:
        return "Backend & Cloud Engineer"
    if longest_streak >= 14:
        return "Steady Shipping Sprinter"
    if repo_count >= 5:
        return "Curious Code Explorer"
    return "Stealth Mode Builder"


def build_wrapped_summary(
    profile: dict[str, Any],
    repos: list[dict[str, Any]],
    contrib_data: Optional[dict[str, Any]],
    year: int = 2026,
) -> dict[str, Any]:
    """Combine user profile, repository stats, contribution stats, and persona into one summary."""
    repo_stats = analyze_repos(repos, year=year)
    contrib_stats = analyze_contributions(contrib_data)
    persona = _assign_persona(
        top_languages=repo_stats["top_languages"],
        longest_streak=contrib_stats["longest_streak"],
        repo_count=repo_stats["total_repos"],
    )

    profile_summary = {
        "username": profile.get("login", ""),
        "name": profile.get("name") or profile.get("login", ""),
        "bio": profile.get("bio") or "",
        "avatar_url": profile.get("avatar_url", ""),
        "html_url": profile.get("html_url", ""),
        "followers": profile.get("followers") or 0,
        "following": profile.get("following") or 0,
        "public_repos": profile.get("public_repos") or repo_stats["total_repos"],
        "location": profile.get("location") or "",
        "company": profile.get("company") or "",
    }

    return {
        "year": year,
        "profile": profile_summary,
        "repos": repo_stats,
        "contributions": contrib_stats,
        "persona": persona,
    }
