const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

test('Gemini center encrypts keys, changes live configuration and isolates provider failures', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartquiz-gemini-'));
  const server = path.join(dir, 'server');
  fs.mkdirSync(path.join(server, 'data'), { recursive: true });
  for (const file of fs.readdirSync(path.join(root, 'server')).filter((file) => file.endsWith('.js'))) {
    fs.copyFileSync(path.join(root, 'server', file), path.join(server, file));
  }
  fs.copyFileSync(path.join(root, 'server', 'data', 'questions.json'), path.join(server, 'data', 'questions.json'));
  fs.cpSync(path.join(root, 'shared'), path.join(dir, 'shared'), { recursive: true });
  const preload = path.join(dir, 'mock.cjs');
  fs.writeFileSync(preload, `
    const original = fetch;
    const assert = require('node:assert/strict');
    let temporaryFailures = 0;
    global.fetch = async (input, init) => {
      const url = new URL(input);
      if (url.hostname !== 'generativelanguage.googleapis.com') return original(input, init);
      assert.equal(url.searchParams.has('key'), false);
      const key = init.headers['x-goog-api-key'];
      const response = (data, status = 200) => Response.json(data, { status });
      if (!['environment-mock-12345', 'valid-primary-abcdef', 'valid-reserve-654321'].includes(key)) {
        return response({error:{message:'API_KEY_INVALID ' + key}}, 400);
      }
      if (url.pathname.endsWith('/models')) {
        return url.searchParams.has('pageToken') ? response({models:[
          {name:'models/gemini-mock-b', supportedGenerationMethods:['generateContent']}
        ]}) : response({models:[{name:'models/gemini-mock-a', supportedGenerationMethods:['generateContent']},
          {name:'models/gemini-embed', supportedGenerationMethods:['embedContent']}], nextPageToken:'second'});
      }
      const model = url.pathname.split('/').at(-1).split(':')[0];
      if (model === 'gemini-missing') return response({error:{status:'NOT_FOUND'}}, 404);
      const prompt = JSON.parse(init.body).contents[0].parts[0].text;
      const testing = prompt.startsWith('Return only this JSON object:');
      if (!testing && prompt.includes('QUOTAMOCK') && key === 'valid-primary-abcdef') {
        return response({error:{status:'RESOURCE_EXHAUSTED',message:'Quota exceeded ' + key}},429);
      }
      if (!testing && prompt.includes('RATEMOCK')) return response({error:{status:'RESOURCE_EXHAUSTED',message:'Rate limit per minute'}},429);
      if (!testing && prompt.includes('EMPTYMOCK')) return response({candidates:[]});
      if (!testing && prompt.includes('RETRYMOCK') && temporaryFailures++ === 0) return response({},503);
      const text = testing ? '{"ok":true}' : 'provider mock ' + (key === 'valid-reserve-654321' ? 'reserve' : key === 'valid-primary-abcdef' ? 'primary' : 'environment');
      return response({candidates:[{content:{parts:[{text}]}}],usageMetadata:{totalTokenCount:7}});
    };
  `);
  let child;
  let port;
  let output = '';
  async function start() {
    child = spawn(process.execPath, ['--require', preload, path.join(server, 'index.js')], {
      env: { ...process.env, NODE_PATH: path.join(root, 'node_modules'), PORT: '0',
        GEMINI_API_KEY: 'environment-mock-12345', SMARTQ_DEVELOPER_PASSWORD: 'test-only-password',
        SMARTQ_AUTH_SECRET: '' }
    });
    port = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', (code) => reject(new Error('Fixture stopped: ' + code)));
      child.stderr.on('data', (data) => { output += data; });
      child.stdout.on('data', (data) => {
        output += data;
        const match = String(data).match(/localhost:(\d+)/);
        if (match) resolve(match[1]);
      });
    });
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
    }
  }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  await start();
  async function request(route, { token, body, status = 200 } = {}) {
    const response = await fetch('http://127.0.0.1:' + port + '/api/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, route);
    return data;
  }
  const staffLogin = (role, password) => request('staff/login', { body: { role, password } });
  let developer = (await staffLogin('developer', 'test-only-password')).token;
  const ai = (suffix = '', body, status) => request('staff/ai' + suffix, { token: developer, body, status });
  const student = (await request('students/login', { body: { name: 'طالب تجربة', number: '0018' } })).token;
  const teacherAccount = await request('staff/teachers', { token: developer, status: 201, body: { name: 'مدرّسة تجربة' } });
  const teacher = (await staffLogin('teacher', teacherAccount.password)).token;
  for (const token of [undefined, student, teacher]) {
    await request('staff/ai', { token, status: 401 });
    await request('staff/ai/keys', { token, status: 401, body: {} });
    await request('staff/ai/models', { token, status: 401, body: {} });
  }
  const initial = await ai();
  assert.equal(initial.activeId, 'environment');
  assert.equal(initial.activeKey.masked.slice(-4), '2345');
  await ai('/test', {});
  const found = await ai('/models', { key: 'valid-primary-abcdef' });
  assert.deepEqual(found.models.map((row) => row.id), ['gemini-mock-a', 'gemini-mock-b']);
  await ai('/keys', { name: 'مرفوض', key: 'fixture-invalid-key-1234', model: 'gemini-mock-a' }, 422);
  assert.equal((await ai()).keys.length, 1);
  const first = await ai('/keys', { name: 'الأول', key: 'valid-primary-abcdef', model: 'gemini-mock-a', makePrimary: true });
  const primary = first.activeId;
  assert.equal(first.model, 'gemini-mock-a');
  assert.equal(first.activeKey.masked.slice(-4), 'cdef');
  const file = path.join(server, 'data', 'ai_config.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(saved.keys[0].encrypted.iv && saved.keys[0].encrypted.tag);
  await ai('/test', { model: 'gemini-missing' }, 422);
  assert.equal((await ai()).model, 'gemini-mock-a');
  await ai('/model', { model: 'gemini-mock-b' });
  const reserve = (await ai('/keys', { name: 'احتياطي', key: 'valid-reserve-654321', model: 'gemini-mock-b' }))
    .keys.find((row) => row.name === 'احتياطي').id;
  const bank = await request('bank');
  const send = (message) => request('ai/tutor-chat', { token: student, body: { questionId: bank.questions[0].id, userMessage: message } });
  const retry = await send('RETRYMOCK');
  assert.equal(retry.model, 'gemini-mock-b');
  assert.match(retry.reply, /primary/);
  const beforeQuota = await ai();
  const quota = await send('QUOTAMOCK');
  assert.equal(quota.source, 'reference-fallback');
  const afterQuota = await ai();
  assert.equal(afterQuota.usage.quota, beforeQuota.usage.quota + 1);
  assert.equal(afterQuota.usage.failed, beforeQuota.usage.failed + 1);
  assert.equal(afterQuota.activeId, primary);
  assert.equal(afterQuota.connected, false);
  assert.ok(afterQuota.usage.tokens > 0);
  assert.equal((await send('RATEMOCK')).source, 'reference-fallback');
  assert.equal((await ai()).usage.rateLimit, 1);
  assert.equal((await send('EMPTYMOCK')).source, 'reference-fallback');
  assert.equal((await ai()).errors[0].code, 'invalidResponse');
  const topics = await request('topics');
  const quiz = await request('quiz/diagnostic', { token: student, body: { topicId: topics.topics[0].id } });
  const grade = await request('quiz/grade-diagnostic', { token: student, body: { assessmentId: quiz.assessmentId,
    answers: quiz.questions.map((row) => ({ questionId: row.id, selectedIndex: 0 })) } });
  assert.equal(grade.total, quiz.questions.length);
  let followup = grade.firstFollowup;
  while (followup) {
    const answered = await request('quiz/answer-followup', { token: student, body: {
      assessmentId: quiz.assessmentId, questionId: followup.id, selectedIndex: 0
    } });
    followup = answered.nextQuestion;
  }
  const results = await request('staff/results', { token: developer });
  assert.ok(results.assessments.some((row) => row.id === quiz.assessmentId));
  await ai('/keys/' + reserve, { action: 'activate' });
  assert.match((await send('next')).reply, /reserve/);
  await ai('/keys/' + primary, { action: 'disable' });
  await ai('/keys/' + primary, { action: 'activate' }, 503);
  await ai('/keys/' + primary, { action: 'enable' });
  const updated = await ai('/keys', { id: primary, name: 'تم الاستبدال', key: 'valid-primary-abcdef', model: 'gemini-mock-b' });
  assert.notEqual(JSON.parse(fs.readFileSync(file, 'utf8')).keys.find((row) => row.id === primary).encrypted.iv, saved.keys[0].encrypted.iv);
  for (const text of [JSON.stringify(updated), fs.readFileSync(file, 'utf8'), output]) {
    for (const secret of ['valid-primary-abcdef', 'valid-reserve-654321', 'fixture-invalid-key-1234', 'environment-mock-12345']) {
      assert.ok(!text.includes(secret));
    }
  }
  await stop();
  await start();
  developer = (await staffLogin('developer', 'test-only-password')).token;
  const restarted = await ai();
  assert.equal(restarted.activeId, reserve);
  assert.equal(restarted.model, 'gemini-mock-b');
  assert.ok(restarted.usage.tokens > 0);
  await ai('/keys/' + reserve, { action: 'delete' });
  assert.equal((await ai()).activeId, 'environment');
  assert.equal((await ai()).keys.some((row) => row.id === reserve), false);
  await ai('/test', {});
});
