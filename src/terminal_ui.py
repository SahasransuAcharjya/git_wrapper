"""Rich-powered terminal report renderer for gh-wrapped-2026."""

from __future__ import annotations

from typing import Any, Optional

from rich import box
from rich.align import Align
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

LANGUAGE_BAR_COLORS = ("cyan", "green", "magenta", "yellow", "blue")
MAX_BAR_WIDTH = 24


def _build_header_banner(stats: dict[str, Any]) -> Panel:
    """Create the cyan header banner showing the wrapped title and username."""
    year = stats.get("year", 2026)
    profile = stats.get("profile") or {}
    username = profile.get("username") or "unknown"
    name = profile.get("name") or username

    title_text = Text()
    title_text.append(f"GITHUB WRAPPED {year}\n", style="bold bright_cyan")
    title_text.append(f"@{username}", style="bold white")
    if name and name != username:
        title_text.append(f"  ({name})", style="cyan")

    followers = profile.get("followers")
    public_repos = profile.get("public_repos")
    meta_parts: list[str] = []
    if followers is not None:
        meta_parts.append(f"{followers:,} followers")
    if public_repos is not None:
        meta_parts.append(f"{public_repos:,} public repos")
    if meta_parts:
        title_text.append("\n" + "  |  ".join(meta_parts), style="dim cyan")

    return Panel(
        Align.center(title_text),
        border_style="cyan",
        box=box.DOUBLE,
        padding=(1, 2),
    )


def _build_stat_card(label: str, value: str, subtitle: str, accent: str) -> Panel:
    """Build a single metric card panel for the summary grid."""
    body = Text(justify="center")
    body.append(f"{value}\n", style=f"bold {accent}")
    body.append(subtitle, style="dim white")

    return Panel(
        Align.center(body),
        title=f"[bold {accent}]{label}[/bold {accent}]",
        border_style=accent,
        box=box.ROUNDED,
        padding=(1, 1),
    )


def _build_summary_grid(stats: dict[str, Any]) -> Table:
    """Create the 4-column summary card grid for key yearly metrics."""
    repos = stats.get("repos") or {}
    contributions = stats.get("contributions") or {}
    contrib_available = bool(contributions.get("available", False))

    total_contributions = contributions.get("total_contributions", 0)
    longest_streak = contributions.get("longest_streak", 0)
    active_repos = repos.get("active_repo_count", 0)
    total_repos = repos.get("total_repos", 0)
    total_stars = repos.get("total_stars", 0)

    contrib_value = f"{total_contributions:,}" if contrib_available else "N/A"
    contrib_sub = (
        f"{contributions.get('active_days', 0)} active days"
        if contrib_available
        else "Needs token"
    )

    streak_unit = "day" if longest_streak == 1 else "days"
    streak_value = f"{longest_streak} {streak_unit}" if contrib_available else "N/A"
    streak_sub = "Consecutive" if contrib_available else "Needs token"

    grid = Table.grid(expand=True)
    for _ in range(4):
        grid.add_column(ratio=1)

    grid.add_row(
        _build_stat_card("Total Contributions", contrib_value, contrib_sub, "bright_cyan"),
        _build_stat_card("Longest Streak", streak_value, streak_sub, "green"),
        _build_stat_card(
            "Active Repos",
            f"{active_repos:,}",
            f"of {total_repos:,} owned",
            "magenta",
        ),
        _build_stat_card(
            "Total Stars",
            f"{total_stars:,}",
            "Owned repos",
            "yellow",
        ),
    )
    return grid


def _build_languages_table(stats: dict[str, Any]) -> Table:
    """Create a table with horizontal Unicode block bar charts for top languages."""
    repos = stats.get("repos") or {}
    top_languages: list[tuple[str, int]] = repos.get("top_languages") or []

    table = Table(
        title="Top Languages",
        title_style="bold cyan",
        box=box.ROUNDED,
        border_style="cyan",
        expand=True,
        header_style="bold white",
    )
    table.add_column("Language", style="bold white", no_wrap=True)
    table.add_column("Repos", justify="right", style="cyan", width=8)
    table.add_column("Distribution", ratio=1)

    if not top_languages:
        table.add_row("No language data", "0", Text("-", style="dim"))
        return table

    max_count = max(count for _, count in top_languages) or 1
    total_top = sum(count for _, count in top_languages) or 1

    for idx, (language, count) in enumerate(top_languages):
        color = LANGUAGE_BAR_COLORS[idx % len(LANGUAGE_BAR_COLORS)]
        bar_len = max(1, round((count / max_count) * MAX_BAR_WIDTH)) if count > 0 else 0
        pct = (count / total_top) * 100

        bar_text = Text()
        bar_text.append("█" * bar_len, style=color)
        bar_text.append(f"  {pct:.0f}%", style="dim white")

        table.add_row(language, str(count), bar_text)

    return table


def _build_highlights_panel(stats: dict[str, Any]) -> Panel:
    """Create the Year-End Highlights panel with top repo, peak day, weekday, and archetype."""
    year = stats.get("year", 2026)
    repos = stats.get("repos") or {}
    contributions = stats.get("contributions") or {}
    contrib_available = bool(contributions.get("available", False))

    top_repo = repos.get("top_repo")
    if top_repo:
        repo_lang = top_repo.get("language") or "Unknown"
        top_repo_str = (
            f"{top_repo.get('name', '')} "
            f"({top_repo.get('stars', 0):,} stars, {top_repo.get('size', 0):,} KB, {repo_lang})"
        )
    else:
        top_repo_str = "No owned repositories found"

    best_day = contributions.get("best_day")
    if best_day:
        peak_day_str = (
            f"{best_day.get('date', '')} "
            f"({best_day.get('count', 0):,} contributions)"
        )
    elif contrib_available:
        peak_day_str = "No contributions recorded"
    else:
        peak_day_str = "Unavailable (configure GITHUB_TOKEN)"

    power_weekday = contributions.get("most_productive_weekday")
    weekday_totals = contributions.get("weekday_totals") or {}
    if power_weekday:
        power_count = weekday_totals.get(power_weekday, 0)
        power_weekday_str = f"{power_weekday} ({power_count:,} total contributions)"
    elif contrib_available:
        power_weekday_str = "No contributions recorded"
    else:
        power_weekday_str = "Unavailable (configure GITHUB_TOKEN)"

    archetype = stats.get("persona") or "Stealth Mode Builder"

    details = Table.grid(padding=(0, 2), expand=True)
    details.add_column(style="bold cyan", no_wrap=True)
    details.add_column(style="white", ratio=1)

    details.add_row("Top Repo", top_repo_str)
    details.add_row("Peak Contribution Day", peak_day_str)
    details.add_row("Power Weekday", power_weekday_str)
    details.add_row(
        f"{year} Developer Archetype",
        Text(archetype, style="bold bright_magenta"),
    )

    return Panel(
        details,
        title="[bold cyan]Year-End Highlights[/bold cyan]",
        border_style="cyan",
        box=box.ROUNDED,
        padding=(1, 2),
    )


def render_terminal_wrapped(
    stats: dict[str, Any],
    console: Optional[Console] = None,
) -> None:
    """Render the styled GitHub Wrapped terminal report using Rich."""
    target_console = console or Console()
    target_console.print()
    target_console.print(_build_header_banner(stats))
    target_console.print(_build_summary_grid(stats))
    target_console.print(_build_languages_table(stats))
    target_console.print(_build_highlights_panel(stats))
    target_console.print()
