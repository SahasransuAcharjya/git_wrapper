# gh-wrapped-2026

A Python CLI tool that generates a personalized **GitHub Wrapped** year-in-review summary for any GitHub user—complete with a styled Rich terminal dashboard, a self-contained Neon Noir HTML share card, and a portfolio-ready JSON export.

## Features

- **GitHub REST & GraphQL Integration**: Fetches public user profile metadata, paginates through all owned non-fork repositories, and queries the GitHub GraphQL `contributionsCollection` calendar.
- **Yearly Activity & Streak Analytics**: Computes active repositories created or pushed during the target year, total stars, top 5 programming languages, longest consecutive contribution streak, peak contribution date, most productive weekday, and a developer archetype persona.
- **Rich Terminal Dashboard**: Displays a cyan header banner, 4-column summary card grid, Unicode horizontal bar chart for top languages, and a Year-End Highlights panel.
- **Neon Noir HTML Card Export**: Generates a self-contained, responsive HTML/CSS card (`#05070a` dark theme with `#00f0ff` cyan accents) at `output/wrapped_<year>.html`.
- **Portfolio JSON Export**: Saves formatted analytics JSON (`indent=2`) at `output/wrapped_<year>.json` for embedding into personal websites.
- **Graceful Tokenless Mode**: Works without a token for public profile and repository metrics (falling back cleanly when GraphQL contribution data is unavailable).

## Installation

1. Clone or navigate to the project directory:

   ```bash
   cd git_wrap
   ```

2. (Recommended) Create and activate a virtual environment:

   ```bash
   python -m venv .venv
   # Windows PowerShell
   .venv\Scripts\Activate.ps1
   # macOS / Linux
   source .venv/bin/activate
   ```

3. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

## Configuration (`GITHUB_TOKEN`)

Public profile and repository lookups use GitHub's REST API, while the full 2026 contribution calendar (`totalCommitContributions`, `totalPullRequestContributions`, `totalIssueContributions`, streaks, peak day, and power weekday) requires the **GitHub GraphQL API**, which needs an authenticated token.

1. Copy `.env.example` to `.env`:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Create a GitHub Personal Access Token with the **`read:user`** scope (sufficient for reading public profile and contribution graph data) and add it to `.env`:

   ```env
   GITHUB_TOKEN=ghp_your_token_here
   ```

   Alternatively, export `GITHUB_TOKEN` directly in your shell environment.

## Usage

Run the CLI via `python -m src.cli`:

```bash
# Terminal report only (defaults to --year 2026)
python -m src.cli <username>

# Full report with HTML card and JSON export for 2026
python -m src.cli <username> --year 2026 --html --json

# Export only the Neon Noir HTML card for a specific year
python -m src.cli <username> --year 2025 --html
```

### CLI Arguments

| Argument | Description | Default |
| --- | --- | --- |
| `username` | Target GitHub username (positional, required) | — |
| `--year` | Calendar year to analyze | `2026` |
| `--html` | Export Neon Noir HTML card to `output/wrapped_<year>.html` | Off |
| `--json` | Export formatted analytics JSON to `output/wrapped_<year>.json` | Off |

## Running Tests

Run the unit test suite with Python's built-in `unittest` runner:

```bash
python -m unittest discover -s tests -v
```

## Project Structure

```text
git_wrap/
├── .env.example            # Template for GITHUB_TOKEN configuration
├── .gitignore              # Ignores __pycache__/, .env, .venv/, and output/
├── README.md               # Project documentation
├── requirements.txt        # requests, rich, python-dotenv
├── src/
│   ├── __init__.py
│   ├── analyzer.py         # Repo filtering, contribution streaks, weekday stats, and persona assignment
│   ├── card_generator.py   # Neon Noir HTML card and formatted JSON exporters
│   ├── cli.py              # argparse CLI entrypoint and API error handling
│   ├── github_client.py    # GitHub REST & GraphQL API client
│   └── terminal_ui.py      # Rich terminal dashboard renderer
└── tests/
    ├── __init__.py
    └── test_analyzer.py    # Unit tests for repository and contribution analytics
```
