"""Self-contained Neon Noir HTML card generator for gh-wrapped-2026."""

from __future__ import annotations

import html
import json
from datetime import date, datetime
from pathlib import Path
from typing import Any


def _escape(value: Any) -> str:
    """Safely convert and HTML-escape a value."""
    return html.escape(str(value), quote=True)


def _format_card_data(stats: dict[str, Any]) -> dict[str, Any]:
    """Extract and format display strings from a wrapped summary dictionary."""
    year = stats.get("year", 2026)
    profile = stats.get("profile") or {}
    repos = stats.get("repos") or {}
    contributions = stats.get("contributions") or {}
    contrib_available = bool(contributions.get("available", False))

    username = profile.get("username") or "unknown"
    display_name = profile.get("name") or username
    persona = stats.get("persona") or "Stealth Mode Builder"

    if contrib_available:
        total_contributions = f"{contributions.get('total_contributions', 0):,}"
        streak = contributions.get("longest_streak", 0)
        streak_unit = "day" if streak == 1 else "days"
        longest_streak = f"{streak} {streak_unit}"
        peak_weekday = contributions.get("most_productive_weekday") or "None"
    else:
        total_contributions = "N/A"
        longest_streak = "N/A"
        peak_weekday = "N/A"

    active_repo_count = f"{repos.get('active_repo_count', 0):,}"
    total_repos = f"{repos.get('total_repos', 0):,}"
    total_stars = f"{repos.get('total_stars', 0):,}"

    top_languages: list[tuple[str, int]] = repos.get("top_languages") or []

    top_repo = repos.get("top_repo")
    if top_repo:
        top_repo_text = (
            f"{top_repo.get('name', '')} "
            f"({top_repo.get('stars', 0):,} ★ · {top_repo.get('size', 0):,} KB)"
        )
    else:
        top_repo_text = "No owned repositories"

    best_day = contributions.get("best_day")
    if best_day:
        peak_day_text = (
            f"{best_day.get('count', 0):,} contributions on {best_day.get('date', '')}"
        )
    elif contrib_available:
        peak_day_text = "0 contributions"
    else:
        peak_day_text = "Unavailable (no token)"

    return {
        "year": year,
        "username": username,
        "display_name": display_name,
        "persona": persona,
        "total_contributions": total_contributions,
        "longest_streak": longest_streak,
        "active_repo_count": active_repo_count,
        "total_repos": total_repos,
        "total_stars": total_stars,
        "peak_weekday": peak_weekday,
        "top_languages": top_languages,
        "top_repo_text": top_repo_text,
        "peak_day_text": peak_day_text,
    }


def render_wrapped_html(stats: dict[str, Any]) -> str:
    """Build a self-contained Neon Noir HTML card string from wrapped statistics."""
    data = _format_card_data(stats)
    year = data["year"]

    if data["top_languages"]:
        language_pills_html = "\n          ".join(
            f'<span class="lang-pill"><span class="lang-dot"></span>{_escape(lang)}'
            f'<span class="lang-count">{count}</span></span>'
            for lang, count in data["top_languages"]
        )
    else:
        language_pills_html = '<span class="lang-pill muted">No language data</span>'

    subtitle_html = ""
    if data["display_name"] and data["display_name"] != data["username"]:
        subtitle_html = f'<p class="display-name">{_escape(data["display_name"])}</p>'

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GitHub Wrapped {year} - @{_escape(data["username"])}</title>
  <style>
    :root {{
      --bg-void: #05070a;
      --bg-card: #0b1018;
      --bg-tile: #101724;
      --cyan: #00f0ff;
      --cyan-soft: rgba(0, 240, 255, 0.16);
      --cyan-border: rgba(0, 240, 255, 0.35);
      --text-main: #f1f5f9;
      --text-muted: #94a3b8;
    }}

    * {{
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }}

    body {{
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background-color: var(--bg-void);
      background-image:
        radial-gradient(circle at 18% 15%, rgba(0, 240, 255, 0.10), transparent 42%),
        radial-gradient(circle at 82% 85%, rgba(0, 140, 255, 0.08), transparent 45%);
      color: var(--text-main);
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.5;
    }}

    .wrapped-card {{
      width: 100%;
      max-width: 680px;
      background: linear-gradient(160deg, rgba(14, 20, 32, 0.96), rgba(7, 10, 16, 0.98));
      border: 1px solid var(--cyan-border);
      border-radius: 20px;
      padding: 32px;
      box-shadow:
        0 0 32px rgba(0, 240, 255, 0.14),
        0 18px 48px rgba(0, 0, 0, 0.65),
        inset 0 0 24px rgba(0, 240, 255, 0.04);
    }}

    .card-header {{
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-bottom: 24px;
      border-bottom: 1px solid rgba(0, 240, 255, 0.14);
    }}

    .eyebrow {{
      font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--cyan);
    }}

    .username {{
      font-size: clamp(1.75rem, 4vw, 2.35rem);
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--text-main);
      text-shadow: 0 0 18px rgba(0, 240, 255, 0.18);
      word-break: break-word;
    }}

    .display-name {{
      font-size: 0.98rem;
      color: var(--text-muted);
      margin-top: -4px;
    }}

    .archetype-badge {{
      display: inline-flex;
      align-items: center;
      gap: 8px;
      align-self: flex-start;
      margin-top: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      background: var(--cyan-soft);
      border: 1px solid var(--cyan);
      color: var(--cyan);
      font-size: 0.85rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      box-shadow: 0 0 14px rgba(0, 240, 255, 0.20);
    }}

    .archetype-label {{
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-main);
      opacity: 0.85;
    }}

    .stat-grid {{
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin: 24px 0;
    }}

    .stat-tile {{
      background: var(--bg-tile);
      border: 1px solid rgba(0, 240, 255, 0.18);
      border-radius: 14px;
      padding: 18px 20px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }}

    .stat-tile:hover {{
      border-color: var(--cyan);
      box-shadow: 0 0 16px rgba(0, 240, 255, 0.12);
    }}

    .stat-label {{
      font-size: 0.76rem;
      text-transform: uppercase;
      letter-spacing: 0.11em;
      color: var(--text-muted);
      margin-bottom: 6px;
    }}

    .stat-value {{
      font-size: clamp(1.35rem, 3vw, 1.85rem);
      font-weight: 800;
      color: var(--cyan);
      line-height: 1.2;
    }}

    .stat-meta {{
      font-size: 0.8rem;
      color: var(--text-muted);
      margin-top: 4px;
    }}

    .section-title {{
      font-size: 0.78rem;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: var(--text-muted);
      margin-bottom: 12px;
    }}

    .languages-section {{
      margin-bottom: 24px;
    }}

    .language-pills {{
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }}

    .lang-pill {{
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 13px;
      border-radius: 999px;
      background: rgba(16, 23, 36, 0.95);
      border: 1px solid rgba(0, 240, 255, 0.26);
      font-size: 0.86rem;
      font-weight: 600;
      color: var(--text-main);
    }}

    .lang-pill.muted {{
      color: var(--text-muted);
      border-color: rgba(148, 163, 184, 0.25);
    }}

    .lang-dot {{
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--cyan);
      box-shadow: 0 0 8px var(--cyan);
    }}

    .lang-count {{
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 0.78rem;
      color: var(--cyan);
      padding-left: 2px;
    }}

    .card-footer {{
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      padding-top: 20px;
      border-top: 1px solid rgba(0, 240, 255, 0.14);
    }}

    .footer-item {{
      display: flex;
      flex-direction: column;
      gap: 3px;
    }}

    .footer-label {{
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--text-muted);
    }}

    .footer-value {{
      font-size: 0.92rem;
      font-weight: 600;
      color: var(--text-main);
      word-break: break-word;
    }}

    .footer-value strong {{
      color: var(--cyan);
    }}

    @media (max-width: 520px) {{
      body {{
        padding: 14px;
      }}

      .wrapped-card {{
        padding: 22px 18px;
        border-radius: 16px;
      }}

      .stat-grid,
      .card-footer {{
        grid-template-columns: 1fr;
      }}
    }}
  </style>
