(() => {
  const BRIDGE_SOURCE = 'yt-gemini-sub-bridge';
  const CONTENT_SOURCE = 'yt-gemini-sub-content';

  // Store captured timedtext responses and pot tokens per videoId
  const capturedTimedtext = new Map(); // key: `${videoId}:${lang}` -> json
  const capturedPot = new Map(); // key: videoId -> pot string
  const timedtextWaiters = []; // [{ videoId, resolve }]

  function parseXmlTimedtextToJson3(xmlText) {
    try {
      const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
      const events = [];
      // Format 1: srv3 (<p t="1234" d="2500">text</p>)
      const pNodes = doc.querySelectorAll('p');
      if (pNodes.length) {
        pNodes.forEach((p) => {
          const t = Number(p.getAttribute('t'));
          const d = Number(p.getAttribute('d') || 2500);
          const txt = (p.textContent || '').replace(/\s+/g, ' ').trim();
          if (!Number.isNaN(t) && txt) {
            events.push({ tStartMs: t, dDurationMs: d, segs: [{ utf8: txt }] });
          }
        });
        return events.length ? { events } : null;
      }
      // Format 2: srv1 (<text start="1.23" dur="2.5">text</text>)
      const textNodes = doc.querySelectorAll('text');
      if (textNodes.length) {
        textNodes.forEach((node) => {
          const start = Number(node.getAttribute('start'));
          const dur = Number(node.getAttribute('dur') || 2.5);
          const txt = (node.textContent || '').replace(/\s+/g, ' ').trim();
          if (!Number.isNaN(start) && txt) {
            events.push({
              tStartMs: Math.round(start * 1000),
              dDurationMs: Math.round(dur * 1000),
              segs: [{ utf8: txt }]
            });
          }
        });
        return events.length ? { events } : null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function resolveWaiters(v, payload) {
    for (let i = timedtextWaiters.length - 1; i >= 0; i--) {
      const w = timedtextWaiters[i];
      if (w.videoId === v) {
        timedtextWaiters.splice(i, 1);
        w.resolve(payload);
      }
    }
  }

  function recordTimedtextUrlAndBody(urlStr, bodyText) {
    try {
      const u = new URL(urlStr, 'https://www.youtube.com');
      if (!u.pathname.includes('/api/timedtext')) return;
      const v = u.searchParams.get('v');
      const lang = u.searchParams.get('lang') || '';
      const pot = u.searchParams.get('pot');
      if (!v) return;

      if (pot) {
        capturedPot.set(v, pot);
      }

      let json = null;
      const trimmed = (bodyText || '').trim();
      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed?.events)) {
          json = parsed;
        }
      } else if (trimmed.startsWith('<')) {
        json = parseXmlTimedtextToJson3(trimmed);
      }

      if (json) {
        capturedTimedtext.set(`${v}:${lang}`, json);
        resolveWaiters(v, { json, pot, lang });
      } else if (pot) {
        resolveWaiters(v, { json: null, pot, lang });
      }
    } catch {
      // ignore
    }
  }

  // Intercept window.fetch in MAIN world
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    try {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url;
      if (reqUrl && reqUrl.includes('/api/timedtext')) {
        const clone = res.clone();
        clone.text().then((txt) => recordTimedtextUrlAndBody(reqUrl, txt)).catch(() => {});
      }
    } catch {
      // ignore
    }
    return res;
  };

  // Intercept XMLHttpRequest in MAIN world
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._ytSubUrl = typeof url === 'string' ? url : '';
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (this._ytSubUrl && this._ytSubUrl.includes('/api/timedtext')) {
      this.addEventListener('load', () => {
        try {
          if (typeof this.responseText === 'string') {
            recordTimedtextUrlAndBody(this._ytSubUrl, this.responseText);
          }
        } catch {
          // ignore
        }
      });
    }
    return origSend.apply(this, args);
  };

  function extractJsonFromHtml(html, marker) {
    const idx = html.indexOf(marker);
    if (idx === -1) return null;
    const start = html.indexOf('{', idx + marker.length);
    if (start === -1) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
      } else {
        if (ch === '"') {
          inString = true;
        } else if (ch === '{') {
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0) {
            try {
              return JSON.parse(html.slice(start, i + 1));
            } catch {
              return null;
            }
          }
        }
      }
    }
    return null;
  }

  async function getPlayerData(videoId) {
    let playerResponse = null;
    try {
      const player = document.getElementById('movie_player');
      if (player && typeof player.getPlayerResponse === 'function') {
        const resp = player.getPlayerResponse();
        if (resp?.videoDetails?.videoId === videoId) {
          playerResponse = resp;
        }
      }
    } catch {
      // ignore
    }

    if (!playerResponse && window.ytInitialPlayerResponse?.videoDetails?.videoId === videoId) {
      playerResponse = window.ytInitialPlayerResponse;
    }

    if (!playerResponse) {
      try {
        const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
          credentials: 'include'
        });
        const html = await res.text();
        const parsed = extractJsonFromHtml(html, 'ytInitialPlayerResponse =');
        if (parsed?.videoDetails?.videoId === videoId) {
          playerResponse = parsed;
        }
      } catch {
        // ignore
      }
    }

    const rawTracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    const captionTracks = rawTracks.map((t) => ({
      baseUrl: t.baseUrl || '',
      languageCode: t.languageCode || '',
      name: t.name?.simpleText || t.name?.runs?.map((r) => r.text).join('') || t.languageCode || '',
      kind: t.kind || '',
      isTranslatable: Boolean(t.isTranslatable)
    }));

    const videoTitle =
      playerResponse?.videoDetails?.title ||
      document.title.replace(/\s*-\s*YouTube$/, '').trim();
    const durationSeconds = Number(playerResponse?.videoDetails?.lengthSeconds || 0);

    return { videoTitle, durationSeconds, captionTracks };
  }

  async function fetchJson3(baseUrl, pot) {
    const url = new URL(baseUrl, 'https://www.youtube.com');
    url.searchParams.set('fmt', 'json3');
    if (pot && !url.searchParams.get('pot')) {
      url.searchParams.set('pot', pot);
    }
    const res = await origFetch.call(window, url.toString(), { credentials: 'include' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rawText = await res.text();
    if (!rawText || !rawText.trim()) {
      return null;
    }
    return JSON.parse(rawText);
  }

  async function fetchTimedtextWithPotFallback(baseUrl, videoId, languageCode) {
    // 1. Check if we already captured this track
    const cached = capturedTimedtext.get(`${videoId}:${languageCode}`);
    if (cached) return cached;

    // 2. Try direct fetch (with captured pot if we already have one)
    const knownPot = capturedPot.get(videoId);
    const direct = await fetchJson3(baseUrl, knownPot);
    if (direct) return direct;

    // 3. Trigger YouTube's own player to load captions so it generates a valid pot token
    const player = document.getElementById('movie_player');
    if (player) {
      const waitPromise = new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 5000);
        timedtextWaiters.push({
          videoId,
          resolve: (data) => {
            clearTimeout(timer);
            resolve(data);
          }
        });
      });

      try {
        if (typeof player.loadModule === 'function') {
          player.loadModule('captions');
        }
        if (typeof player.setOption === 'function') {
          player.setOption('captions', 'track', { languageCode });
        }
        const ccBtn = document.querySelector('.ytp-subtitles-button');
        if (ccBtn) {
          if (ccBtn.getAttribute('aria-pressed') === 'true') {
            ccBtn.click();
            setTimeout(() => ccBtn.click(), 120);
          } else {
            ccBtn.click();
          }
        }
      } catch {
        // ignore
      }

      const captured = await waitPromise;
      if (captured?.json && (!languageCode || captured.lang === languageCode)) {
        return captured.json;
      }

      const newPot = captured?.pot || capturedPot.get(videoId);
      if (newPot) {
        const retried = await fetchJson3(baseUrl, newPot);
        if (retried) return retried;
      }
    }

    throw new Error('EMPTY_TIMEDTEXT');
  }

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== CONTENT_SOURCE) return;

    if (data.type === 'GET_PLAYER_DATA') {
      try {
        const result = await getPlayerData(data.videoId);
        window.postMessage(
          {
            source: BRIDGE_SOURCE,
            type: 'PLAYER_DATA_RESULT',
            requestId: data.requestId,
            videoId: data.videoId,
            ...result
          },
          '*'
        );
      } catch (err) {
        window.postMessage(
          {
            source: BRIDGE_SOURCE,
            type: 'PLAYER_DATA_RESULT',
            requestId: data.requestId,
            videoId: data.videoId,
            error: err?.message || String(err),
            captionTracks: []
          },
          '*'
        );
      }
    } else if (data.type === 'FETCH_TIMEDTEXT') {
      try {
        const json = await fetchTimedtextWithPotFallback(data.baseUrl, data.videoId, data.languageCode);
        window.postMessage(
          {
            source: BRIDGE_SOURCE,
            type: 'TIMEDTEXT_RESULT',
            requestId: data.requestId,
            json
          },
          '*'
        );
      } catch (err) {
        window.postMessage(
          {
            source: BRIDGE_SOURCE,
            type: 'TIMEDTEXT_RESULT',
            requestId: data.requestId,
            error: err?.message || String(err)
          },
          '*'
        );
      }
    }
  });
})();
