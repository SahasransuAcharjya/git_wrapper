"""Unit tests for src.analyzer using Python's built-in unittest module."""

from __future__ import annotations

import unittest

from src.analyzer import (
    analyze_contributions,
    analyze_repos,
    build_wrapped_summary,
)


class TestAnalyzer(unittest.TestCase):
    """Test suite for repository and contribution analytics."""

    def test_forked_repos_excluded_and_top_languages_ranked(self) -> None:
        repos = [
            {
                "name": "forked-giant",
                "fork": True,
                "language": "Haskell",
                "stargazers_count": 5000,
                "size": 90000,
                "created_at": "2026-01-05T00:00:00Z",
                "pushed_at": "2026-10-01T00:00:00Z",
            },
            {
                "name": "py-one",
                "fork": False,
                "language": "Python",
                "stargazers_count": 15,
                "size": 200,
                "created_at": "2026-02-01T00:00:00Z",
                "pushed_at": "2026-06-01T00:00:00Z",
            },
            {
                "name": "py-two",
                "fork": False,
                "language": "Python",
                "stargazers_count": 25,
                "size": 300,
                "created_at": "2024-05-01T00:00:00Z",
                "pushed_at": "2026-09-12T00:00:00Z",
            },
            {
                "name": "py-three",
                "fork": False,
                "language": "Python",
                "stargazers_count": 5,
                "size": 100,
                "created_at": "2024-01-01T00:00:00Z",
                "pushed_at": "2025-01-01T00:00:00Z",
            },
            {
                "name": "ts-one",
                "fork": False,
                "language": "TypeScript",
                "stargazers_count": 30,
                "size": 500,
                "created_at": "2025-03-01T00:00:00Z",
                "pushed_at": "2026-03-01T00:00:00Z",
            },
            {
                "name": "ts-two",
                "fork": False,
                "language": "TypeScript",
                "stargazers_count": 10,
                "size": 250,
                "created_at": "2026-04-01T00:00:00Z",
                "pushed_at": "2026-04-10T00:00:00Z",
            },
            {
                "name": "rust-cli",
                "fork": False,
                "language": "Rust",
                "stargazers_count": 30,
                "size": 900,
                "created_at": "2025-01-01T00:00:00Z",
                "pushed_at": "2025-02-01T00:00:00Z",
            },
            {
                "name": "go-svc",
                "fork": False,
                "language": "Go",
                "stargazers_count": 2,
                "size": 150,
                "created_at": "2025-01-01T00:00:00Z",
                "pushed_at": "2025-02-01T00:00:00Z",
            },
            {
                "name": "c-fw",
                "fork": False,
                "language": "C",
                "stargazers_count": 1,
                "size": 80,
                "created_at": "2025-01-01T00:00:00Z",
                "pushed_at": "2025-02-01T00:00:00Z",
            },
            {
                "name": "js-old",
                "fork": False,
                "language": "JavaScript",
                "stargazers_count": 0,
                "size": 50,
                "created_at": "2024-01-01T00:00:00Z",
                "pushed_at": "2024-02-01T00:00:00Z",
            },
            {
                "name": "notes",
                "fork": False,
                "language": None,
                "stargazers_count": 4,
                "size": 20,
                "created_at": "2026-08-01T00:00:00Z",
                "pushed_at": "2026-08-02T00:00:00Z",
            },
        ]

        result = analyze_repos(repos, year=2026)

        self.assertEqual(result["total_repos"], 10)
        self.assertEqual(result["total_stars"], 122)
        self.assertEqual(result["active_repo_count"], 5)
        self.assertEqual(
            [repo["name"] for repo in result["active_repos"]],
            ["py-one", "py-two", "ts-one", "ts-two", "notes"],
        )
        self.assertEqual(len(result["top_languages"]), 5)
        self.assertEqual(result["top_languages"][0], ("Python", 3))
        self.assertEqual(result["top_languages"][1], ("TypeScript", 2))
        self.assertNotIn("Haskell", dict(result["top_languages"]))
        self.assertEqual(result["top_repo"]["name"], "rust-cli")

    def test_longest_streak_resets_on_zero_commit_days(self) -> None:
        contrib_data = {
            "totalCommitContributions": 25,
            "totalPullRequestContributions": 2,
            "totalIssueContributions": 1,
            "contributionCalendar": {
                "totalContributions": 28,
                "weeks": [
                    {
                        "contributionDays": [
                            {"date": "2026-04-01", "contributionCount": 2, "weekday": 3},
                            {"date": "2026-04-02", "contributionCount": 3, "weekday": 4},
                            {"date": "2026-04-03", "contributionCount": 1, "weekday": 5},
                            {"date": "2026-04-04", "contributionCount": 0, "weekday": 6},
                            {"date": "2026-04-05", "contributionCount": 4, "weekday": 0},
                            {"date": "2026-04-06", "contributionCount": 2, "weekday": 1},
                            {"date": "2026-04-07", "contributionCount": 1, "weekday": 2},
                        ]
                    },
                    {
                        "contributionDays": [
                            {"date": "2026-04-08", "contributionCount": 5, "weekday": 3},
                            {"date": "2026-04-09", "contributionCount": 3, "weekday": 4},
                            {"date": "2026-04-10", "contributionCount": 0, "weekday": 5},
                            {"date": "2026-04-11", "contributionCount": 4, "weekday": 6},
                            {"date": "2026-04-12", "contributionCount": 3, "weekday": 0},
                        ]
                    },
                ],
            },
        }

        result = analyze_contributions(contrib_data)

        self.assertTrue(result["available"])
        self.assertEqual(result["total_contributions"], 28)
        self.assertEqual(result["active_days"], 10)
        self.assertEqual(result["longest_streak"], 5)

    def test_peak_contribution_date_and_favorite_weekday(self) -> None:
        # Wednesdays sum to 20 (10 + 10), while Saturday 2026-05-09 has the single peak of 15.
        contrib_data = {
            "totalCommitContributions": 30,
            "totalPullRequestContributions": 5,
            "totalIssueContributions": 2,
            "contributionCalendar": {
                "totalContributions": 37,
                "weeks": [
                    {
                        "contributionDays": [
                            {"date": "2026-05-06", "contributionCount": 10, "weekday": 3},  # Wednesday
                            {"date": "2026-05-07", "contributionCount": 1, "weekday": 4},   # Thursday
                            {"date": "2026-05-09", "contributionCount": 15, "weekday": 6},  # Saturday
                        ]
                    },
                    {
                        "contributionDays": [
                            {"date": "2026-05-13", "contributionCount": 10, "weekday": 3},  # Wednesday
                            {"date": "2026-05-14", "contributionCount": 1, "weekday": 4},   # Thursday
                        ]
                    },
                ],
            },
        }

        result = analyze_contributions(contrib_data)

        self.assertEqual(result["best_day"], {"date": "2026-05-09", "count": 15})
        self.assertEqual(result["most_productive_weekday"], "Wednesday")
        self.assertEqual(result["weekday_totals"]["Wednesday"], 20)
        self.assertEqual(result["weekday_totals"]["Saturday"], 15)

    def test_no_token_fallback_when_contrib_data_is_none(self) -> None:
        contrib_result = analyze_contributions(None)

        self.assertFalse(contrib_result["available"])
        self.assertEqual(contrib_result["total_contributions"], 0)
        self.assertEqual(contrib_result["longest_streak"], 0)
        self.assertEqual(contrib_result["active_days"], 0)
        self.assertIsNone(contrib_result["best_day"])
        self.assertIsNone(contrib_result["most_productive_weekday"])

        summary = build_wrapped_summary(
            profile={"login": "octocat", "name": "The Octocat", "followers": 50},
            repos=[
                {
                    "name": "hello-world",
                    "fork": False,
                    "language": "Python",
                    "stargazers_count": 7,
                    "size": 120,
                    "created_at": "2026-01-15T00:00:00Z",
                    "pushed_at": "2026-02-20T00:00:00Z",
                }
            ],
            contrib_data=None,
            year=2026,
        )

        self.assertEqual(summary["year"], 2026)
        self.assertEqual(summary["profile"]["username"], "octocat")
        self.assertEqual(summary["repos"]["total_stars"], 7)
        self.assertFalse(summary["contributions"]["available"])
        self.assertEqual(summary["persona"], "AI & Python Alchemist")


if __name__ == "__main__":
    unittest.main()
