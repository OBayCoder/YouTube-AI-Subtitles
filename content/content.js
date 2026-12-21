(() => {
  const BRIDGE_SOURCE = 'yt-gemini-sub-bridge';
  const CONTENT_SOURCE = 'yt-gemini-sub-content';

  const TRAD_ZH_RE = /^zh-(tw|hant|hk|mo)$/i;

  let settings = {
    enabled: true,
    apiKey: '',
    model: 'gemini-3.5-flash-lite',
    translateToZhTw: true,
    dualSubtitles: true,
    fontSize: 22,
    bgOpacity: 0.72,
    bottomOffset: 56,
    subtitleOffsetMs: 0,
    hideNativeCC: true
  };

  let currentVideoId = null;
  let currentVideoTitle = '';
  let rawOriginalCues = []; // Original video captions [{ startMs, endMs, text, orig }]
  let rawSourceLang = '';
  let isNativeZhTw = false;
  let cues = []; // Currently displayed cues [{ startMs, endMs, text, orig }]
  let activeSourceLabel = '';
  let statusText = '';
  let isBusy = false;
  let runToken = 0;
  let reqCounter = 0;

  let shadowHost = null;
  let shadowRoot = null;
  let subContainerEl = null;
  let mainLineEl = null;
  let origLineEl = null;
  let statusBadgeEl = null;
  let pillToggleBtn = null;
  let pillTranslateBtn = null;
  let pillDualBtn = null;
  let pillSyncEarlyBtn = null;
  let pillSyncValBtn = null;
  let pillSyncLateBtn = null;
  let pillListBtn = null;
  let drawerEl = null;
  let drawerListEl = null;
  let nativeHideStyleEl = null;
  let lastRenderedCueIdx = -1;
  let rafId = null;

  function getVideoIdFromUrl() {
    const url = new URL(location.href);
    if (url.pathname === '/watch') {
      return url.searchParams.get('v');
    }
    const shortsMatch = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
    return shortsMatch ? shortsMatch[1] : null;
  }

  function sendBridgeRequest(type, payload) {
    return new Promise((resolve, reject) => {
      const requestId = `req_${++reqCounter}_${Date.now()}`;
      const timeout = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        reject(new Error('Bridge request timed out'));
      }, 15000);

      function onMsg(event) {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.source !== BRIDGE_SOURCE || data.requestId !== requestId) return;
        clearTimeout(timeout);
        window.removeEventListener('message', onMsg);
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data);
        }
      }

      window.addEventListener('message', onMsg);
      window.postMessage({ source: CONTENT_SOURCE, type, requestId, ...payload }, '*');
    });
  }

  function parseJson3ToCues(json) {
    const events = Array.isArray(json?.events) ? json.events : [];
    const parsed = [];
    for (const ev of events) {
      if (!Array.isArray(ev.segs) || typeof ev.tStartMs !== 'number') continue;
      const text = ev.segs
        .map((s) => s.utf8 || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text || text === '\n') continue;
      const startMs = Math.max(0, Math.round(ev.tStartMs));
      const dur = typeof ev.dDurationMs === 'number' && ev.dDurationMs > 0 ? ev.dDurationMs : 2500;
      parsed.push({
        startMs,
        endMs: startMs + Math.round(dur),
        text,
        orig: text
      });
    }
    for (let i = 0; i < parsed.length - 1; i++) {
      if (parsed[i].endMs > parsed[i + 1].startMs) {
        parsed[i].endMs = parsed[i + 1].startMs;
      }
    }
    return parsed;
  }

  function updateNativeCcVisibility() {
    const shouldHide = Boolean(settings.enabled && settings.hideNativeCC);
    if (shouldHide) {
      if (!nativeHideStyleEl) {
        nativeHideStyleEl = document.createElement('style');
        nativeHideStyleEl.id = 'yt-gemini-sub-hide-native';
        nativeHideStyleEl.textContent = '.ytp-caption-window-container { display: none !important; }';
        document.head.appendChild(nativeHideStyleEl);
      }
    } else if (nativeHideStyleEl) {
      nativeHideStyleEl.remove();
      nativeHideStyleEl = null;
    }
  }

  function applyOverlayStyles() {
    if (!subContainerEl || !mainLineEl || !origLineEl) return;
    subContainerEl.style.bottom = `${settings.bottomOffset}px`;
    subContainerEl.style.display = settings.enabled ? 'flex' : 'none';

    const bg = `rgba(10, 12, 18, ${settings.bgOpacity})`;
    mainLineEl.style.fontSize = `${settings.fontSize}px`;
    mainLineEl.style.backgroundColor = bg;

    origLineEl.style.fontSize = `${Math.max(13, Math.round(settings.fontSize * 0.72))}px`;
    origLineEl.style.backgroundColor = bg;
  }

  function updateControlsUI() {
    if (!shadowRoot) return;
    if (pillToggleBtn) {
      pillToggleBtn.textContent = settings.enabled ? '字幕: 開' : '字幕: 關';
      pillToggleBtn.classList.toggle('active', settings.enabled);
    }
    if (pillTranslateBtn) {
      if (isNativeZhTw) {
        pillTranslateBtn.style.display = 'none';
      } else {
        pillTranslateBtn.style.display = 'inline-block';
        pillTranslateBtn.textContent = settings.translateToZhTw ? '繁中翻譯: 開' : '繁中翻譯: 關';
        pillTranslateBtn.classList.toggle('active', settings.translateToZhTw);
      }
    }
    if (pillDualBtn) {
      pillDualBtn.style.display = isNativeZhTw || !settings.translateToZhTw ? 'none' : 'inline-block';
      pillDualBtn.textContent = settings.dualSubtitles ? '雙語: 開' : '雙語: 關';
      pillDualBtn.classList.toggle('active', settings.dualSubtitles);
    }
    if (pillSyncValBtn) {
      const sec = (settings.subtitleOffsetMs || 0) / 1000;
      const sign = sec > 0 ? '+' : '';
      pillSyncValBtn.textContent = sec === 0 ? '同步 0s' : `同步 ${sign}${sec.toFixed(1)}s`;
      pillSyncValBtn.classList.toggle('active', sec !== 0);
    }
    if (statusBadgeEl) {
      statusBadgeEl.textContent = statusText || activeSourceLabel || '就緒';
    }
  }

  function ensureOverlayMounted() {
    const player = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
    if (!player) return false;

    if (shadowHost && player.contains(shadowHost)) {
      return true;
    }

    if (shadowHost) {
      shadowHost.remove();
    }

    shadowHost = document.createElement('div');
    shadowHost.id = 'yt-gemini-sub-host';
    shadowHost.style.position = 'absolute';
    shadowHost.style.inset = '0';
    shadowHost.style.pointerEvents = 'none';
    shadowHost.style.zIndex = '60';

    shadowRoot = shadowHost.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans TC", "Noto Sans JP", sans-serif; }
        .sub-wrap {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          bottom: 56px;
          max-width: 86%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          text-align: center;
          pointer-events: none;
          transition: bottom 0.15s ease;
        }
        .sub-line {
          color: #ffffff;
          line-height: 1.42;
          font-weight: 600;
          padding: 4px 12px;
          border-radius: 6px;
          text-shadow: 0 1px 3px rgba(0,0,0,0.9);
          white-space: pre-wrap;
          word-break: break-word;
          display: none;
        }
        .sub-orig {
          color: #e2e8f0;
          font-weight: 500;
        }
        .pill-bar {
          position: absolute;
          top: 12px;
          right: 14px;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 5px 8px;
          border-radius: 999px;
          background: rgba(15, 18, 28, 0.8);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          pointer-events: auto;
          opacity: 0.3;
          transition: opacity 0.2s ease;
        }
        .pill-bar:hover, .pill-bar.busy {
          opacity: 1;
        }
        .status-badge {
          font-size: 11px;
          color: #cbd5e1;
          padding: 0 6px;
          max-width: 180px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pill-btn {
          appearance: none;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 11px;
          font-weight: 600;
          padding: 4px 9px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s;
        }
        .pill-btn:hover:not(:disabled) {
          background: rgba(99, 102, 241, 0.45);
          border-color: rgba(129, 140, 248, 0.7);
        }
        .pill-btn.active {
          background: rgba(79, 70, 229, 0.78);
          border-color: rgba(165, 180, 252, 0.8);
        }
        .pill-btn:disabled {
          opacity: 0.55;
          cursor: wait;
        }
        .drawer {
          position: absolute;
          top: 52px;
          right: 14px;
          width: 340px;
          max-height: 62%;
          display: none;
          flex-direction: column;
          background: rgba(15, 18, 28, 0.92);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 12px;
          color: #f8fafc;
          pointer-events: auto;
          overflow: hidden;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
        }
        .drawer.open {
          display: flex;
        }
        .drawer-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
          font-size: 13px;
          font-weight: 700;
        }
        .drawer-actions {
          display: flex;
          gap: 6px;
        }
        .drawer-list {
          overflow-y: auto;
          padding: 6px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .cue-item {
          display: flex;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 12px;
          line-height: 1.4;
          text-align: left;
          border: none;
          background: transparent;
          color: #e2e8f0;
        }
        .cue-item:hover {
          background: rgba(255, 255, 255, 0.08);
        }
        .cue-item.current {
          background: rgba(79, 70, 229, 0.35);
          color: #ffffff;
        }
        .cue-time {
          color: #94a3b8;
          font-variant-numeric: tabular-nums;
          flex-shrink: 0;
        }
        .cue-texts {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .cue-orig {
          color: #94a3b8;
          font-size: 11px;
        }
      </style>
      <div class="pill-bar" id="pillBar">
        <span class="status-badge" id="statusBadge">就緒</span>
        <button class="pill-btn" id="btnToggle">字幕: 開</button>
        <button class="pill-btn" id="btnTranslate">繁中翻譯: 開</button>
        <button class="pill-btn" id="btnDual">雙語: 開</button>
        <button class="pill-btn" id="btnSyncEarly" title="字幕提前 0.5 秒">-0.5s</button>
        <button class="pill-btn" id="btnSyncVal" title="點擊歸零">同步 0s</button>
        <button class="pill-btn" id="btnSyncLate" title="字幕延後 0.5 秒">+0.5s</button>
        <button class="pill-btn" id="btnList">字幕列表</button>
      </div>
      <div class="drawer" id="drawer">
        <div class="drawer-head">
          <span>字幕時間軸</span>
          <div class="drawer-actions">
            <button class="pill-btn" id="btnExportSrt">匯出 SRT</button>
            <button class="pill-btn" id="btnCloseDrawer">關閉</button>
          </div>
        </div>
        <div class="drawer-list" id="drawerList"></div>
      </div>
      <div class="sub-wrap" id="subWrap">
        <div class="sub-line sub-orig" id="origLine"></div>
        <div class="sub-line" id="mainLine"></div>
      </div>
    `;

    player.appendChild(shadowHost);

    subContainerEl = shadowRoot.getElementById('subWrap');
    mainLineEl = shadowRoot.getElementById('mainLine');
    origLineEl = shadowRoot.getElementById('origLine');
    statusBadgeEl = shadowRoot.getElementById('statusBadge');
    pillToggleBtn = shadowRoot.getElementById('btnToggle');
    pillTranslateBtn = shadowRoot.getElementById('btnTranslate');
    pillDualBtn = shadowRoot.getElementById('btnDual');
    pillSyncEarlyBtn = shadowRoot.getElementById('btnSyncEarly');
    pillSyncValBtn = shadowRoot.getElementById('btnSyncVal');
    pillSyncLateBtn = shadowRoot.getElementById('btnSyncLate');
    pillListBtn = shadowRoot.getElementById('btnList');
    drawerEl = shadowRoot.getElementById('drawer');
    drawerListEl = shadowRoot.getElementById('drawerList');

    pillToggleBtn.addEventListener('click', async () => {
      settings.enabled = !settings.enabled;
      await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', payload: { enabled: settings.enabled } });
      applyOverlayStyles();
      updateNativeCcVisibility();
      updateControlsUI();
    });

    pillTranslateBtn.addEventListener('click', async () => {
      if (isNativeZhTw) return;
      settings.translateToZhTw = !settings.translateToZhTw;
      await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        payload: { translateToZhTw: settings.translateToZhTw }
      });
      updateControlsUI();
      applyTranslationMode();
    });

    pillDualBtn.addEventListener('click', async () => {
      settings.dualSubtitles = !settings.dualSubtitles;
      await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        payload: { dualSubtitles: settings.dualSubtitles }
      });
      lastRenderedCueIdx = -1;
      updateControlsUI();
    });

    async function adjustSyncOffset(nextMs) {
      settings.subtitleOffsetMs = Math.max(-15000, Math.min(15000, nextMs));
      await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        payload: { subtitleOffsetMs: settings.subtitleOffsetMs }
      });
      lastRenderedCueIdx = -1;
      renderSubtitleAtCurrentTime();
      updateControlsUI();
    }

    pillSyncEarlyBtn.addEventListener('click', () => adjustSyncOffset((settings.subtitleOffsetMs || 0) - 500));
    pillSyncValBtn.addEventListener('click', () => adjustSyncOffset(0));
    pillSyncLateBtn.addEventListener('click', () => adjustSyncOffset((settings.subtitleOffsetMs || 0) + 500));

    pillListBtn.addEventListener('click', () => {
      const isOpen = drawerEl.classList.toggle('open');
      pillListBtn.classList.toggle('active', isOpen);
      if (isOpen) {
        renderDrawerList();
      }
    });

    shadowRoot.getElementById('btnCloseDrawer').addEventListener('click', () => {
      drawerEl.classList.remove('open');
      pillListBtn.classList.remove('active');
    });

    shadowRoot.getElementById('btnExportSrt').addEventListener('click', exportSrt);

    applyOverlayStyles();
    updateControlsUI();
    return true;
  }

  function formatMsToSrt(ms) {
    const totalSec = Math.floor(ms / 1000);
    const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    const millis = String(ms % 1000).padStart(3, '0');
    return `${hrs}:${mins}:${secs},${millis}`;
  }

  function formatMsShort(ms) {
    const totalSec = Math.floor(ms / 1000);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function exportSrt() {
    if (!cues.length) return;
    const srt = cues
      .map((c, idx) => `${idx + 1}\n${formatMsToSrt(c.startMs)} --> ${formatMsToSrt(c.endMs)}\n${c.text}\n`)
      .join('\n');
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(currentVideoTitle || currentVideoId || 'subtitles').replace(/[\\/:*?"<>|]/g, '_')}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderDrawerList() {
    if (!drawerListEl) return;
    drawerListEl.innerHTML = '';
    if (!cues.length) {
      const empty = document.createElement('div');
      empty.style.padding = '16px';
      empty.style.color = '#94a3b8';
      empty.style.fontSize = '12px';
      empty.textContent = isBusy ? '正在載入與翻譯字幕...' : '此影片無字幕資料';
      drawerListEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    cues.forEach((cue, idx) => {
      const btn = document.createElement('button');
      btn.className = 'cue-item';
      btn.dataset.idx = String(idx);
      if (idx === lastRenderedCueIdx) {
        btn.classList.add('current');
      }

      const timeSpan = document.createElement('span');
      timeSpan.className = 'cue-time';
      timeSpan.textContent = formatMsShort(cue.startMs);

      const textsDiv = document.createElement('div');
      textsDiv.className = 'cue-texts';

      const mainDiv = document.createElement('div');
      mainDiv.textContent = cue.text;
      textsDiv.appendChild(mainDiv);

      if (settings.dualSubtitles && !isNativeZhTw && settings.translateToZhTw && cue.orig && cue.orig !== cue.text) {
        const origDiv = document.createElement('div');
        origDiv.className = 'cue-orig';
        origDiv.textContent = cue.orig;
        textsDiv.appendChild(origDiv);
      }

      btn.appendChild(timeSpan);
      btn.appendChild(textsDiv);
      btn.addEventListener('click', () => {
        const video = document.querySelector('video');
        if (video) {
          video.currentTime = cue.startMs / 1000;
          video.play().catch(() => {});
        }
      });
      frag.appendChild(btn);
    });
    drawerListEl.appendChild(frag);
  }

  function findCueIndex(timeMs) {
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = cues[mid];
      if (timeMs < c.startMs) {
        hi = mid - 1;
      } else if (timeMs > c.endMs) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return -1;
  }

  function renderSubtitleAtCurrentTime() {
    if (!mainLineEl || !origLineEl) return;
    const video = document.querySelector('video');
    if (!video || !settings.enabled || !cues.length) {
      mainLineEl.style.display = 'none';
      origLineEl.style.display = 'none';
      return;
    }

    const timeMs = Math.round(video.currentTime * 1000) - (settings.subtitleOffsetMs || 0);
    const idx = findCueIndex(timeMs);
    if (idx === lastRenderedCueIdx) return;
    lastRenderedCueIdx = idx;

    if (idx === -1) {
      mainLineEl.style.display = 'none';
      origLineEl.style.display = 'none';
      return;
    }

    const cue = cues[idx];
    mainLineEl.textContent = cue.text;
    mainLineEl.style.display = 'block';

    if (settings.dualSubtitles && !isNativeZhTw && settings.translateToZhTw && cue.orig && cue.orig !== cue.text) {
      origLineEl.textContent = cue.orig;
      origLineEl.style.display = 'block';
    } else {
      origLineEl.style.display = 'none';
    }

    if (drawerEl?.classList.contains('open') && drawerListEl) {
      const prev = drawerListEl.querySelector('.cue-item.current');
      if (prev) prev.classList.remove('current');
      const cur = drawerListEl.querySelector(`.cue-item[data-idx="${idx}"]`);
      if (cur) {
        cur.classList.add('current');
      }
    }
  }

  function startSyncLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    const tick = () => {
      renderSubtitleAtCurrentTime();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function setBusy(busy, msg = '') {
    isBusy = busy;
    statusText = msg;
    const pillBar = shadowRoot?.getElementById('pillBar');
    if (pillBar) pillBar.classList.toggle('busy', busy);
    updateControlsUI();
  }

  function pickCaptionTrack(tracks) {
    const valid = tracks.filter((t) => t.baseUrl);
    if (!valid.length) return null;

    // 1. Prefer Traditional Chinese (manual first, then asr)
    const manualZh = valid.find((t) => TRAD_ZH_RE.test(t.languageCode) && t.kind !== 'asr');
    if (manualZh) return manualZh;
    const asrZh = valid.find((t) => TRAD_ZH_RE.test(t.languageCode));
    if (asrZh) return asrZh;

    // 2. Otherwise prefer manual track over auto-generated
    const manualOther = valid.find((t) => t.kind !== 'asr');
    if (manualOther) return manualOther;

    // 3. Fallback to first available track (e.g. auto-generated English/Japanese/Italian)
    return valid[0];
  }

  async function translateRawCuesToZhTw(token) {
    if (!rawOriginalCues.length) return;

    const cacheKey = `${currentVideoId}:zh-TW`;
    const cached = await chrome.runtime.sendMessage({ type: 'GET_CACHED_SUBTITLES', cacheKey });
    if (token !== runToken) return;
    if (cached?.ok && cached.entry?.cues?.length === rawOriginalCues.length) {
      cues = cached.entry.cues;
      activeSourceLabel = `Gemini 繁中 (原: ${rawSourceLang})`;
      setBusy(false, '');
      lastRenderedCueIdx = -1;
      renderSubtitleAtCurrentTime();
      if (drawerEl?.classList.contains('open')) renderDrawerList();
      return;
    }

    if (!settings.apiKey) {
      cues = rawOriginalCues.map((c) => ({ ...c }));
      activeSourceLabel = `原文 ${rawSourceLang} (未設 API Key)`;
      setBusy(false, '請設定 Gemini API Key 以翻譯成繁中');
      lastRenderedCueIdx = -1;
      return;
    }

    const BATCH_SIZE = 40;
    const CONCURRENCY = 3;
    const video = document.querySelector('video');
    const curMs = video ? Math.round(video.currentTime * 1000) : 0;

    const batches = [];
    for (let start = 0; start < rawOriginalCues.length; start += BATCH_SIZE) {
      batches.push(start);
    }

    const curBatchIdx = Math.max(
      0,
      batches.findIndex((start) => {
        const end = Math.min(start + BATCH_SIZE, rawOriginalCues.length) - 1;
        return rawOriginalCues[end].endMs >= curMs;
      })
    );

    const orderedStarts = [
      ...batches.slice(curBatchIdx),
      ...batches.slice(0, curBatchIdx)
    ];

    cues = rawOriginalCues.map((c) => ({ ...c, text: c.orig }));
    lastRenderedCueIdx = -1;

    let completedCues = 0;
    let queueIdx = 0;

    setBusy(true, `Gemini 翻譯中 (0/${rawOriginalCues.length})`);

    async function worker() {
      while (queueIdx < orderedStarts.length) {
        if (token !== runToken) return;
        const start = orderedStarts[queueIdx++];
        const slice = rawOriginalCues.slice(start, start + BATCH_SIZE);
        const batchInput = slice.map((c, offset) => ({ i: start + offset, t: c.orig }));

        const resp = await chrome.runtime.sendMessage({
          type: 'TRANSLATE_BATCH',
          payload: {
            videoId: currentVideoId,
            videoTitle: currentVideoTitle,
            sourceLang: rawSourceLang,
            batch: batchInput
          }
        });

        if (token !== runToken) return;
        if (!resp?.ok) {
          throw new Error(resp?.error || 'Gemini translation failed');
        }

        for (const item of resp.translations) {
          if (typeof item?.i === 'number' && cues[item.i] && typeof item.t === 'string') {
            cues[item.i].text = item.t.trim() || cues[item.i].orig;
          }
        }

        completedCues += slice.length;
        setBusy(true, `Gemini 翻譯中 (${Math.min(completedCues, rawOriginalCues.length)}/${rawOriginalCues.length})`);
        lastRenderedCueIdx = -1;
        renderSubtitleAtCurrentTime();
        if (drawerEl?.classList.contains('open')) renderDrawerList();
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, orderedStarts.length) }, () => worker());
    await Promise.all(workers);

    if (token !== runToken) return;

    activeSourceLabel = `Gemini 繁中 (原: ${rawSourceLang})`;
    setBusy(false, '');

    await chrome.runtime.sendMessage({
      type: 'SAVE_CACHED_SUBTITLES',
      cacheKey,
      payload: {
        sourceLang: rawSourceLang,
        cues
      }
    });
  }

  async function applyTranslationMode() {
    const token = ++runToken;
    if (!rawOriginalCues.length) return;

    if (isNativeZhTw || !settings.translateToZhTw) {
      cues = rawOriginalCues.map((c) => ({ ...c }));
      activeSourceLabel = isNativeZhTw ? `原生繁中 (${rawSourceLang})` : `原文字幕 (${rawSourceLang})`;
      setBusy(false, '');
      lastRenderedCueIdx = -1;
      renderSubtitleAtCurrentTime();
      if (drawerEl?.classList.contains('open')) renderDrawerList();
      return;
    }

    try {
      await translateRawCuesToZhTw(token);
    } catch (err) {
      if (token !== runToken) return;
      console.error('[YT-Gemini-Sub] translate error:', err);
      setBusy(false, `翻譯失敗: ${err?.message || err}`);
    }
  }

  async function processCurrentVideo() {
    const videoId = getVideoIdFromUrl();
    if (!videoId) return;

    const token = ++runToken;
    currentVideoId = videoId;
    rawOriginalCues = [];
    rawSourceLang = '';
    isNativeZhTw = false;
    cues = [];
    lastRenderedCueIdx = -1;
    activeSourceLabel = '';
    setBusy(true, '讀取影片字幕軌道...');

    ensureOverlayMounted();
    updateNativeCcVisibility();

    try {
      const playerData = await sendBridgeRequest('GET_PLAYER_DATA', { videoId });
      if (token !== runToken) return;

      currentVideoTitle = playerData.videoTitle || '';
      const tracks = playerData.captionTracks || [];
      const chosen = pickCaptionTrack(tracks);

      if (!chosen) {
        setBusy(false, '此影片無內建字幕');
        return;
      }

      rawSourceLang = chosen.languageCode;
      isNativeZhTw = TRAD_ZH_RE.test(rawSourceLang);

      setBusy(true, '載入字幕中...');
      const ttResp = await sendBridgeRequest('FETCH_TIMEDTEXT', {
        baseUrl: chosen.baseUrl,
        videoId,
        languageCode: chosen.languageCode
      });
      if (token !== runToken) return;

      rawOriginalCues = parseJson3ToCues(ttResp.json);
      if (!rawOriginalCues.length) {
        setBusy(false, '字幕內容為空');
        return;
      }

      await applyTranslationMode();
    } catch (err) {
      if (token !== runToken) return;
      console.error('[YT-Gemini-Sub] processCurrentVideo error:', err);
      setBusy(false, `載入失敗: ${err?.message || err}`);
    }
  }

  async function init() {
    const resp = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    if (resp?.ok && resp.settings) {
      settings = resp.settings;
    }

    startSyncLoop();

    const vid = getVideoIdFromUrl();
    if (vid) {
      processCurrentVideo();
    }

    document.addEventListener('yt-navigate-finish', () => {
      const nextVid = getVideoIdFromUrl();
      if (nextVid && nextVid !== currentVideoId) {
        processCurrentVideo();
      } else if (!nextVid) {
        currentVideoId = null;
        rawOriginalCues = [];
        cues = [];
        runToken++;
      }
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'SETTINGS_UPDATED' && message.settings) {
        const prevTranslate = settings.translateToZhTw;
        settings = message.settings;
        applyOverlayStyles();
        updateNativeCcVisibility();
        updateControlsUI();
        lastRenderedCueIdx = -1;
        if (currentVideoId && prevTranslate !== settings.translateToZhTw) {
          applyTranslationMode();
        }
        sendResponse({ ok: true });
      } else if (message?.type === 'GET_VIDEO_STATUS') {
        sendResponse({
          ok: true,
          videoId: currentVideoId,
          videoTitle: currentVideoTitle,
          sourceLabel: activeSourceLabel,
          statusText,
          isBusy,
          isNativeZhTw,
          cueCount: cues.length
        });
      }
      return false;
    });
  }

  init();
})();
