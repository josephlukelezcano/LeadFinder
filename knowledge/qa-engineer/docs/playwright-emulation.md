# Playwright device emulation

Source: https://playwright.dev/docs/emulation
Retrieved: 2026-12-12

- `devices[...]` descriptors set user agent, screen size, viewport, `isMobile` and touch.
- Per-test or config options: `viewport`, `locale`, `timezoneId`, `permissions` (e.g. geolocation), `geolocation`, `offline`, `javaScriptEnabled`, `colorScheme`, `reducedMotion`.
- `context.setOffline(true)` emulates offline mode for service worker tests.
