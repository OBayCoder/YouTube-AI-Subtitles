[繁體中文](README.md) | [English](README.en.md)

# YouTube AI Subtitles (`youtube-gemini-subtitles`)

一個適用於 **Microsoft Edge** 與 **Google Chrome** 的 Manifest V3 瀏覽器擴充功能。  
讀取 YouTube 影片既有的字幕軌道，支援多國目標語言顯示與翻譯（**繁體中文（台灣）**、**日文**、**韓文**、**簡體中文**、**英文**），並支援 **1～3 組混合 AI API 自動備援**與長片防限速節流。

## 主要特色（v2.0.0）

- **5 種目標顯示語言**：支援 **繁體中文（台灣，預設）**、**日本語**、**한국어**、**简体中文（中国）**、**English**；來源字幕與目標語言相同時直接顯示，不同且開啟 AI 翻譯時才呼叫 API。
- **來源字幕軌道切換**：預設優先順序為「目標語言一致 > 人工字幕（`manual`）> YouTube 自動產生（`asr`）」，並可在**播放器控制列**與 **Popup 設定視窗**隨時手動切換來源軌道。
- **1～3 組混用 AI API 自動備援**：
  - 支援 **Google Gemini**、**OpenAI**、**Anthropic Claude**、**Groq** 與 **自訂 OpenAI 相容端點（Ollama / OpenRouter 等）**。
  - 主力（API 1）失敗時依序自動切換至備援 API 2 / API 3，備援失效可有限次數繞回主力 1（最多 2 輪且永久錯誤不重試，防止無限迴圈）；下一部影片仍優先嘗試主力 1。
- **長片智慧節流與本地快取**：
  - 前 3 批（約 6 分鐘）立刻全速翻譯，超過 20 分鐘的長片後續批次自動節流（約 13 RPM）並支援 `429` 限速冷卻重試，大幅降低免費方案觸發每分鐘限速的機率。
  - 翻譯結果快取於本機 `chrome.storage.local`，重看或拖曳進度條不重複扣額度。
- **自訂字幕疊加層與時間微調**：
  - 雙語對照顯示、字體大小／透明度／底部距離調整
  - 字幕時間微調（`-0.5s` / `同步 0s` / `+0.5s` 快速調整，Popup 另提供 `-10s` ～ `+10s` 滑桿）
  - 字幕時間軸列表（點擊跳轉時間）與 **匯出 `.srt`**

## 安裝方式（Chrome / Edge）

### 方式 A：從 Chrome 線上應用程式商店安裝
- 安裝連結：[YouTube AI Subtitles (Chrome Web Store)](https://chromewebstore.google.com/detail/ecfeimelddimleliacnkmfipcobdgndm)（Edge 使用者開啟「允許來自其他商店的擴充功能」後亦可直接安裝）

### 方式 B：手動載入開發者版本
1. 下載或 clone 本專案資料夾。
2. 開啟擴充功能管理頁面：
   - **Edge**：`edge://extensions/`
   - **Chrome**：`chrome://extensions/`
3. 開啟 **「開發人員模式」**（Developer mode）。
4. 點擊 **「載入解壓縮」** / **「載入未封裝項目」**，選取本專案資料夾。
5. 點擊工具列上的擴充功能圖示，在「主力 1」填入您的 API Key（例如於 [Google AI Studio](https://aistudio.google.com/apikey) 免費取得 Gemini Key）並按 **「測試」** 確認連線成功。

## 專案結構

```text
youtube-gemini-subtitles/
├── manifest.json                 # Manifest V3 設定檔
├── background/
│   └── service-worker.js         # 多 AI 引擎呼叫、循環備援、設定與快取
├── content/
│   ├── page-bridge.js            # MAIN world 腳本：讀取軌道與攔截 PoToken
│   └── content.js                # Shadow DOM 自訂字幕框、控制列、節流與時間軸面板
├── popup/
│   ├── popup.html                # 擴充功能設定視窗（3 組 AI 分頁與軌道切換）
│   ├── popup.css                 # 暗色主題樣式
│   └── popup.js                  # 設定同步與各組 API 連線測試
├── icons/                        # 16x16 / 48x48 / 128x128 圖示
├── scripts/
│   └── cws_publish.py            # Chrome Web Store API v2 自動打包發布腳本
├── PRIVACY.md                    # 隱私權說明
└── LICENSE                       # MIT License
```

## 隱私說明

本擴充功能**不包含任何開發者伺服器**。您的 API Key、設定與字幕快取僅儲存在瀏覽器本機的 `chrome.storage.local`，僅在您啟用翻譯時將字幕文字直接傳送至您設定的 AI API 端點。詳見 [PRIVACY.md](PRIVACY.md)。
