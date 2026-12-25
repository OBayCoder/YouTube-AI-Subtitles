# Chrome Web Store Listing — YouTube AI / Gemini Subtitles

> Last Updated: 2026-12-24

## Store Listing

**Extension Name** [REQUIRED]
- v1.0.0 ZIP: `YouTube Gemini Subtitles`
- v2.0.0 ZIP: `YouTube AI Subtitles`
*(Must match `manifest.json` `"name"`)*

**Short Description** [REQUIRED]
Display customizable YouTube bilingual subtitles and translate captions with your own AI API key.

**Detailed Description (English)** [REQUIRED]
Watch YouTube videos in any language with clean, customizable bilingual subtitles powered by your own AI API key.

Key Features:
- 5 target languages: Display or translate captions into Traditional Chinese (Taiwan), Japanese, Korean, Simplified Chinese, or English. Native matching captions are shown directly without using API quota.
- Bilingual display: View translated subtitles alongside the original captions at the same time.
- Source caption track switcher: Choose between creator-uploaded and auto-generated caption tracks directly from the video player or popup.
- 1–3 AI provider failover: Set up a primary AI key plus optional backup keys (Google Gemini, OpenAI, Anthropic Claude, Groq, or custom OpenAI-compatible endpoints) for uninterrupted viewing.
- Smart pacing & local caching: Prioritizes subtitles around your current playback time and caches translations locally so rewatching never wastes quota.
- Custom appearance & timing sync: Adjust font size, background opacity, vertical position, and subtitle timing offset (-10s to +10s) to fix out-of-sync captions.
- Interactive transcript & SRT export: Browse the full timestamped transcript, click any line to jump to that moment, or export subtitles as an .srt file.

How to Use:
1. Open the extension popup and enter your own API key (e.g., a free Gemini key from Google AI Studio).
2. Open any YouTube video with captions.
3. Toggle AI translation, target language, source track, dual subtitles, or timing sync directly from the player controls or popup.

Privacy:
Your API keys, preferences, and translated subtitle cache stay locally in your browser. Subtitle text is sent directly from your browser to the AI provider you configure, with no developer-owned backend server.

**Detailed Description (繁體中文)** [OPTIONAL LOCALIZATION]
用更清晰、可自訂的雙語字幕觀看各國語言的 YouTube 影片，由您自己的 AI API Key 驅動。

主要特色：
- 支援 5 種目標語言：繁體中文（台灣，預設）、日文、韓文、簡體中文、英文；原片已有相同語言字幕時直接顯示，不消耗額度。
- 雙語對照顯示：可同時顯示翻譯字幕與原文，方便語言學習與比對。
- 來源字幕軌道切換：可於播放器或設定視窗隨時切換要翻譯哪一組來源字幕（創作者人工字幕或 YouTube 自動字幕）。
- 1～3 組 AI 自動備援：可混合設定 Google Gemini、OpenAI、Anthropic Claude、Groq 或自訂相容端點，主力失敗時自動切換備援，確保觀看不斷線。
- 長片智慧節流與本地快取：優先翻譯目前播放位置附近的字幕，並將結果快取於本機，重看或拖曳進度條不重複扣額度。
- 字幕外觀與時間同步微調：可調整字體大小、背景透明度、底部距離與時間偏移（-10 秒至 +10 秒）。
- 時間軸列表與匯出 SRT：點擊時間軸句子即可跳轉影片，並支援一鍵匯出 .srt 字幕檔。

隱私說明：
本擴充功能不含任何開發者伺服器，您的 API Key 與字幕快取僅存於瀏覽器本機，僅在啟用翻譯時直接傳送至您設定的 AI 服務端點。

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
| 2.0.0 | 2026-12-25 | Added 5 target languages, track switcher, 1–3 AI provider circular failover, and adaptive RPM pacing | Pending Review |
