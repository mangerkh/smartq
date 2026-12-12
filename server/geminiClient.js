const { setTimeout: delay } = require('node:timers/promises');
const config = require('./aiConfig');

const messages = {
  invalidKey: 'رفض Gemini المفتاح. تحقّق من صلاحيته وإعدادات الوصول.',
  quota: 'بلغ Gemini حد الحصة. تحقّق من إعدادات الحصة لدى Google.',
  rateLimit: 'طلبات كثيرة إلى Gemini. انتظر قليلاً قبل إعادة المحاولة.',
  model: 'النموذج غير متاح لهذا المفتاح. اختر نموذجاً متاحاً ثم اختبره.',
  network: 'تعذّر الاتصال بخدمة Gemini. تحقّق من الشبكة.',
  timeout: 'انتهت مهلة الاتصال بخدمة Gemini. حاول لاحقاً.',
  unavailable: 'خدمة Gemini غير متاحة مؤقتاً.',
  invalidResponse: 'أعاد Gemini استجابة ناقصة أو غير صالحة.',
  provider: 'رفضت خدمة Gemini الطلب.',
  missing: 'لا يوجد مفتاح Gemini نشط ومهيّأ على الخادم.',
  storage: 'تعذّر تحميل إعدادات Gemini من الخادم.',
  cancelled: 'أُلغي الطلب.'
};

function failure(reason, status) {
  return { ok: false, reason, error: messages[reason], status };
}

function classify(status, payload) {
  const canonical = payload?.error?.status;
  const detail = [payload?.error?.message, ...(Array.isArray(payload?.error?.details)
    ? payload.error.details.map((item) => item?.reason) : [])].join(' ');
  if (status === 429 || canonical === 'RESOURCE_EXHAUSTED') {
    if (/rate.limit|per.minute|per.second|\bRPM\b|\bTPM\b/i.test(detail)) return 'rateLimit';
    return /quota|exhausted|billing|credit/i.test(detail) ? 'quota' : 'rateLimit';
  }
  if (status === 401 || status === 403 || /API_KEY_|invalid api key/i.test(detail)) return 'invalidKey';
  if (status === 404 || canonical === 'NOT_FOUND') return 'model';
  if (status === 504 || canonical === 'DEADLINE_EXCEEDED') return 'timeout';
  if (status >= 500) return 'unavailable';
  return 'provider';
}

function normalizeModel(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/^models\//, '');
  return /^gemini-[a-zA-Z0-9][a-zA-Z0-9._-]{0,112}$/.test(name) ? name : '';
}

async function provider(target, route, body, validate, context) {
  if (!target.key) return failure('missing');
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (context.signal?.aborted) return failure('cancelled');
    const start = Date.now();
    const timeout = AbortSignal.timeout(6500);
    const signal = context.signal ? AbortSignal.any([timeout, context.signal]) : timeout;
    let retryAfter = false;
    try {
      const response = await fetch(new URL(route, 'https://generativelanguage.googleapis.com/v1beta/'), {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        headers: { 'x-goog-api-key': target.key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal
      });
      retryAfter = Boolean(response.headers.get('Retry-After'));
      const payload = await response.json().catch(() => null);
      result = !response.ok ? failure(classify(response.status, payload), response.status)
        : validate(payload);
      if (Number.isSafeInteger(payload?.usageMetadata?.totalTokenCount)) {
        result.tokens = payload.usageMetadata.totalTokenCount;
      }
    } catch {
      if (context.signal?.aborted) return failure('cancelled');
      result = failure(timeout.aborted ? 'timeout' : 'network');
    }
    if (context.signal?.aborted) return failure('cancelled');
    try {
      config.logAttempt({ ...context, id: target.id, ms: Date.now() - start, result });
    } catch {
      // Unavailable telemetry cannot change the outcome of an upstream call.
    }
    if (result.ok || !['network', 'unavailable', 'timeout'].includes(result.reason) || retryAfter || attempt === 2) return result;
    try {
      await delay(350 * (2 ** attempt) + Math.floor(Math.random() * 150), undefined, { signal: context.signal });
    } catch {
      return failure('cancelled');
    }
  }
  return result;
}

function safeParseJson(raw) {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try { return JSON.parse(match[0]); } catch { return null; }
  }
}

function generate(target, model, options, context) {
  const { prompt, systemInstruction, jsonMode, maxOutputTokens = 1500 } = options;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.45, maxOutputTokens,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}) },
    ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {})
  };
  return provider(target, 'models/' + encodeURIComponent(model) + ':generateContent', body, (payload) => {
    const parts = payload?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts) ? parts.filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text).join('').trim() : '';
    const parsed = jsonMode ? safeParseJson(text) : null;
    if (!text || (jsonMode && (!parsed || typeof parsed !== 'object')) ||
        (options.validateJson && !options.validateJson(parsed))) return failure('invalidResponse');
    return { ok: true, model, text };
  }, { ...context, model });
}

async function callGemini(options) {
  if (options.simulateOffline) return { ok: false, offlineSimulated: true, error: 'وضع محاكاة انقطاع الاتصال مفعّل' };
  let data;
  let target;
  try {
    data = config.read();
    target = config.resolve(data);
  } catch {
    return failure('storage');
  }
  let result = failure('model');
  for (const model of config.availableModels(data)) {
    result = await generate(target, model, options, {
      revision: data.revision, signal: options.signal, operation: 'generation', trackConnection: true
    });
    if (result.reason !== 'model') break;
  }
  return result;
}

function probe(target, model, context) {
  return generate(target, model, {
    prompt: 'Return only this JSON object: {"ok":true}', jsonMode: true, maxOutputTokens: 1024,
    validateJson: (parsed) => parsed.ok === true
  }, context);
}

async function listModels(target, context) {
  const items = new Map();
  const visited = new Set();
  let token;
  do {
    const params = new URLSearchParams({ pageSize: '100' });
    if (token) params.set('pageToken', token);
    const response = await provider(target, 'models?' + params, undefined, (data) => {
      if (!Array.isArray(data?.models)) return failure('invalidResponse');
      return { ok: true, data };
    }, context);
    if (!response.ok) return response;
    for (const entry of response.data.models) {
      const id = normalizeModel(entry?.name);
      if (id && Array.isArray(entry.supportedGenerationMethods) && entry.supportedGenerationMethods.includes('generateContent')) {
        items.set(id, { id, name: typeof entry.displayName === 'string' ? entry.displayName.slice(0, 128) : id });
      }
    }
    token = response.data.nextPageToken;
    if (token && (typeof token !== 'string' || visited.has(token) || visited.size >= 24)) return failure('invalidResponse');
    if (token) visited.add(token);
  } while (token);
  return { ok: true, models: [...items.values()] };
}

function getGeminiStatus() {
  try {
    const { configured, model, activeModel, connected, lastSuccessAt, lastError } = config.summary();
    return { configured, model, activeModel, connected, lastSuccessAt, lastError };
  } catch {
    return { configured: false, connected: false, lastError: messages.storage };
  }
}

module.exports = { callGemini, safeParseJson, getGeminiStatus, normalizeModel, probe, listModels };
