[繁體中文](README.md) | [English](README.en.md)

# YouTube AI Subtitles (`youtube-gemini-subtitles`)

A Manifest V3 browser extension for **Google Chrome** and **Microsoft Edge** that replaces YouTube's built-in subtitle display with a clean, customizable bilingual overlay, powered by your own AI API key(s).

## Key Features (v2.0.0)

- **5 Target Languages**: Supports **Traditional Chinese (Taiwan, default)**, **Japanese**, **Korean**, **Simplified Chinese**, and **English**. Native matching captions are displayed directly without using API quota; other languages are translated by AI when enabled.
- **Source Caption Track Switcher**: Automatically prioritizes matching target language > creator-uploaded (`manual`) > YouTube auto-generated (`asr`) tracks, and lets you switch source tracks anytime from both the **video player controls** and the **extension popup**.
- **1–3 AI Provider Failover**:
  - Mix and match **Google Gemini**, **OpenAI**, **Anthropic Claude**, **Groq**, or **Custom OpenAI-compatible endpoints** (e.g., Ollama, OpenRouter).
  - Automatically fails over from Primary 1 to Backup 2 / Backup 3 on errors, with bounded circular wrap-around back to Primary 1 (capped at 2 passes to prevent infinite loops). Every new video starts from Primary 1.
- **Adaptive Rate Pacing & Local Caching**:
  - Translates the first 3 batches (~6 minutes around your current playback position) immediately at full speed, then paces remaining batches on long videos (~13 RPM) with `429` cooldown retry to avoid free-tier rate limits.
  - Caches translations locally in `chrome.storage.local` so rewatching or seeking does not reuse API quota.
- **Customizable Overlay & Timing Sync**:
  - Bilingual display (translated + original), adjustable font size, background opacity, and bottom offset.
  - Real-time subtitle sync offset (`-0.5s` / `0s` / `+0.5s` quick buttons on the player, plus `-10s` to `+10s` slider in the popup).
  - Interactive timestamped transcript drawer (click any line to seek) and **`.srt` export**.

## Installation (Chrome / Edge)

### Option A: Chrome Web Store
- Install from [Chrome Web Store](https://chromewebstore.google.com/detail/ecfeimelddimleliacnkmfipcobdgndm) (Edge users can also install directly from the Chrome Web Store).

### Option B: Load Unpacked (Developer Mode)
1. Download or clone this repository.
2. Open the extensions page:
   - **Chrome**: `chrome://extensions/`
   - **Edge**: `edge://extensions/`
3. Enable **Developer mode**.
4. Click **Load unpacked** and select this project folder.
5. Click the extension icon in your toolbar, enter your API key under **Slot 1** (e.g., a free Gemini key from [Google AI Studio](https://aistudio.google.com/apikey)), and click **Test** to verify.

## Project Structure

```text
youtube-gemini-subtitles/
├── manifest.json                 # Manifest V3 configuration
├── background/
│   └── service-worker.js         # Multi-provider AI calls, circular failover, settings & cache
├── content/
│   ├── page-bridge.js            # MAIN world script: caption track & PoToken capture
│   └── content.js                # Shadow DOM subtitle overlay, controls, pacing & transcript
├── popup/
│   ├── popup.html                # Settings popup (3-slot AI tabs & track selector)
│   ├── popup.css                 # Dark theme styles
│   └── popup.js                  # Settings sync & per-slot connection tester
├── icons/                        # 16x16 / 48x48 / 128x128 icons
├── scripts/
│   └── cws_publish.py            # Chrome Web Store API v2 packaging & publish script
├── PRIVACY.md                    # Privacy policy
└── LICENSE                       # MIT License
```

## Privacy

This extension has **no developer-owned backend server**. Your API keys, preferences, and translated subtitle cache are stored locally in `chrome.storage.local`. Subtitle text is sent directly from your browser to the AI provider endpoint you configure. See [PRIVACY.md](PRIVACY.md) for details.
