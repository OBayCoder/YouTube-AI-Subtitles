const TARGET_LANG_INSTRUCTIONS = {
  'zh-TW': 'Traditional Chinese (繁體中文，台灣常用詞彙與語氣). NEVER output Simplified Chinese characters.',
  ja: 'natural, idiomatic Japanese (日本語) suitable for video subtitles.',
  ko: 'natural, idiomatic Korean (한국어) suitable for video subtitles.',
  'zh-CN': 'Simplified Chinese (简体中文，中国大陆常用词汇与表达). NEVER output Traditional Chinese characters.',
  en: 'natural, concise, idiomatic English suitable for video subtitles.'
};

const DEFAULT_SLOTS = [
  { provider: 'gemini', apiKey: '', model: 'gemini-3.5-flash-lite', baseUrl: '' },
  { provider: 'openai', apiKey: '', model: 'gpt-4o-mini', baseUrl: '' },
  { provider: 'groq', apiKey: '', model: 'llama-3.3-70b-versatile', baseUrl: '' }
];

const DEFAULT_SETTINGS = {
  enabled: true,
  targetLang: 'zh-TW', // 'zh-TW' | 'ja' | 'ko' | 'zh-CN' | 'en'
  translateEnabled: true,
  dualSubtitles: true,
  fontSize: 22,
  bgOpacity: 0.72,
  bottomOffset: 56,
  subtitleOffsetMs: 0,
  hideNativeCC: true,
  apiSlots: DEFAULT_SLOTS
};

const MAX_CACHE_ENTRIES = 50;
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function normalizeSlot(slot, fallback) {
  const merged = { ...fallback, ...(slot || {}) };
  if (merged.model === 'gemini-2.5-flash-lite') {
    merged.model = 'gemini-3.5-flash-lite';
  }
  return merged;
}

async function getSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  const merged = { ...DEFAULT_SETTINGS, ...settings };

  // Migrate v1.0.0 single apiKey/model/translateToZhTw seamlessly
  if (!Array.isArray(settings.apiSlots) || settings.apiSlots.length === 0) {
    const slot0 = {
      provider: 'gemini',
      apiKey: settings.apiKey || '',
      model: settings.model === 'gemini-2.5-flash-lite'
        ? 'gemini-3.5-flash-lite'
        : (settings.model || 'gemini-3.5-flash-lite'),
      baseUrl: ''
    };
    merged.apiSlots = [
      slot0,
      { ...DEFAULT_SLOTS[1] },
      { ...DEFAULT_SLOTS[2] }
    ];
  } else {
    merged.apiSlots = [
      normalizeSlot(settings.apiSlots[0], DEFAULT_SLOTS[0]),
      normalizeSlot(settings.apiSlots[1], DEFAULT_SLOTS[1]),
      normalizeSlot(settings.apiSlots[2], DEFAULT_SLOTS[2])
    ];
  }

  if (settings.translateEnabled === undefined && typeof settings.translateToZhTw === 'boolean') {
    merged.translateEnabled = settings.translateToZhTw;
  }
  if (!TARGET_LANG_INSTRUCTIONS[merged.targetLang]) {
    merged.targetLang = 'zh-TW';
  }

  return merged;
}

async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  if (Array.isArray(partial?.apiSlots)) {
    next.apiSlots = [
      normalizeSlot(partial.apiSlots[0], DEFAULT_SLOTS[0]),
      normalizeSlot(partial.apiSlots[1], DEFAULT_SLOTS[1]),
      normalizeSlot(partial.apiSlots[2], DEFAULT_SLOTS[2])
    ];
  }
  await chrome.storage.local.set({ settings: next });
  return next;
}

function extractJsonArray(text) {
  const trimmed = (text || '').trim();
  const stripped = trimmed.startsWith('```')
    ? trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    : trimmed;

  try {
    const parsed = JSON.parse(stripped);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.translations)) return parsed.translations;
    if (Array.isArray(parsed?.items)) return parsed.items;
  } catch {
    // Try extracting the first JSON array substring if wrapped in prose
    const start = stripped.indexOf('[');
    const end = stripped.lastIndexOf(']');
    if (start !== -1 && end > start) {
      const sliced = JSON.parse(stripped.slice(start, end + 1));
      if (Array.isArray(sliced)) return sliced;
    }
  }
  throw new Error('Unexpected AI response format (expected JSON array)');
}