</head>
<body>
  <main class="wrapped-card">
    <header class="card-header">
      <span class="eyebrow">GitHub Wrapped {year}</span>
      <h1 class="username">@{_escape(data["username"])}</h1>
      {subtitle_html}
      <div class="archetype-badge">
        <span class="archetype-label">{year} Archetype</span>
        <span>{_escape(data["persona"])}</span>
      </div>
    </header>

    <section class="stat-grid" aria-label="Yearly Statistics">
      <div class="stat-tile">
        <div class="stat-label">Contributions</div>
        <div class="stat-value">{_escape(data["total_contributions"])}</div>
        <div class="stat-meta">{_escape(data["total_stars"])} total stars earned</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Longest Streak</div>
        <div class="stat-value">{_escape(data["longest_streak"])}</div>
        <div class="stat-meta">Consecutive active days</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Active Repos</div>
        <div class="stat-value">{_escape(data["active_repo_count"])}</div>
        <div class="stat-meta">of {_escape(data["total_repos"])} owned repositories</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Peak Weekday</div>
        <div class="stat-value">{_escape(data["peak_weekday"])}</div>
        <div class="stat-meta">Most productive day</div>
      </div>
    </section>

    <section class="languages-section" aria-label="Top Languages">
      <h2 class="section-title">Top Languages</h2>
      <div class="language-pills">
        {language_pills_html}
      </div>
    </section>

    <footer class="card-footer">
      <div class="footer-item">
        <span class="footer-label">Top Repo</span>
        <span class="footer-value">{_escape(data["top_repo_text"])}</span>
      </div>
      <div class="footer-item">
        <span class="footer-label">Peak Day</span>
        <span class="footer-value">{_escape(data["peak_day_text"])}</span>
      </div>
    </footer>
  </main>
</body>
</html>
"""


def _write_output(output_path: str, content: str) -> str:
    """Write UTF-8 content to output_path, creating parent directories if needed."""
    target = Path(output_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return str(target)


def _json_default(value: Any) -> str:
    """Serialize date/datetime or fallback objects cleanly for JSON export."""
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return str(value)


def export_wrapped_html(
    stats: dict[str, Any],
    output_path: str = "output/wrapped_2026.html",
) -> str:
    """Export a self-contained Neon Noir HTML card and return the written file path."""
    return _write_output(output_path, render_wrapped_html(stats))


def export_wrapped_json(
    stats: dict[str, Any],
    output_path: str = "output/wrapped_2026.json",
) -> str:
    """Export the wrapped analytics dictionary as formatted JSON (indent=2)."""
    formatted = json.dumps(
        stats,
        indent=2,
        ensure_ascii=False,
        default=_json_default,
    )
    return _write_output(output_path, f"{formatted}\n")
