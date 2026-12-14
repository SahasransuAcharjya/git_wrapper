"""Command-line entrypoint for gh-wrapped-2026."""

from __future__ import annotations

import argparse
from typing import Optional

import requests
from dotenv import load_dotenv
from rich.console import Console

from src.analyzer import build_wrapped_summary
from src.card_generator import export_wrapped_html, export_wrapped_json
from src.github_client import GitHubAPIError, GitHubClient
from src.terminal_ui import render_terminal_wrapped


def build_parser() -> argparse.ArgumentParser:
    """Build and return the CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="gh-wrapped-2026",
        description="Generate a GitHub Wrapped terminal report and optional HTML/JSON exports.",
    )
    parser.add_argument(
        "username",
        help="GitHub username to analyze.",
    )
    parser.add_argument(
        "--year",
        type=int,
        default=2026,
        help="Target calendar year for Wrapped stats (default: 2026).",
    )
    parser.add_argument(
        "--html",
        action="store_true",
        help="Export a self-contained Neon Noir HTML card to output/wrapped_<year>.html.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Export the Wrapped analytics summary as JSON to output/wrapped_<year>.json.",
    )
    return parser


def _format_api_error(exc: Exception, username: str) -> str:
    """Translate API and HTTP exceptions into concise user-facing error messages."""
    status_code: Optional[int] = None
    if isinstance(exc, GitHubAPIError):
        status_code = exc.status_code
    elif isinstance(exc, requests.HTTPError) and exc.response is not None:
        status_code = exc.response.status_code

    if status_code == 404:
        return (
            f"User '{username}' was not found on GitHub (404). "
            "Check the username and try again."
        )
    if status_code == 401:
        return (
            "GitHub API authentication failed (401). "
            "Verify that GITHUB_TOKEN in your environment or .env file is valid."
        )
    if status_code in (403, 429):
        return (
            f"GitHub API rate limit or access restriction hit ({status_code}). "
            "Configure a valid GITHUB_TOKEN in .env or try again later."
        )
    return str(exc) or "An unexpected error occurred while contacting GitHub."


def main(
    argv: Optional[list[str]] = None,
    console: Optional[Console] = None,
) -> int:
    """Run the gh-wrapped-2026 CLI workflow and return a process exit code."""
    load_dotenv()
    target_console = console or Console()
    args = build_parser().parse_args(argv)

    try:
        client = GitHubClient(args.username)
    except ValueError as exc:
        target_console.print(f"[bold red]Error:[/bold red] {exc}")
        return 1

    if not client.token:
        target_console.print(
            "[yellow]Note:[/yellow] GITHUB_TOKEN is not set; "
            "skipping GraphQL contribution calendar metrics."
        )

    try:
        with target_console.status(
            f"[cyan]Fetching GitHub data for @{client.username}...[/cyan]"
        ):
            profile = client.get_user_profile()
            repos = client.get_repos()
            contrib_data = client.get_contributions(year=args.year)
    except (GitHubAPIError, requests.RequestException) as exc:
        message = _format_api_error(exc, client.username)
        target_console.print(f"[bold red]Error:[/bold red] {message}")
        return 1

    stats = build_wrapped_summary(
        profile=profile,
        repos=repos,
        contrib_data=contrib_data,
        year=args.year,
    )
    render_terminal_wrapped(stats, console=target_console)

    if args.html:
        html_path = export_wrapped_html(
            stats,
            output_path=f"output/wrapped_{args.year}.html",
        )
        target_console.print(f"[bold cyan]HTML card exported:[/bold cyan] {html_path}")

    if args.json:
        json_path = export_wrapped_json(
            stats,
            output_path=f"output/wrapped_{args.year}.json",
        )
        target_console.print(f"[bold cyan]JSON summary exported:[/bold cyan] {json_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
