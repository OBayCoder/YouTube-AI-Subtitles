# Chrome Web Store Listing — YouTube AI / Gemini Subtitles

> Last Updated: 2026-12-24

## Store Listing

**Extension Name** [REQUIRED]
- v1.0.0 ZIP: `YouTube Gemini Subtitles`
- v2.0.0 ZIP: `YouTube AI Subtitles`
*(Must match `manifest.json` `"name"`)*

**Short Description** [REQUIRED]
Display customizable YouTube bilingual subtitles and translate captions with your own AI API key.

**Detailed Description** [REQUIRED]
Watch YouTube videos in any language with clean, customizable bilingual subtitles powered by your own AI API key.

Key Features:
- Multi-language support: Display or translate captions into Traditional Chinese (Taiwan), Japanese, Korean, Simplified Chinese, or English.
- Dual subtitles: View translated subtitles alongside the original text at the same time.
- Flexible subtitle source: Automatically selects the best available caption track and lets you switch between creator-uploaded and auto-generated tracks anytime.
- Custom appearance & sync: Adjust font size, background opacity, vertical position, and subtitle timing offset (-10s to +10s) to fix out-of-sync captions.
- Interactive transcript & SRT export: Browse the full timestamped transcript, click any line to jump to that moment, or export subtitles as an .srt file.
- 1–3 AI provider failover (v2.0+): Configure a primary AI key plus optional backup providers (Gemini, OpenAI, Claude, Groq, or custom OpenAI-compatible endpoints) for uninterrupted translation.

How to Use:
1. Open the extension popup and enter your own API key (e.g., from Google AI Studio).
2. Open any YouTube video with captions.
3. Toggle AI translation, dual subtitles, source tracks, or timing sync directly from the player controls or popup.

Privacy:
Your API key, preferences, and translated subtitle cache stay locally in your browser. Subtitle text is sent directly from your browser to the AI provider you configure, with no developer-owned backend server.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Displays customizable YouTube video subtitles and translates captions into the user's chosen language using their own AI API key.

**Primary Language** [REQUIRED]
Chinese (Traditional) / English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Stores the user's API key(s), subtitle appearance settings (font size, opacity, bottom offset, sync offset), and locally cached translations so rewatching a video does not consume extra API quota. |
| `tabs` | permissions | Checks whether the active tab is a YouTube video page to show status and available caption tracks in the popup, and notifies open YouTube tabs when settings change. |
| `https://www.youtube.com/*` | host_permissions | Reads available caption tracks on YouTube watch pages and renders the custom subtitle overlay inside the video player. |
| `https://generativelanguage.googleapis.com/*` | host_permissions | Sends subtitle text batches to the user's own Google Gemini API key when AI translation is enabled. |
| `https://api.openai.com/*`, `https://api.anthropic.com/*`, `https://api.groq.com/*`, `https://openrouter.ai/*`, `http://localhost/*`, `http://127.0.0.1/*` | host_permissions (v2.0+) | Sends subtitle text batches to the user's configured primary or backup AI provider endpoint when AI translation is enabled. |

## Privacy & Data Use

**Does the extension collect user data?** Yes (Website content — YouTube caption text is read and transmitted to the user's chosen AI API endpoint for translation).

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

**Privacy Policy URL** [REQUIRED]
`https://github.com/OBayCoder/youtube-gemini-subtitles/blob/main/PRIVACY.md`

## Developer Info

- **Publisher Name**: `OBayCoder`
- **Contact Email**: `obaycoder@gmail.com`
- **Support URL**: `https://github.com/OBayCoder/youtube-gemini-subtitles/issues`
- **Homepage URL**: `https://github.com/OBayCoder/youtube-gemini-subtitles`

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial Chrome/Edge release with Gemini Traditional Chinese subtitle translation | Published |
| 2.0.0 | 2026-12-25 | Added 5 target languages, track switcher, 1–3 AI provider circular failover, and adaptive RPM pacing | Ready to Submit |
