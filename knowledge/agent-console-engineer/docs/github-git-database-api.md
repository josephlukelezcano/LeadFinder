# GitHub contents and Git database APIs

Source: https://docs.github.com/en/rest/repos/contents and https://docs.github.com/en/rest/git
Retrieved: 2026-12-12

- Single file: `PUT /repos/{owner}/{repo}/contents/{path}` with `message`, base64 `content`, `sha` (when updating), `branch`. Parallel calls conflict; one commit per call.
- Atomic multi-file commit: get ref, get commit, `POST git/trees` with `base_tree`, `POST git/commits` with `parents`, `PATCH git/refs/heads/main` with `force: false`.
- Headers: `Authorization: Bearer`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version`, `User-Agent`.
- A fine-grained token with Contents write covers these endpoints.
