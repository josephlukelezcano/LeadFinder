# iPhone and iPad home screen web apps

Source: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ and MDN installability guide
Retrieved: 2026-12-12

- iOS/iPadOS 16.4+: Add to Home Screen from the Share menu in Safari, Chrome, Edge, Firefox and Orion.
- With `display: standalone` (or fullscreen) the site opens as a web app whichever browser added it.
- No install prompt event on iOS: show our own one-time hint.
- `apple-touch-icon` is still used for the icon. Home-screen apps can receive Web Push (not needed for v1).
