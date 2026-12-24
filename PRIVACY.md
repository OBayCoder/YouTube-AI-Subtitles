# Privacy Policy — YouTube AI Subtitles

Last updated: 2026-12-25

**YouTube AI Subtitles** does not collect, store, sell, or transmit any user data to any developer-owned server.

## Data Handling

1. **API Keys & Settings**:
   - Your configured AI API keys (primary and optional backup slots), selected models, subtitle appearance preferences, and translated subtitle cache are stored **locally** in your browser via `chrome.storage.local`.
   - Each API key is sent directly from your browser extension's background service worker only to the corresponding AI provider endpoint you configured.

2. **YouTube Subtitle Text**:
   - When you enable AI translation on a YouTube video, the extension reads the video's caption track text on your active YouTube tab and sends batches of subtitle lines directly to your configured AI API endpoint for translation.
   - No browsing history, cookies, or personal identifiers are collected or logged.

3. **Permissions Used**:
   - `storage`: Persist your settings, API keys, and local subtitle translation cache.
   - `tabs`: Detect active YouTube tabs, display available caption tracks in the popup, and notify open YouTube tabs when settings change.
   - `host_permissions` (`https://www.youtube.com/*` and supported AI API domains): Read YouTube caption tracks and send translation requests directly to your chosen AI provider.
