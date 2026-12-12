# Making PWAs installable

Source: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable and https://web.dev/articles/install-criteria
Retrieved: 2026-12-12

- HTTPS, and a manifest linked with `<link rel="manifest">`.
- Chromium: `name` or `short_name`, icons 192 and 512 px, `start_url`, `display` fullscreen/standalone/minimal-ui/window-controls-overlay, `prefer_related_applications` absent or false. `id` recommended.
- A service worker is not required to install, but we use one for offline.
- Chrome also needs user engagement (a tap and about 30 s on the page) before prompting. `beforeinstallprompt` lets us show our own Install button.
- Android WebAPKs come from Chrome with Google Play services and Samsung Internet.
