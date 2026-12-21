# Privacy Policy — YouTube Gemini Subtitles

Last updated: 2026-12-21

**YouTube Gemini Subtitles** does not collect, store, sell, or transmit any user data to any developer-owned server.

## Data Handling

1. **Gemini API Key & Settings**:
   - Your Gemini API Key, selected model, subtitle appearance preferences, and translated subtitle cache are stored **locally** in your browser via `chrome.storage.local`.
   - Your API Key is sent directly from your browser extension's background service worker to Google's Gemini API (`https://generativelanguage.googleapis.com`) using the `x-goog-api-key` header.

2. **YouTube Subtitle Text**:
   - When you enable Traditional Chinese translation on a YouTube video, the extension reads the video's caption track text on your active YouTube tab and sends batches of subtitle lines directly to Google's Gemini API for translation.
   - No browsing history, cookies, or personal identifiers are collected or logged.

3. **Permissions Used**:
   - `storage`: Persist your settings, API Key, and local subtitle translation cache.
   - `tabs`: Detect active YouTube tabs and notify open YouTube tabs when settings change.
   - `host_permissions` (`https://www.youtube.com/*`, `https://generativelanguage.googleapis.com/*`): Read YouTube caption tracks and send translation requests to the Gemini API.