async function callGeminiSlot(slot, systemPrompt, userPrompt, maxTokens = null) {
  const model = slot.model || 'gemini-3.5-flash-lite';
  const generationConfig = {
    temperature: 0.2,
    responseMimeType: 'application/json'
  };
  if (maxTokens) {
    generationConfig.maxOutputTokens = maxTokens;
    delete generationConfig.responseMimeType;
  }
  if (!String(model).includes('pro')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const sendReq = async (cfg) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': slot.apiKey
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: cfg
      })
    });

  let response = await sendReq(generationConfig);
  if (!response.ok && generationConfig.thinkingConfig) {
    const { thinkingConfig: _removed, ...fallbackCfg } = generationConfig;
    response = await sendReq(fallbackCfg);
  }

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `Gemini HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini');
  return text;
}

async function callOpenAiCompatibleSlot(slot, systemPrompt, userPrompt, maxTokens = null) {
  let endpoint = 'https://api.openai.com/v1/chat/completions';
  let defaultModel = 'gpt-4o-mini';

  if (slot.provider === 'groq') {
    endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    defaultModel = 'llama-3.3-70b-versatile';
  } else if (slot.provider === 'custom') {
    const base = (slot.baseUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new Error('Missing Custom Base URL');
    endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    defaultModel = slot.model || 'gpt-4o-mini';
  }

  const headers = { 'Content-Type': 'application/json' };
  if (slot.apiKey) {
    headers.Authorization = `Bearer ${slot.apiKey}`;
  }

  const body = {
    model: slot.model || defaultModel,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };
  if (maxTokens) {
    body.max_tokens = maxTokens;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `${slot.provider} HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Empty response from ${slot.provider}`);
  return text;
}

async function callAnthropicSlot(slot, systemPrompt, userPrompt, maxTokens = 4096) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': slot.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: slot.model || 'claude-3-5-haiku-latest',
      max_tokens: maxTokens,
      temperature: 0.2,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }]
    })
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `Anthropic HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.content?.[0]?.text;
  if (!text) throw new Error('Empty response from Anthropic');
  return text;
}

async function invokeSlot(slot, systemPrompt, userPrompt, maxTokens = null) {
  if (!slot) throw new Error('Invalid API slot');
  if (slot.provider !== 'custom' && !slot.apiKey) {
    throw new Error('MISSING_API_KEY');
  }

  switch (slot.provider) {
    case 'gemini':
      return callGeminiSlot(slot, systemPrompt, userPrompt, maxTokens);
    case 'anthropic':
      return callAnthropicSlot(slot, systemPrompt, userPrompt, maxTokens || 4096);
    case 'openai':
    case 'groq':
    case 'custom':
      return callOpenAiCompatibleSlot(slot, systemPrompt, userPrompt, maxTokens);
    default:
      throw new Error(`Unsupported provider: ${slot.provider}`);
  }
}

function isSlotConfigured(slot) {
  if (!slot) return false;
  if (slot.provider === 'custom') return Boolean((slot.baseUrl || '').trim());
  return Boolean((slot.apiKey || '').trim());
}

async function handleTranslateBatch({ sourceLang, targetLang, batch, videoTitle, preferredSlotIndex = 0 }) {
  const settings = await getSettings();
  const targetInstruction = TARGET_LANG_INSTRUCTIONS[targetLang] || TARGET_LANG_INSTRUCTIONS['zh-TW'];

  const systemPrompt = [
    `You are a professional video subtitle translator.`,
    `Translate each subtitle line into ${targetInstruction}`,
    `Keep each line concise and readable as a subtitle. Preserve proper nouns and context across lines.`,
    `Return ONLY a valid JSON array of objects with the exact same "i" index and translated text "t": [{"i": 0, "t": "..."}]`
  ].join('\n');

  const userPrompt = [
    videoTitle ? `Video title: "${videoTitle}"` : '',
    sourceLang ? `Source language: ${sourceLang}` : '',
    `Input lines:`,
    JSON.stringify(batch)
  ]
    .filter(Boolean)
    .join('\n');

  const slots = settings.apiSlots || [];
  const startIdx = Math.max(0, Math.min(slots.length - 1, preferredSlotIndex || 0));

  // Build circular slot order starting from startIdx so the last backup wraps back to Slot 1
  const circularIndices = [];
  for (let offset = 0; offset < slots.length; offset++) {
    const idx = (startIdx + offset) % slots.length;
    if (isSlotConfigured(slots[idx])) {
      circularIndices.push(idx);
    }
  }

  if (!circularIndices.length) {
    throw new Error('MISSING_API_KEY');
  }

  // Hard cap: at most 2 passes (2nd pass only runs after a 6s cooldown if a 429 rate-limit occurred)
  const MAX_PASSES = 2;
  let errors = [];

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    errors = [];
    let sawRateLimit = false;

    for (const idx of circularIndices) {
      const slot = slots[idx];
      try {
        const rawText = await invokeSlot(slot, systemPrompt, userPrompt);
        const translations = extractJsonArray(rawText);
        return {
          translations,
          usedSlotIndex: idx,
          usedProvider: slot.provider,
          usedModel: slot.model
        };
      } catch (err) {
        const msg = err?.message || String(err);
        if (/429|rate.?limit|quota|resource.?exhausted/i.test(msg)) {
          sawRateLimit = true;
        }
        console.warn(`[YT-AI-Sub] Slot ${idx + 1} (${slot.provider}) failed (pass ${pass + 1}):`, msg);
        errors.push(`API ${idx + 1} (${slot.provider}): ${msg}`);
      }
    }

    // Only do a single cooldown + 2nd pass if at least one slot hit a transient rate limit
    if (sawRateLimit && pass === 0) {
      console.warn('[YT-AI-Sub] All configured slots hit errors (with 429); cooling down 6s before final wrap-around pass...');
      await new Promise((r) => setTimeout(r, 6000));
      continue;
    }
    break;
  }

  throw new Error(errors.join(' | '));
}

async function testApiSlot(slot) {
  await invokeSlot(slot, 'You are a connection tester.', 'Reply with OK', 16);
  return true;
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
          const res = await handleTranslateBatch(message.payload);
          sendResponse({ ok: true, ...res });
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
        case 'TEST_API_SLOT': {
          await testApiSlot(message.slot);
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
