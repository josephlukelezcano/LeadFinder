# SSRF prevention

Source: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
Retrieved: 2026-12-12

- Two cases: requests only to known trusted services (use an allow-list), and requests to any external domain (Check site is this case).
- For any-domain requests: validate input format, block dangerous IP ranges (private, loopback, link-local, cloud metadata) and local hostnames, and repeat the checks on every redirect.
- Network-layer controls help where available; on Workers we rely on the application-layer checks.
