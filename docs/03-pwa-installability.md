# 3. PWA: installable on iPhone and Android

Goal: users can add Lead Finder to their home screen and it opens full-screen like an app, on both iPhone and Android, with saved leads viewable offline.

Main sources: MDN "Making PWAs installable" (<https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable>), web.dev install criteria (<https://web.dev/articles/install-criteria>), WebKit's iOS 16.4 post (<https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>).

## Requirements (all browsers)

1. **HTTPS.** Cloudflare serves `*.workers.dev` and custom domains over HTTPS. `localhost` also counts as secure for development.
2. **Web app manifest**, linked from every page:
   ```html
   <link rel="manifest" href="/manifest.webmanifest">
   ```
3. A **service worker** is not required for installability in current Chromium, per MDN, but we want one for offline support and a faster app shell.

## Manifest (proposal)

`public/manifest.webmanifest`:

```json
{
  "id": "/",
  "name": "Lead Finder",
  "short_name": "Leads",
  "description": "Find local businesses that need a website.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0b5cff",
  "orientation": "portrait",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screenshots/results.png", "sizes": "1080x1920", "type": "image/png", "form_factor": "narrow", "label": "Nearby leads sorted by opportunity" }
  ]
}
```

What the docs say about these fields:

- Chromium browsers need `name` or `short_name`, icons of **192 px and 512 px**, `start_url`, and `display` (or `display_override`) set to one of `fullscreen`, `standalone`, `minimal-ui` or `window-controls-overlay`. `prefer_related_applications` must be absent or `false`.
- `id` is recommended so the installed app keeps its identity if `start_url` changes.
- `description` and `screenshots` make Chrome on Android show a richer install dialog.
- WebKit: if `display` is `standalone` or `fullscreen`, a site added to the home screen opens as a web app (no browser UI), whichever iOS browser added it. Set `scope` so links inside the app stay in it.
- iOS still uses `apple-touch-icon` for the home-screen icon:
  ```html
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">
  <meta name="theme-color" content="#0b5cff">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ```

## Installing on Android

- Chrome shows an install prompt once the criteria above are met **and** its engagement heuristics are satisfied (web.dev: the user has clicked/tapped the page at least once and spent at least 30 seconds on it, at some point).
- Chrome with Google Play services, and Samsung Internet, install a **WebAPK** (a real Android app entry). Other browsers add a shortcut.
- We can offer our own **Install** button:
  - Listen for `beforeinstallprompt`, call `event.preventDefault()`, keep the event, and call `event.prompt()` when the user taps our button.
  - MDN also documents newer install APIs (`Navigator.install()` and an `<install>` element). Feature-detect them and fall back to `beforeinstallprompt`. Never assume either exists.
- Hide the button once `appinstalled` fires or when `matchMedia('(display-mode: standalone)').matches`.

## Installing on iPhone and iPad

- iOS/iPadOS 16.4+ can add a web app to the home screen from the **Share** menu in Safari, and also in Chrome, Edge, Firefox and Orion (MDN, WebKit).
- **There is no install prompt event on iOS.** Show a one-time, dismissible hint on iOS when not already standalone: "Install: tap Share, then Add to Home Screen". Detect standalone with `navigator.standalone === true` (iOS) or the `display-mode` media query.
- Home-screen web apps on iOS 16.4+ can receive Web Push (not needed for v1, noted for later).
- iOS keeps home-screen apps' storage separate from Safari's, so the user will sign in again inside the installed app.

## Service worker (proposal)

`public/sw.js`, registered from the app:

```js
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" });
```

Caching strategy:

| Request | Strategy | Why |
|---|---|---|
| App shell (HTML, JS, CSS, icons, manifest) | Precache at install, stale-while-revalidate | Fast start, works offline |
| `GET /api/search`, `/api/geocode` | Network only (the Worker already caches) | Avoid stale business lists; respects upstream caching rules in one place |
| `POST /api/check` | Network only | Long-running, must be fresh |
| Saved leads | Keep the last fetched list in IndexedDB | View and call saved leads offline |
| `/api/agents/*`, `/api/proposals/*` | Network only, never cached | Admin data; nothing sensitive in the SW cache |

- Version the cache name (`leadfinder-v{build}`) and delete old caches in `activate`.
- Static assets are served by Cloudflare's asset layer. Make sure `sw.js` and `index.html` are not cached for long by browsers (short `Cache-Control`), so updates reach users. Fingerprinted JS/CSS (e.g. `app.3f9a1c.js`) can be cached long-term.
- Show "New version available, tap to reload" when a new service worker is waiting. This matters here because agents ship changes often.

## Phone-specific features

- **Call**: render phone numbers as `<a href="tel:+15125551234">` (normalize to E.164 where possible).
- **Directions**: link to a maps URL with lat/lon (e.g. `https://www.openstreetmap.org/?mlat=..&mlon=..`, or a `geo:` URI on Android).
- **Use my location**: `navigator.geolocation.getCurrentPosition` needs HTTPS and a user gesture-friendly prompt; handle denial with a clear message and fall back to the zip field.
- **Share a lead**: Web Share API (`navigator.share`) where available, copy-to-clipboard otherwise.

## Checklist for the PWA agent

- [ ] Manifest linked and valid (Chrome DevTools > Application > Manifest shows no errors).
- [ ] 192, 512 and maskable icons; 180 px apple-touch-icon.
- [ ] Installs on Android Chrome (prompt or our button) and opens standalone.
- [ ] Adds to home screen on iOS Safari and opens standalone; iOS hint shown once.
- [ ] Offline: app shell loads, saved leads visible, search shows a friendly "You're offline".
- [ ] Update flow tested: deploy a change, installed app picks it up.
- [ ] Lighthouse run against our own site shows no installability problems.
