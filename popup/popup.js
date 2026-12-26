const t = (key, ...subs) => {
  const msg = chrome.i18n?.getMessage?.(key, subs.map(String));
  return msg || key;
};

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const msg = t(el.dataset.i18n);
    if (msg) el.textContent = msg;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const msg = t(el.dataset.i18nPlaceholder);
    if (msg) el.placeholder = msg;
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const msg = t(el.dataset.i18nTitle);
    if (msg) el.title = msg;
  });
}

const PROVIDER_META = {
  gemini: {
    keyLabel: 'Gemini API Key',
    placeholderKey: 'keyPlaceholderGemini',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite' },
      { id: 'gemini-3.5-flash', label: 'gemini-3.5-flash' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' }
    ]
  },
  openai: {
    keyLabel: 'OpenAI API Key',
    placeholderKey: 'keyPlaceholderOpenai',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' }
    ]
  },
  anthropic: {
    keyLabel: 'Anthropic API Key',
    placeholderKey: 'keyPlaceholderAnthropic',
    models: [
      { id: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest' },
      { id: 'claude-3-7-sonnet-latest', label: 'claude-3-7-sonnet-latest' }
    ]
  },
  groq: {
    keyLabel: 'Groq API Key',
    placeholderKey: 'keyPlaceholderGroq',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile' },
      { id: 'qwen/qwen3-32b', label: 'qwen/qwen3-32b' }
    ]
  },
  custom: {
    keyLabelKey: 'keyLabelCustom',
    placeholderKey: 'keyPlaceholderCustom',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'qwen2.5:14b', label: 'qwen2.5:14b (Ollama)' }
    ]
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  applyI18n();

  const els = {
    enabled: document.getElementById('enabled'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    popupTrackWrap: document.getElementById('popupTrackWrap'),
    popupTrackSelect: document.getElementById('popupTrackSelect'),
    targetLang: document.getElementById('targetLang'),
    slotTabs: Array.from(document.querySelectorAll('.slot-tab')),
    slotDots: [
      document.getElementById('slotDot0'),
      document.getElementById('slotDot1'),
      document.getElementById('slotDot2')
    ],
    slotProvider: document.getElementById('slotProvider'),
    slotBaseUrlWrap: document.getElementById('slotBaseUrlWrap'),
    slotBaseUrl: document.getElementById('slotBaseUrl'),
    slotApiKeyLabel: document.getElementById('slotApiKeyLabel'),
    slotApiKey: document.getElementById('slotApiKey'),
    btnToggleKey: document.getElementById('btnToggleKey'),
    btnTestKey: document.getElementById('btnTestKey'),
    apiTestResult: document.getElementById('apiTestResult'),
    slotModel: document.getElementById('slotModel'),
    slotCustomModel: document.getElementById('slotCustomModel'),
    translateEnabled: document.getElementById('translateEnabled'),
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
    btnClearCache: document.getElementById('btnClearCache'),
    savedToast: document.getElementById('savedToast')
  };

  let apiSlots = [];
  let activeSlotIdx = 0;
  let activeTabId = null;
  let toastTimer = null;

  function showSaved(msg = t('savedToast')) {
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

  function updateSlotDots() {
    apiSlots.forEach((slot, idx) => {
      const ready = slot && (slot.provider === 'custom' ? Boolean((slot.baseUrl || '').trim()) : Boolean((slot.apiKey || '').trim()));
      if (els.slotDots[idx]) {
        els.slotDots[idx].classList.toggle('ready', ready);
      }
    });
  }

  function renderActiveSlot() {
    const slot = apiSlots[activeSlotIdx] || { provider: 'gemini', apiKey: '', model: 'gemini-3.5-flash-lite', baseUrl: '' };
    const provider = PROVIDER_META[slot.provider] ? slot.provider : 'gemini';
    const meta = PROVIDER_META[provider];

    els.slotTabs.forEach((btn, idx) => btn.classList.toggle('active', idx === activeSlotIdx));
    els.slotProvider.value = provider;
    els.slotBaseUrlWrap.style.display = provider === 'custom' ? 'block' : 'none';
    els.slotBaseUrl.value = slot.baseUrl || '';
    els.slotApiKeyLabel.textContent = meta.keyLabelKey ? t(meta.keyLabelKey) : meta.keyLabel;
    els.slotApiKey.placeholder = t(meta.placeholderKey);
    els.slotApiKey.value = slot.apiKey || '';
    els.slotApiKey.type = 'password';
    els.btnToggleKey.textContent = t('showBtn');
    els.apiTestResult.textContent = '';
    els.apiTestResult.className = 'hint';

    els.slotModel.innerHTML = '';
    meta.models.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      els.slotModel.appendChild(opt);
    });
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = t('customModelOption');
    els.slotModel.appendChild(customOpt);

    const presetIds = meta.models.map((m) => m.id);
    const curModel = slot.model || meta.models[0].id;
    if (presetIds.includes(curModel)) {
      els.slotModel.value = curModel;
      els.slotCustomModel.style.display = 'none';
      els.slotCustomModel.value = '';
    } else {
      els.slotModel.value = '__custom__';
      els.slotCustomModel.style.display = 'block';
      els.slotCustomModel.value = curModel;
    }

    updateSlotDots();
  }

  function getActiveSlotModel() {
    const provider = els.slotProvider.value;
    const fallback = (PROVIDER_META[provider]?.models?.[0]?.id) || 'gemini-3.5-flash-lite';
    return els.slotModel.value === '__custom__'
      ? (els.slotCustomModel.value.trim() || fallback)
      : els.slotModel.value;
  }

  async function persistCurrentSlot() {
    apiSlots[activeSlotIdx] = {
      provider: els.slotProvider.value,
      apiKey: els.slotApiKey.value.trim(),
      model: getActiveSlotModel(),
      baseUrl: els.slotBaseUrl.value.trim()
    };
    updateSlotDots();
    await savePartial({ apiSlots });
  }

  const resp = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
  const s = resp?.settings || {};

  els.enabled.checked = Boolean(s.enabled ?? true);
  els.targetLang.value = s.targetLang || 'zh-TW';
  els.translateEnabled.checked = Boolean(s.translateEnabled ?? true);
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

  apiSlots = Array.isArray(s.apiSlots) && s.apiSlots.length === 3
    ? s.apiSlots
    : [
        { provider: 'gemini', apiKey: '', model: 'gemini-3.5-flash-lite', baseUrl: '' },
        { provider: 'openai', apiKey: '', model: 'gpt-4o-mini', baseUrl: '' },
        { provider: 'groq', apiKey: '', model: 'llama-3.3-70b-versatile', baseUrl: '' }
      ];
  renderActiveSlot();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id && tab.url?.startsWith('https://www.youtube.com/')) {
      activeTabId = tab.id;
      const vidStatus = await chrome.tabs.sendMessage(tab.id, { type: 'GET_VIDEO_STATUS' }).catch(() => null);
      if (vidStatus?.ok && vidStatus.videoId) {
        els.statusDot.classList.add('active');
        els.statusText.textContent = vidStatus.statusText || vidStatus.sourceLabel || vidStatus.videoId;
        if (Array.isArray(vidStatus.tracks) && vidStatus.tracks.length > 0) {
          els.popupTrackWrap.style.display = 'block';
          els.popupTrackSelect.innerHTML = '';
          vidStatus.tracks.forEach((tr) => {
            const opt = document.createElement('option');
            opt.value = String(tr.index);
            opt.textContent = tr.label;
            if (tr.index === vidStatus.selectedTrackIndex) opt.selected = true;
            els.popupTrackSelect.appendChild(opt);
          });
        }
      } else {
        els.statusText.textContent = t('openYoutubeHint');
      }
    } else {
      els.statusText.textContent = t('notYoutubeHint');
    }
  } catch {
    els.statusText.textContent = t('tabStatusError');
  }

  els.enabled.addEventListener('change', () => savePartial({ enabled: els.enabled.checked }));
  els.targetLang.addEventListener('change', () => savePartial({ targetLang: els.targetLang.value }));
  els.translateEnabled.addEventListener('change', () => savePartial({ translateEnabled: els.translateEnabled.checked }));
  els.dualSubtitles.addEventListener('change', () => savePartial({ dualSubtitles: els.dualSubtitles.checked }));
  els.hideNativeCC.addEventListener('change', () => savePartial({ hideNativeCC: els.hideNativeCC.checked }));

  els.popupTrackSelect.addEventListener('change', async () => {
    if (!activeTabId) return;
    await chrome.tabs.sendMessage(activeTabId, {
      type: 'SELECT_TRACK',
      trackIndex: Number(els.popupTrackSelect.value)
    }).catch(() => {});
    showSaved(t('trackSwitchedToast'));
  });

  els.slotTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSlotIdx = Number(btn.dataset.slot) || 0;
      renderActiveSlot();
    });
  });

  els.slotProvider.addEventListener('change', async () => {
    const provider = els.slotProvider.value;
    const defaultModel = PROVIDER_META[provider]?.models?.[0]?.id || 'gpt-4o-mini';
    apiSlots[activeSlotIdx] = {
      ...apiSlots[activeSlotIdx],
      provider,
      model: defaultModel
    };
    renderActiveSlot();
    await savePartial({ apiSlots });
  });

  els.slotModel.addEventListener('change', () => {
    const isCustom = els.slotModel.value === '__custom__';
    els.slotCustomModel.style.display = isCustom ? 'block' : 'none';
    if (!isCustom || els.slotCustomModel.value.trim()) {
      persistCurrentSlot();
    }
  });

  let inputTimer = null;
  const debouncedPersist = () => {
    clearTimeout(inputTimer);
    inputTimer = setTimeout(() => {
      persistCurrentSlot();
    }, 300);
  };
  els.slotApiKey.addEventListener('input', debouncedPersist);
  els.slotBaseUrl.addEventListener('input', debouncedPersist);
  els.slotCustomModel.addEventListener('input', debouncedPersist);

  els.btnToggleKey.addEventListener('click', () => {
    const isHidden = els.slotApiKey.type === 'password';
    els.slotApiKey.type = isHidden ? 'text' : 'password';
    els.btnToggleKey.textContent = isHidden ? t('hideBtn') : t('showBtn');
  });

  els.btnTestKey.addEventListener('click', async () => {
    await persistCurrentSlot();
    const slot = apiSlots[activeSlotIdx];
    if (slot.provider !== 'custom' && !slot.apiKey) {
      els.apiTestResult.className = 'hint err';
      els.apiTestResult.textContent = t('enterApiKeyFirst');
      return;
    }
    els.btnTestKey.disabled = true;
    els.apiTestResult.className = 'hint';
    els.apiTestResult.textContent = t('testingConn');
    const res = await chrome.runtime.sendMessage({
      type: 'TEST_API_SLOT',
      slot
    });
    els.btnTestKey.disabled = false;
    if (res?.ok) {
      els.apiTestResult.className = 'hint ok';
      els.apiTestResult.textContent = t('testSuccess', activeSlotIdx + 1, slot.provider);
    } else {
      els.apiTestResult.className = 'hint err';
      els.apiTestResult.textContent = t('testFailed', res?.error || t('unknownError'));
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
    showSaved(t('cacheClearedToast'));
  });
});
