const config = require('./aiConfig');
const gemini = require('./geminiClient');

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function credential(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9._-]{16,512}$/.test(value.trim())) {
    reject(400, 'أدخل مفتاح Gemini صالحاً');
  }
  return value.trim();
}

function modelFor(data, input) {
  const model = input ? gemini.normalizeModel(input) : config.availableModels(data)[0];
  if (!model) reject(400, 'أدخل اسم نموذج Gemini صالحاً');
  return model;
}

function requireOk(result) {
  if (result.ok) return result;
  reject(['quota', 'rateLimit'].includes(result.reason) ? 429 : ['invalidKey', 'model'].includes(result.reason) ? 422 : 503, result.error);
}

function mountAiRoutes(app, developer) {
  const base = '/api/staff/ai';
  function route(method, suffix, handler) {
    app[method](base + suffix, developer, async (req, res) => {
      const controller = new AbortController();
      res.once('close', () => controller.abort());
      try {
        const result = await handler(req.body || {}, controller.signal, req.params);
        if (!controller.signal.aborted) res.json(result);
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status :
          error.status === 503 ? 503 : 500;
        res.status(status).json({ error: status === 500 ? 'تعذّر تحميل أو حفظ إعدادات الذكاء الاصطناعي' : error.message });
      }
    });
  }
  const context = (data, signal, operation, trackConnection = false) =>
    ({ revision: data.revision, signal, operation, trackConnection });
  const select = (data, body) => body.key ? { key: credential(body.key) } : config.resolve(data, body.id || data.activeId);
  const verify = async (data, target, model, signal, track = false) =>
    requireOk(await gemini.probe(target, model, context(data, signal, 'test', track)));

  route('get', '', () => config.summary());
  route('post', '/models', async (body, signal) => {
    const data = config.read();
    return requireOk(await gemini.listModels(select(data, body), context(data, signal, 'models')));
  });
  route('post', '/test', async (body, signal) => {
    const data = config.read();
    if (!body.key && !body.id && !body.model) {
      const result = requireOk(await gemini.callGemini({
        prompt: 'Return only this JSON object: {"ok":true}', jsonMode: true, signal, maxOutputTokens: 1024,
        validateJson: (parsed) => parsed.ok === true
      }));
      return { ok: true, model: result.model, settings: config.summary() };
    }
    const model = modelFor(data, body.model);
    await verify(data, select(data, body), model, signal);
    return { ok: true, model, settings: config.summary() };
  });
  route('post', '/keys', async (body, signal) => {
    const data = config.read();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) reject(400, 'أدخل اسماً للمفتاح بطول لا يتجاوز 80 محرفاً');
    const secret = credential(body.key);
    if (name.includes(secret)) reject(400, 'استخدم اسماً وصفياً للمفتاح');
    const makePrimary = body.makePrimary === true;
    const activeReplacement = body.id && body.id === data.activeId;
    if (!body.id && data.keys.length >= 30) reject(409, 'بلغت الحد الأقصى للمفاتيح المحفوظة');
    const model = modelFor(data, activeReplacement || makePrimary ? (body.model || data.model) : body.model);
    if (activeReplacement && !makePrimary && body.model && model !== config.availableModels(data)[0]) {
      reject(400, 'اختبر المفتاح البديل مع النموذج النشط أو اختر اعتماده كمفتاح أساسي');
    }
    const approval = await verify(data, { key: secret }, model, signal);
    if (!approval.ok || signal.aborted) return;
    return config.change(body.id ? 'استبدال مفتاح Gemini' : 'إضافة مفتاح Gemini', (latest) => {
      config.assertRevision(latest, data.revision);
      config.putKey(latest, { id: body.id, name, secret, makePrimary, model });
      if (makePrimary) latest.model = model;
      if (makePrimary || activeReplacement) latest.connection = { ok: true, model };
    });
  });
  route('post', '/keys/:id', async (body, signal, { id }) => {
    const data = config.read();
    const action = body.action;
    if (!['activate', 'enable', 'disable', 'delete'].includes(action)) reject(400, 'اختر إجراءً صالحاً');
    const item = data.keys.find((row) => row.id === id);
    if (!item && !(id === config.ENV && action === 'activate')) reject(404, 'المفتاح غير موجود');
    let model;
    if (action === 'activate') {
      model = modelFor(data, body.model || item?.validatedModel);
      await verify(data, config.resolve(data, id), model, signal);
    }
    if (signal.aborted) return;
    const labels = { activate: 'تعيين مفتاح Gemini الأساسي', enable: 'تفعيل مفتاح Gemini',
      disable: 'تعطيل مفتاح Gemini', delete: 'حذف مفتاح Gemini' };
    return config.change(labels[action], (latest) => {
      config.assertRevision(latest, data.revision);
      const row = latest.keys.find((entry) => entry.id === id);
      if (action === 'activate') {
        latest.activeId = id;
        latest.model = model;
        if (row) row.validatedModel = model;
        latest.connection = { ok: true, model };
      } else {
        if (action === 'delete') latest.keys = latest.keys.filter((entry) => entry.id !== id);
        else row.enabled = action === 'enable';
        if (latest.activeId === id && action !== 'enable') {
          latest.activeId = config.ENV;
          latest.model = null;
          config.resetConnection(latest);
        }
      }
    });
  });
  route('post', '/model', async (body, signal) => {
    const data = config.read();
    const model = modelFor(data, body.model);
    if (!body.model) reject(400, 'اختر نموذجاً قبل اعتماده');
    await verify(data, config.resolve(data), model, signal);
    if (signal.aborted) return;
    return config.change('اعتماد نموذج Gemini', (latest) => {
      config.assertRevision(latest, data.revision);
      latest.model = model;
      const row = latest.keys.find((key) => key.id === latest.activeId);
      if (row) row.validatedModel = model;
      latest.connection = { ok: true, model };
    });
  });
}

module.exports = { mountAiRoutes };
