"""GitHub REST and GraphQL API client for gh-wrapped-2026."""

from __future__ import annotations

import os
from typing import Any, Optional

import requests
from dotenv import load_dotenv

load_dotenv()

CONTRIBUTIONS_QUERY = """
query ($username: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $username) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
            color
          }
        }
      }
    }
  }
}
""".strip()


class GitHubAPIError(Exception):
    """Raised when a GitHub REST or GraphQL API request fails."""

    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class GitHubClient:
    """Client for fetching user profile, repositories, and contribution data from GitHub."""

    REST_API_URL = "https://api.github.com"
    GRAPHQL_API_URL = "https://api.github.com/graphql"
    DEFAULT_TIMEOUT = 15
    PER_PAGE = 100

    def __init__(
        self,
        username: str,
        token: Optional[str] = None,
        timeout: int = DEFAULT_TIMEOUT,
    ) -> None:
        """Initialize the client for a target GitHub username and optional auth token."""
        cleaned_username = username.strip()
        if not cleaned_username:
            raise ValueError("GitHub username must be a non-empty string.")

        resolved_token = token if token is not None else os.getenv("GITHUB_TOKEN")
        cleaned_token = resolved_token.strip() if resolved_token else None

        self.username = cleaned_username
        self.token = cleaned_token or None
        self.timeout = timeout

        self.session = requests.Session()
        self.session.headers.update(
            {
                "Accept": "application/vnd.github+json",
                "User-Agent": "gh-wrapped-2026",
            }
        )
        if self.token:
            self.session.headers["Authorization"] = f"Bearer {self.token}"

    def _request(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        """Execute an HTTP request and translate API/network errors into GitHubAPIError."""
        try:
            response = self.session.request(
                method, url, timeout=self.timeout, **kwargs
            )
        except requests.RequestException as exc:
            raise GitHubAPIError(
                f"Network error communicating with GitHub API: {exc}"
            ) from exc

        if response.ok:
            return response

        status = response.status_code
        api_message = ""
        try:
            payload = response.json()
            if isinstance(payload, dict):
                api_message = str(payload.get("message", "")).strip()
        except ValueError:
            api_message = ""

        if status == 404:
            raise GitHubAPIError(
                f"GitHub user '{self.username}' was not found.", status_code=404
            )
        if status == 401:
            raise GitHubAPIError(
                "GitHub API authentication failed. Verify your GITHUB_TOKEN.",
                status_code=401,
            )
        if status in (403, 429) and (
            response.headers.get("X-RateLimit-Remaining") == "0"
            or "rate limit" in api_message.lower()
        ):
            raise GitHubAPIError(
                "GitHub API rate limit exceeded. Configure GITHUB_TOKEN or try again later.",
                status_code=status,
            )

        detail = api_message or response.reason or f"HTTP {status}"
        raise GitHubAPIError(
            f"GitHub API request failed ({status}): {detail}", status_code=status
        )

    def get_user_profile(self) -> dict[str, Any]:
        """Fetch public profile metadata for the configured user."""
        url = f"{self.REST_API_URL}/users/{self.username}"
        response = self._request("GET", url)
        return response.json()

    def get_repos(self) -> list[dict[str, Any]]:
        """Fetch all public, non-fork repositories owned by the configured user."""
        url = f"{self.REST_API_URL}/users/{self.username}/repos"
        repos: list[dict[str, Any]] = []
        page = 1

        while True:
            response = self._request(
                "GET",
                url,
                params={
                    "type": "owner",
                    "per_page": self.PER_PAGE,
                    "page": page,
                },
            )
            batch = response.json()
            if not batch:
                break

            for repo in batch:
                if not repo.get("fork", False) and not repo.get("private", False):
                    repos.append(repo)

            has_next_link = isinstance(response.links, dict) and "next" in response.links
            if has_next_link or len(batch) >= self.PER_PAGE:
                page += 1
            else:
                break

        return repos

    def get_contributions(self, year: int = 2026) -> Optional[dict[str, Any]]:
        """Fetch yearly contribution totals and calendar grid via GitHub GraphQL API.

        Returns None gracefully when no authentication token is configured.
        """
        if not self.token:
            return None

        variables = {
            "username": self.username,
            "from": f"{year}-01-01T00:00:00Z",
            "to": f"{year}-12-31T23:59:59Z",
        }
        response = self._request(
            "POST",
            self.GRAPHQL_API_URL,
            json={"query": CONTRIBUTIONS_QUERY, "variables": variables},
        )
        payload = response.json()

        errors = payload.get("errors")
        if errors:
            messages = "; ".join(
                str(err.get("message", err)) for err in errors
            )
            raise GitHubAPIError(f"GitHub GraphQL query failed: {messages}")

        user_data = (payload.get("data") or {}).get("user")
        if user_data is None:
            raise GitHubAPIError(
                f"GitHub user '{self.username}' was not found.", status_code=404
            )

        return user_data.get("contributionsCollection")
