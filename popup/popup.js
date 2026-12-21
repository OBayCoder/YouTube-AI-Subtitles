document.addEventListener('DOMContentLoaded', async () => {
  const els = {
    enabled: document.getElementById('enabled'),
    apiKey: document.getElementById('apiKey'),
    btnToggleKey: document.getElementById('btnToggleKey'),
    btnTestKey: document.getElementById('btnTestKey'),
    apiTestResult: document.getElementById('apiTestResult'),
    model: document.getElementById('model'),
    customModel: document.getElementById('customModel'),
    translateToZhTw: document.getElementById('translateToZhTw'),
    dualSubtitles: document.getElementById('dualSubtitles'),
    hideNativeCC: document.getElementById('hideNativeCC'),
    fontSize: document.getElementById('fontSize'),
    fontSizeVal: document.getElementById('fontSizeVal'),
    bgOpacity: document.getElementById('bgOpacity'),
    bgOpacityVal: document.getElementById('bgOpacityVal'),
    bottomOffset: document.getElementById('bottomOffset'),
    bottomOffsetVal: document.getElementById('bottomOffsetVal'),
    subtitleOffset: document.getElementById('subtitleOffset'),
    subtitleOffsetVal: document.getElementById('subtitleOffsetVal'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    btnClearCache: document.getElementById('btnClearCache'),
    savedToast: document.getElementById('savedToast')
  };

  let toastTimer = null;
  function showSaved(msg = '已儲存') {
    els.savedToast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.savedToast.textContent = '';
    }, 1500);
  }

  async function savePartial(payload) {
    await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', payload });
    showSaved();
  }

  const resp = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
  const s = resp?.settings || {};

  els.enabled.checked = Boolean(s.enabled ?? true);
  els.apiKey.value = s.apiKey || '';

  const presetModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'];
  const currentModel = s.model || 'gemini-3.5-flash-lite';
  if (presetModels.includes(currentModel)) {
    els.model.value = currentModel;
    els.customModel.style.display = 'none';
  } else {
    els.model.value = '__custom__';
    els.customModel.value = currentModel;
    els.customModel.style.display = 'block';
  }

  els.translateToZhTw.checked = Boolean(s.translateToZhTw ?? true);
  els.dualSubtitles.checked = Boolean(s.dualSubtitles ?? true);
  els.hideNativeCC.checked = Boolean(s.hideNativeCC ?? true);

  els.fontSize.value = String(s.fontSize ?? 22);
  els.fontSizeVal.textContent = `${els.fontSize.value}px`;

  const opacityPct = Math.round((s.bgOpacity ?? 0.72) * 100);
  els.bgOpacity.value = String(opacityPct);
  els.bgOpacityVal.textContent = `${opacityPct}%`;

  els.bottomOffset.value = String(s.bottomOffset ?? 56);
  els.bottomOffsetVal.textContent = `${els.bottomOffset.value}px`;

  const offsetSec = (s.subtitleOffsetMs ?? 0) / 1000;
  els.subtitleOffset.value = String(offsetSec);
  els.subtitleOffsetVal.textContent = `${offsetSec > 0 ? '+' : ''}${offsetSec.toFixed(1)}s`;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id && tab.url?.startsWith('https://www.youtube.com/')) {
      const vidStatus = await chrome.tabs.sendMessage(tab.id, { type: 'GET_VIDEO_STATUS' }).catch(() => null);
      if (vidStatus?.ok && vidStatus.videoId) {
        els.statusDot.classList.add('active');
        els.statusText.textContent = vidStatus.statusText || vidStatus.sourceLabel || `影片: ${vidStatus.videoId}`;
      } else {
        els.statusText.textContent = '請開啟任一 YouTube 影片頁面';
      }
    } else {
      els.statusText.textContent = '目前非 YouTube 分頁';
    }
  } catch {
    els.statusText.textContent = '無法讀取分頁狀態';
  }

  function getSelectedModel() {
    return els.model.value === '__custom__'
      ? els.customModel.value.trim() || 'gemini-3.5-flash-lite'
      : els.model.value;
  }

  els.enabled.addEventListener('change', () => savePartial({ enabled: els.enabled.checked }));
  els.model.addEventListener('change', () => {
    const isCustom = els.model.value === '__custom__';
    els.customModel.style.display = isCustom ? 'block' : 'none';
    if (!isCustom) {
      savePartial({ model: els.model.value });
    } else if (els.customModel.value.trim()) {
      savePartial({ model: els.customModel.value.trim() });
    }
  });

  let customModelTimer = null;
  els.customModel.addEventListener('input', () => {
    clearTimeout(customModelTimer);
    customModelTimer = setTimeout(() => {
      const val = els.customModel.value.trim();
      if (val) savePartial({ model: val });
    }, 300);
  });

  els.translateToZhTw.addEventListener('change', () =>
    savePartial({ translateToZhTw: els.translateToZhTw.checked })
  );
  els.dualSubtitles.addEventListener('change', () => savePartial({ dualSubtitles: els.dualSubtitles.checked }));
  els.hideNativeCC.addEventListener('change', () => savePartial({ hideNativeCC: els.hideNativeCC.checked }));

  let keyTimer = null;
  els.apiKey.addEventListener('input', () => {
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => {
      savePartial({ apiKey: els.apiKey.value.trim() });
    }, 300);
  });

  els.btnToggleKey.addEventListener('click', () => {
    const isHidden = els.apiKey.type === 'password';
    els.apiKey.type = isHidden ? 'text' : 'password';
    els.btnToggleKey.textContent = isHidden ? '隱藏' : '顯示';
  });

  els.btnTestKey.addEventListener('click', async () => {
    const apiKey = els.apiKey.value.trim();
    if (!apiKey) {
      els.apiTestResult.className = 'hint err';
      els.apiTestResult.textContent = '請先輸入 API Key';
      return;
    }
    await savePartial({ apiKey });
    els.btnTestKey.disabled = true;
    els.apiTestResult.className = 'hint';
    els.apiTestResult.textContent = '測試連線中...';
    const res = await chrome.runtime.sendMessage({
      type: 'TEST_API_KEY',
      apiKey,
      model: getSelectedModel()
    });
    els.btnTestKey.disabled = false;
    if (res?.ok) {
      els.apiTestResult.className = 'hint ok';
      els.apiTestResult.textContent = 'API Key 驗證成功！';
    } else {
      els.apiTestResult.className = 'hint err';
      els.apiTestResult.textContent = `驗證失敗: ${res?.error || '未知錯誤'}`;
    }
  });

  els.fontSize.addEventListener('input', () => {
    const val = Number(els.fontSize.value);
    els.fontSizeVal.textContent = `${val}px`;
    savePartial({ fontSize: val });
  });

  els.bgOpacity.addEventListener('input', () => {
    const pct = Number(els.bgOpacity.value);
    els.bgOpacityVal.textContent = `${pct}%`;
    savePartial({ bgOpacity: pct / 100 });
  });

  els.bottomOffset.addEventListener('input', () => {
    const val = Number(els.bottomOffset.value);
    els.bottomOffsetVal.textContent = `${val}px`;
    savePartial({ bottomOffset: val });
  });

  els.subtitleOffset.addEventListener('input', () => {
    const sec = Number(els.subtitleOffset.value);
    els.subtitleOffsetVal.textContent = `${sec > 0 ? '+' : ''}${sec.toFixed(1)}s`;
    savePartial({ subtitleOffsetMs: Math.round(sec * 1000) });
  });

  els.btnClearCache.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' });
    showSaved('快取已清除');
  });
});
