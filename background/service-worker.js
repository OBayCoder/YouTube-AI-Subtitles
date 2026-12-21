const DEFAULT_SETTINGS = {
  enabled: true,
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  translateToZhTw: true, // User toggle: translate non-zh-TW captions to Traditional Chinese via Gemini
  dualSubtitles: true,   // Show translated zh-TW + original subtitle
  fontSize: 22,
  bgOpacity: 0.72,
  bottomOffset: 56,
  subtitleOffsetMs: 0,
  hideNativeCC: true
};

const MAX_CACHE_ENTRIES = 50;
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function getSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  if (merged.model === 'gemini-2.5-flash-lite') {
    merged.model = 'gemini-3.5-flash-lite';
  }
  return merged;
}

async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ settings: next });
  return next;
}

function stripJsonFences(text) {
  const trimmed = (text || '').trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

async function callGemini({ apiKey, model, contents, temperature = 0.2 }) {
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }

  const generationConfig = {
    temperature,
    responseMimeType: 'application/json'
  };
  if (!String(model).includes('pro')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const sendReq = async (cfg) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents,
        generationConfig: cfg
      })
    });

  let response = await sendReq(generationConfig);
  if (!response.ok && generationConfig.thinkingConfig) {
    const { thinkingConfig: _removed, ...fallbackCfg } = generationConfig;
    response = await sendReq(fallbackCfg);
  }

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) {
        errMsg = errJson.error.message;
      }
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return JSON.parse(stripJsonFences(text));
}

async function handleTranslateBatch({ sourceLang, batch, videoTitle }) {
  const settings = await getSettings();
  const prompt = [
    `You are a professional video subtitle translator.`,
    videoTitle ? `Video title: "${videoTitle}"` : '',
    sourceLang ? `Source language: ${sourceLang}` : '',
    `Translate each subtitle line into natural, idiomatic Traditional Chinese (繁體中文，台灣常用詞彙與語氣). NEVER output Simplified Chinese.`,
    `Keep each line concise and readable as a subtitle. Preserve proper nouns and context across lines.`,
    `Return ONLY a JSON array of objects with the exact same "i" index and translated text "t": [{"i": 0, "t": "..."}]`,
    `Input lines:`,
    JSON.stringify(batch)
  ]
    .filter(Boolean)
    .join('\n');

  const result = await callGemini({
    apiKey: settings.apiKey,
    model: settings.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.2
  });

  if (!Array.isArray(result)) {
    throw new Error('Unexpected Gemini response format (expected array)');
  }
  return result;
}

async function getCachedSubtitles(cacheKey) {
  const { subtitleCache = {} } = await chrome.storage.local.get('subtitleCache');
  return subtitleCache[cacheKey] || null;
}

async function saveCachedSubtitles(cacheKey, payload) {
  const { subtitleCache = {} } = await chrome.storage.local.get('subtitleCache');
  subtitleCache[cacheKey] = {
    ...payload,
    updatedAt: Date.now()
  };

  const keys = Object.keys(subtitleCache);
  if (keys.length > MAX_CACHE_ENTRIES) {
    keys.sort((a, b) => (subtitleCache[a].updatedAt || 0) - (subtitleCache[b].updatedAt || 0));
    for (const k of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
      delete subtitleCache[k];
    }
  }

  await chrome.storage.local.set({ subtitleCache });
}

async function testApiKey(apiKey, model) {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model || DEFAULT_SETTINGS.model)}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
      generationConfig: { maxOutputTokens: 8 }
    })
  });
  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `HTTP ${response.status}`);
  }
  return true;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'GET_SETTINGS': {
          const settings = await getSettings();
          sendResponse({ ok: true, settings });
          break;
        }
        case 'SAVE_SETTINGS': {
          const settings = await saveSettings(message.payload || {});
          const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
          for (const tab of tabs) {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings }).catch(() => {});
            }
          }
          sendResponse({ ok: true, settings });
          break;
        }
        case 'TRANSLATE_BATCH': {
          const translations = await handleTranslateBatch(message.payload);
          sendResponse({ ok: true, translations });
          break;
        }
        case 'GET_CACHED_SUBTITLES': {
          const entry = await getCachedSubtitles(message.cacheKey);
          sendResponse({ ok: true, entry });
          break;
        }
        case 'SAVE_CACHED_SUBTITLES': {
          await saveCachedSubtitles(message.cacheKey, message.payload);
          sendResponse({ ok: true });
          break;
        }
        case 'CLEAR_CACHE': {
          await chrome.storage.local.remove('subtitleCache');
          sendResponse({ ok: true });
          break;
        }
        case 'TEST_API_KEY': {
          await testApiKey(message.apiKey, message.model);
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: `Unknown message type: ${message?.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});
