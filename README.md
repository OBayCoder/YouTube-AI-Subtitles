# YouTube Gemini Subtitles

一個適用於 **Microsoft Edge** 與 **Google Chrome** 的 Manifest V3 瀏覽器擴充功能。  
讀取 YouTube 影片既有的字幕軌道，若非繁體中文，可自由切換是否透過 **Google Gemini API** 翻譯成自然流暢的**繁體中文（台灣用語）**，並以自訂 Shadow DOM 字幕框呈現。

## 主要特色

- **原生繁中優先、非繁中可選翻譯**：影片本身已有繁體中文字幕時直接顯示；若為英文、日文、義大利文、韓文等其他語言，可隨時點擊播放器右上角的 `繁中翻譯: 開 / 關` 切換。
- **極速分段平行翻譯**：優先翻譯目前播放時間點附近的段落（每批 40 句、3 條平行處理），並支援本地快取，重看或拖曳進度條免重複扣額度。
- **PoToken (`&pot=`) 相容**：自動攔截並取得 YouTube 播放器產生的即時 `pot` token，支援 JSON3 與 XML (`srv3` / `srv1`) 字幕格式。
- **自訂字幕疊加層**：
  - 雙語對照顯示（繁體中文 + 原文）
  - 字幕時間微調（播放器 `-0.5s` / `同步 0s` / `+0.5s` 快速按鈕，Popup 另提供 `-10s` ～ `+10s` 滑桿）
  - 字體大小、背景透明度、底部距離微調與隱藏 YouTube 原生字幕框
  - 字幕時間軸列表（點擊跳轉時間）與 **匯出 `.srt`**

## 安裝方式（Chrome / Edge）

1. 下載或 clone 本專案資料夾。
2. 開啟擴充功能管理頁面：
   - **Edge**：`edge://extensions/`
   - **Chrome**：`chrome://extensions/`
3. 開啟 **「開發人員模式」**。
4. 點擊 **「載入解壓縮」** / **「載入未封裝項目」**，選取本專案資料夾。
5. 點擊瀏覽器工具列上的擴充功能圖示，填入您的 **Gemini API Key**（可於 [Google AI Studio](https://aistudio.google.com/apikey) 免費取得）並按 **「測試」** 確認連線成功。

## 專案結構

```text
youtube-gemini-subtitles/
├── manifest.json                 # Manifest V3 設定檔
├── background/
│   └── service-worker.js         # Gemini API 呼叫、設定管理與本地快取
├── content/
│   ├── page-bridge.js            # MAIN world 腳本：讀取軌道與攔截 PoToken
│   └── content.js                # Shadow DOM 自訂字幕框、控制列與時間軸面板
├── popup/
│   ├── popup.html                # 擴充功能設定視窗
│   ├── popup.css                 # 暗色主題樣式
│   └── popup.js                  # 設定同步與 API Key 測試
├── icons/                        # 16x16 / 48x48 / 128x128 圖示
├── PRIVACY.md                    # 隱私權說明
└── LICENSE                       # MIT License
```

## 隱私說明

本擴充功能**不包含任何開發者伺服器**。您的 Gemini API Key 與字幕快取僅儲存在瀏覽器本機的 `chrome.storage.local`，僅在您啟用翻譯時將字幕文字直接傳送至 Google Gemini API。詳見 [PRIVACY.md](PRIVACY.md)。
