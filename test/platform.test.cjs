const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test } = require('node:test');

const project = path.resolve(__dirname, '..');

test('SmartQuiz platform API uses persisted data and role-scoped access', async (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'smartquiz-api-'));
  const server = path.join(fixture, 'server');
  fs.cpSync(path.join(project, 'server'), server, {
    recursive: true,
    filter: (file) => ![ 'students_db.json', 'staff_data.json', 'staff_auth.key', 'ai_config.json', 'ai_config.json.tmp', 'backups' ].includes(path.basename(file))
  });
  fs.cpSync(path.join(project, 'shared'), path.join(fixture, 'shared'), { recursive: true });
  fs.writeFileSync(path.join(server, 'data', 'students_db.json'), JSON.stringify({
    students: { 'نور الدين': { id: 'نور الدين', name: 'نور الدين', sessionsCompleted: 7, xp: 220 } }
  }));
  fs.writeFileSync(path.join(server, 'geminiClient.js'), `
    exports.safeParseJson = JSON.parse;
    exports.getGeminiStatus = () => ({ configured: false, connected: null, model: 'fixture' });
    exports.callGemini = async ({prompt}) => prompt.includes('fixture failure') ? {ok:false} : {
      ok: true,
      text: JSON.stringify({ questions: [1, 2].map(i => ({ concept: 'معالج', prompt: 'مسودة ' + i,
        options: ['أ', 'ب', 'ج', 'د'], correctIndex: 1, referenceExplanation: 'السبب' })) })
    };
  `);
  const child = spawn(process.execPath, [path.join(server, 'index.js')], {
    env: { ...process.env, NODE_PATH: path.join(project, 'node_modules'), PORT: '0',
      SMARTQ_AUTH_SECRET: 'isolated-test-key', SMARTQ_DEVELOPER_PASSWORD: 'private-fixture-password', GEMINI_API_KEY: '' }
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
    }
    fs.rmSync(fixture, { recursive: true, force: true });
  });
  const port = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => reject(new Error('Server exited: ' + code)));
    child.stderr.on('data', (data) => reject(new Error(String(data))));
    let stdout = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = stdout.match(/http:\/\/localhost:(\d+)/);
      if (match) resolve(match[1]);
    });
  });
  async function call(route, { body, token, status = 200, raw = false } = {}) {
    const response = await fetch('http://127.0.0.1:' + port + '/api/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body)
    });
    const data = raw ? await response.text() : await response.json();
    assert.equal(response.status, status, route + ' ' + (response.ok ? '' : JSON.stringify(data)));
    return data;
  }
  const login = (name, number, status) => call('students/login', { body: { name, number }, status });
  await login('123', '001', 400);
  await login('أحمد1', '001', 400);
  await login('أحمد!', '001', 400);
  await login('أحمد', '01-1', 400);
  const first = await login('  نُور  الدين  ', '٠٠۱٢');
  assert.equal(first.student.number, '0012');
  assert.equal(first.student.xp, 220);
  assert.equal(first.student.sessionsCompleted, 7);
  const repeat = await login('نور الدين', '0012');
  assert.equal(repeat.student.id, first.student.id);
  await login('طالب آخر', '0012', 403);
  const second = await login('Layla Mansour', '0002');
  await call('staff/accounts', { token: first.token, status: 401 });
  await call('staff/login', { body: { role: 'developer', password: 'wrong' }, status: 401 });
  const { token: developer } = await call('staff/login', { body: { role: 'developer', password: 'private-fixture-password' } });
  const accounts = await call('staff/accounts', { token: developer });
  assert.equal(accounts.accounts.length, 2);
  const created = await call('staff/teachers', { token: developer, status: 201, body: {
    name: 'مريم صالح', specialization: 'الحاسوب', studentIds: [first.student.id]
  } });
  assert.ok(created.password.length >= 14);
  assert.equal(created.teacher.credential, undefined);
  await call('staff/teachers', { token: developer, status: 409, body: { name: 'مدرّس آخر', password: created.password } });
  let teacher = await call('staff/login', { body: { role: 'teacher', password: created.password } });
  assert.equal(teacher.profile.name, 'مريم صالح');
  assert.ok(teacher.profile.lastLoginAt);
  assert.equal((await call('staff/accounts', { token: teacher.token })).accounts.length, 1);
  await call('staff/accounts/' + encodeURIComponent(second.student.id), { token: teacher.token, status: 404 });
  await call('staff/teachers', { token: teacher.token, status: 401 });
  await call('staff/system', { token: teacher.token, status: 401 });
  await call('staff/backups', { token: teacher.token, status: 401 });
  const originalBank = await call('bank');
  assert.ok(originalBank.questions.length > 0);
  assert.equal(originalBank.questions[0].correctIndex, undefined);
  const topicId = originalBank.topics[0].id;
  const draftResponse = await call('staff/generate', { token: teacher.token, body: { topicId, difficulty: 'beginner', concept: 'معالج', count: 2 } });
  assert.equal(draftResponse.drafts.length, 2);
  assert.equal((await call('bank')).questions.length, originalBank.questions.length);
  await call('staff/generate', { token: teacher.token, status: 503, body: { topicId, difficulty: 'beginner', concept: 'fixture failure', count: 1 } });
  const draft = draftResponse.drafts[0];
  await call('staff/questions', { token: teacher.token, status: 400, body: { ...draft, options: ['أ', 'أ', 'ب', 'ج'] } });
  const { question } = await call('staff/questions', { token: teacher.token, status: 201, body: { ...draft, status: 'draft' } });
  assert.ok(!(await call('bank')).questions.some((item) => item.id === question.id));
  await call('staff/questions', { token: teacher.token, body: { ...question, status: 'published', prompt: 'سؤال مُعتمد' } });
  assert.equal((await call('bank')).questions.find((item) => item.id === question.id).prompt, 'سؤال مُعتمد');
  await call('staff/questions', { token: teacher.token, body: { ...question, status: 'archived' } });
  assert.equal((await call('bank')).questions.length, originalBank.questions.length);
  const quiz = await call('quiz/diagnostic', { token: first.token, body: { topicId } });
  assert.equal(quiz.questions.length, 5);
  const authorized = await call('staff/questions', { token: teacher.token });
  const correct = new Map(authorized.questions.map((item) => [item.id, item.correctIndex]));
  const { api, setStudentToken } = await import('../client/src/utils/api.js');
  setStudentToken(first.token);
  const originalFetch = global.fetch;
  let result;
  try {
    global.fetch = (url, options) => originalFetch(new URL(url, 'http://127.0.0.1:' + port), options);
    result = await api.gradeDiagnostic(topicId,
      quiz.questions.map((item) => ({ questionId: item.id, selectedIndex: correct.get(item.id) })),
      {}, quiz.assessmentId);
  } finally {
    global.fetch = originalFetch;
  }
  assert.equal(result.score, 5);
  assert.equal((await call('staff/results', { token: teacher.token })).active.length, 1);
  let next = result.firstFollowup;
  let last;
  while (next) {
    last = { assessmentId: quiz.assessmentId, questionId: next.id, selectedIndex: correct.get(next.id) };
    const graded = await call('quiz/answer-followup', { token: first.token, body: last });
    assert.ok(graded.isCorrect);
    next = graded.nextQuestion;
  }
  assert.ok(last);
  await call('quiz/answer-followup', { token: first.token, body: last });
  const results = await call('staff/results', { token: teacher.token });
  assert.equal(results.assessments.length, 1);
  assert.equal(results.assessments[0].percent, 100);
  assert.equal(results.assessments[0].total, 9);
  assert.equal(results.overview.completed, 8);
  assert.equal(results.overview.activeAssessments, 0);
  const ticket = await call('support/tickets', { token: first.token, status: 201,
    body: { subject: 'المعالج', message: 'كيف يعمل؟', email: 'test@example.com' } });
  assert.equal((await call('staff/tickets', { token: teacher.token })).tickets[0].id, ticket.id);
  const outsider = await call('support/status', { token: second.token, body: { ids: [ticket.id] } });
  assert.equal(outsider.tickets.length, 0);
  await call('staff/tickets/' + ticket.id, { token: teacher.token, body: { status: 'closed', reply: 'ينفّذ التعليمات.' } });
  const own = await call('support/status', { token: first.token, body: {} });
  assert.equal(own.tickets[0].status, 'closed');
  const { id } = await call('staff/backups', { token: developer, status: 201, body: {} });
  const file = await call('staff/backups/' + id, { token: developer, raw: true });
  assert.ok(!file.includes('مريم صالح') && !file.includes(created.password) && !file.includes('credential'));
  const snapshot = JSON.parse(file);
  assert.equal((await call('staff/backups/restore', { token: developer, body: { snapshot } })).valid, true);
  await call('staff/backups/restore', { token: developer, status: 400, body: { snapshot: { ...snapshot, tag: 'wrong' } } });
  await call('staff/backups/restore', { token: developer, status: 400, body: { snapshot, confirm: 'bad' } });
  await call('staff/accounts/status', { token: developer, body: { id: first.student.id, disabled: true } });
  await login('نور الدين', '0012', 403);
  await call('support/status', { token: first.token, status: 401, body: {} });
  await call('staff/teachers/' + created.teacher.id, { token: developer, body: { disabled: true } });
  await call('staff/login', { status: 401, body: { role: 'teacher', password: created.password } });
  await call('staff/results', { token: teacher.token, status: 401 });
  assert.ok((await call('staff/backups/restore', { token: developer, body: { snapshot, confirm: 'استعادة' } })).safetyBackup);
  teacher = await call('staff/login', { body: { role: 'teacher', password: created.password } });
  assert.equal((await call('staff/results', { token: teacher.token })).assessments.length, 1);
  const reset = await call('staff/teachers/' + created.teacher.id, { token: developer, body: { resetPassword: true } });
  assert.notEqual(reset.password, created.password);
  await call('staff/login', { status: 401, body: { role: 'teacher', password: created.password } });
  const resetTeacher = await call('staff/login', { body: { role: 'teacher', password: reset.password } });
  await call('staff/teachers', { token: developer, status: 400, body: { name: 'تجربة', password: '12345' } });
  const numeric = await call('staff/teachers', { token: developer, status: 201, body: { name: 'مدرّس الأرقام', password: '123456' } });
  const numericSession = await call('staff/login', { body: { role: 'teacher', password: '123456' } });
  const letters = await call('staff/teachers/' + created.teacher.id, { token: developer, body: { password: 'abcdef' } });
  assert.equal(letters.password, 'abcdef');
  await call('staff/results', { token: resetTeacher.token, status: 401 });
  const letterSession = await call('staff/login', { body: { role: 'teacher', password: 'abcdef' } });
  const studentDelete = 'staff/accounts/' + encodeURIComponent(first.student.id) + '/delete';
  await call(studentDelete, { token: letterSession.token, status: 401, body: {} });
  await call(studentDelete, { token: developer, body: {} });
  assert.ok(!(await call('staff/accounts', { token: developer })).accounts.some((item) => item.id === first.student.id));
  assert.equal((await call('staff/results', { token: developer })).assessments.length, 1);
  await login('نور الدين', '0012', 403);
  const teacherDelete = 'staff/teachers/' + numeric.teacher.id + '/delete';
  await call(teacherDelete, { token: numericSession.token, status: 401, body: {} });
  await call(teacherDelete, { token: developer, body: {} });
  await call('staff/results', { token: numericSession.token, status: 401 });
  await call('staff/login', { status: 401, body: { role: 'teacher', password: '123456' } });
  assert.ok(!(await call('staff/teachers', { token: developer })).teachers.some((item) => item.id === numeric.teacher.id));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await call('staff/login', { status: 401, body: { role: 'developer', password: 'wrong' } });
  }
  await call('staff/login', { status: 429, body: { role: 'developer', password: 'private-fixture-password' } });
});
