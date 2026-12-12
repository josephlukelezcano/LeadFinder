---
name: pwa-install-offline
description: How Lead Finder installs on iPhone and Android and works offline: manifest, icons, service worker, install hints. Use for anything about installing, offline or the service worker.
---

# PWA install and offline

Full research: `docs/03-pwa-installability.md`.

## Rules
- `manifest.webmanifest` with `name`, `short_name`, `start_url`, `scope`, `display: standalone`, `theme_color`, icons 192, 512 and a maskable 512. `apple-touch-icon` 180 px.
- Android: our Install button uses `beforeinstallprompt` (feature-detect newer install APIs first).
- iPhone: no install prompt. Show a one-time hint: Share, then Add to Home Screen.
- Service worker: precache the app shell; network-only for `/api/*`; saved leads kept in IndexedDB for offline viewing; versioned caches; "new version" reload prompt.
- Phone features: `tel:` links, directions links, geolocation with a clear fallback to the zip field.
