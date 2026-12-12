const fs = require('node:fs');
const path = require('node:path');
const { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } = require('node:crypto');
const { getDbPath } = require('./studentsDb');

const ENV = 'environment';
const legacyModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview'];
const file = path.join(path.dirname(getDbPath()), 'ai_config.json');
let master;

function initialize(secret) {
  master = createHmac('sha256', secret).update('SmartQuiz Gemini keys v1').digest();
}

function read() {
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  return { revision: 0, activeId: ENV, model: null, keys: [], errorLog: [], audit: [], meters: {
    success: 0, failed: 0, latency: 0, tokens: 0, tokenReports: 0, quota: 0, rateLimit: 0
  }, lastSuccessAt: null, lastFailureAt: null, connection: null, envLastUsedAt: null };
}

function save(data) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

function encrypt(key, id) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', master, iv);
  cipher.setAAD(Buffer.from(id));
  const value = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), value: value.toString('base64') };
}

function decrypt(row) {
  const { iv, tag, value } = row.encrypted;
  const cipher = createDecipheriv('aes-256-gcm', master, Buffer.from(iv, 'base64'));
  cipher.setAAD(Buffer.from(row.id));
  cipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([cipher.update(Buffer.from(value, 'base64')), cipher.final()]).toString('utf8');
}

function environmentKey() {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

function resolve(data, id = data.activeId) {
  if (id === ENV) return { id, key: environmentKey() };
  const row = data.keys.find((entry) => entry.id === id && entry.enabled);
  return { id, key: row ? decrypt(row) : '' };
}

function availableModels(data) {
  return data.model ? [data.model] : legacyModels;
}

function mask(lastFour) {
  return '••••••••' + lastFour;
}

function keyMetadata(row) {
  const { id, name, lastFour, enabled, createdAt, lastUsedAt, validatedModel } = row;
  return { id, name, masked: mask(lastFour), enabled, createdAt, lastUsedAt, validatedModel };
}

function summary(data = read()) {
  const { meters, connection, activeId } = data;
  const env = environmentKey();
  const keys = data.keys.map(keyMetadata);
  if (env) keys.unshift({ id: ENV, name: 'إعداد بيئة الخادم', masked: mask(env.length > 4 ? env.slice(-4) : ''),
    enabled: true, createdAt: null, lastUsedAt: data.envLastUsedAt, environment: true });
  const activeKey = keys.find((row) => row.id === activeId && row.enabled) || null;
  return {
    configured: Boolean(activeKey), model: availableModels(data)[0], selectedModel: data.model,
    activeModel: connection?.model || null, connected: connection?.ok ?? null, activeId, activeKey, keys,
    lastSuccessAt: data.lastSuccessAt, lastFailureAt: data.lastFailureAt,
    lastError: data.errorLog[0]?.message || null, errors: data.errorLog, audit: data.audit,
    usage: { success: meters.success, failed: meters.failed, quota: meters.quota, rateLimit: meters.rateLimit,
      averageMs: meters.success + meters.failed ? Math.round(meters.latency / (meters.success + meters.failed)) : null,
      tokens: meters.tokenReports ? meters.tokens : null, tokenReports: meters.tokenReports }
  };
}

function change(action, operation) {
  const data = read();
  operation(data);
  data.revision++;
  data.audit.unshift({ date: new Date().toISOString(), action });
  data.audit = data.audit.slice(0, 60);
  save(data);
  return summary(data);
}

function resetConnection(data) {
  data.connection = null;
}

function assertRevision(data, expected) {
  if (data.revision !== expected) throw Object.assign(new Error('تغيّرت الإعدادات أثناء الاختبار. أعد المحاولة.'), { status: 409 });
}

function putKey(data, { id, name, secret, makePrimary, model }) {
  const existing = id ? data.keys.find((row) => row.id === id) : null;
  if (id && !existing) throw Object.assign(new Error('المفتاح غير موجود'), { status: 404 });
  if (data.keys.some((row) => row.id !== id && decrypt(row) === secret)) {
    throw Object.assign(new Error('هذا المفتاح محفوظ بالفعل'), { status: 409 });
  }
  const row = existing || { id: randomUUID(), createdAt: new Date().toISOString(), enabled: true };
  Object.assign(row, { name, encrypted: encrypt(secret, row.id), lastFour: secret.slice(-4), validatedModel: model, lastUsedAt: new Date().toISOString() });
  if (!existing) data.keys.push(row);
  if (makePrimary) {
    row.enabled = true;
    data.activeId = row.id;
  }
  if (data.activeId === row.id) resetConnection(data);
}

function logAttempt({ id, revision, model, operation, ms, result, trackConnection }) {
  const data = read();
  const now = new Date().toISOString();
  const { meters } = data;
  meters.latency += ms;
  if (Number.isSafeInteger(result.tokens) && result.tokens >= 0) {
    meters.tokens += result.tokens;
    meters.tokenReports++;
  }
  if (result.ok) {
    meters.success++;
    data.lastSuccessAt = now;
  } else {
    meters.failed++;
    if (result.reason === 'quota') meters.quota++;
    if (result.reason === 'rateLimit') meters.rateLimit++;
    data.lastFailureAt = now;
    data.errorLog.unshift({ date: now, operation, model, code: result.reason, status: result.status, message: result.error });
    data.errorLog = data.errorLog.slice(0, 30);
  }
  if (data.revision === revision) {
    if (id === ENV) data.envLastUsedAt = now;
    else {
      const row = data.keys.find((item) => item.id === id);
      if (row) row.lastUsedAt = now;
    }
    if (trackConnection && data.activeId === id) data.connection = { ok: result.ok, model };
  }
  save(data);
}

module.exports = {
  ENV, initialize, read, resolve, availableModels, summary, change, resetConnection, assertRevision, putKey, logAttempt
};
