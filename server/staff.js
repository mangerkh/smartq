const fs = require('node:fs');
const path = require('node:path');
const { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } = require('node:crypto');
const auth = require('./auth');
const aiConfig = require('./aiConfig');
const { mountAiRoutes } = require('./aiRoutes');
const students = require('./studentsDb');
const { callGemini, safeParseJson, getGeminiStatus } = require('./geminiClient');

const directory = path.dirname(students.getDbPath());
const dataPath = path.join(directory, 'staff_data.json');
const keyPath = path.join(directory, 'staff_auth.key');
const backupsPath = path.join(directory, 'backups');
const protectedPaths = /^(?:[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i;
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const fail = (res, status, error) => res.status(status).json({ error });
const staff = auth.authenticate('teacher', 'developer');
const developer = auth.authenticate('developer');
let backupKey;

function readData() {
  const data = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : {};
  return { teachers: [], tickets: [], questions: [], audit: [], ...data };
}

function writeJson(file, data) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

function saveData(data) {
  writeJson(dataPath, data);
}

function record(data, req, action, item) {
  data.audit.unshift({ date: new Date().toISOString(), role: req.identity?.role || 'system', action, item });
  data.audit = data.audit.slice(0, 1000);
}

function credentialsKey() {
  if (process.env.SMARTQ_AUTH_SECRET) return process.env.SMARTQ_AUTH_SECRET;
  try {
    fs.writeFileSync(keyPath, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  return fs.readFileSync(keyPath, 'utf8');
}

function teacherSummary({ id, name, specialization, createdAt, lastLoginAt, disabled, studentIds }) {
  return { id, name, specialization, createdAt, lastLoginAt, disabled, studentIds };
}

async function prepareTeacherPassword(password) {
  if (password.length < 6 || password.length > 256) return null;
  if (await auth.verifyPassword(password, await auth.developerCredential())) return { conflict: true };
  return { fingerprint: auth.fingerprint(password), credential: await auth.hashPassword(password) };
}

function passwordInUse(data, fingerprint, exceptId) {
  return data.teachers.some((teacher) => teacher.id !== exceptId && teacher.fingerprint === fingerprint);
}

function scope(req, data) {
  return req.identity.role === 'developer'
    ? null
    : new Set(data.teachers.find((teacher) => teacher.id === req.identity.id && !teacher.deletedAt)?.studentIds || []);
}

function permitted(ids, id) {
  return ids === null || ids.has(id);
}

function guarded(handler) {
  return (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(next);
}

function validateQuestion(input, bank, difficulties) {
  const { topicId, difficulty, correctIndex } = input || {};
  const concept = clean(input?.concept, 150);
  const prompt = clean(input?.prompt, 1500);
  const explanation = clean(input?.referenceExplanation, 1500);
  const referenceContent = clean(input?.referenceContent, 3000) || explanation;
  const options = Array.isArray(input?.options) ? input.options.map((value) => clean(value, 300)) : [];
  if (!bank.topics.some((topic) => topic.id === topicId) || !difficulties.includes(difficulty) ||
      !concept || !prompt || !explanation || options.length !== 4 || options.some((value) => !value) ||
      new Set(options.map((value) => value.normalize('NFC').toLowerCase().replace(/\s+/g, ' '))).size !== 4 ||
      !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) return null;
  return {
    topicId, difficulty, concept, prompt, options, correctIndex, referenceContent, referenceExplanation: explanation,
    bloom: ['تذكر', 'فهم', 'تطبيق'].includes(input.bloom) ? input.bloom : difficulty === 'beginner' ? 'فهم' : 'تطبيق'
  };
}

function makeBackup(data = readData()) {
  fs.mkdirSync(backupsPath, { recursive: true });
  const id = randomUUID();
  const snapshot = { version: 1, date: new Date().toISOString(), students: students.readDb(), staff: data };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', backupKey, iv);
  const content = Buffer.concat([cipher.update(JSON.stringify(snapshot), 'utf8'), cipher.final()]);
  writeJson(path.join(backupsPath, id + '.json'), {
    format: 'smartquiz-backup-v1', date: snapshot.date, iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'), content: content.toString('base64')
  });
  return { id, date: snapshot.date };
}

function decryptBackup(file) {
  if (file?.format !== 'smartquiz-backup-v1' || typeof file.iv !== 'string' ||
      typeof file.tag !== 'string' || typeof file.content !== 'string') return null;
  try {
    const iv = Buffer.from(file.iv, 'base64');
    const tag = Buffer.from(file.tag, 'base64');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv('aes-256-gcm', backupKey, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(file.content, 'base64')), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

function validBackup(snapshot, bank, difficulties) {
  const { staff: data, students: database } = snapshot || {};
  const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f\d]+$/i.test(value);
  const strings = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
  if (snapshot?.version !== 1 || !object(database?.students) ||
      !Array.isArray(data?.teachers) || !Array.isArray(data?.tickets) ||
      !Array.isArray(data?.questions) || !Array.isArray(data?.audit)) return false;
  const records = Object.entries(database.students);
  const numbers = records.map(([, student]) => student?.number).filter(Boolean);
  return new Set(numbers).size === numbers.length &&
    records.every(([id, student]) => student?.id === id && typeof student.name === 'string' &&
      (!student.number || /^\d{1,32}$/.test(student.number)) &&
      (!student.assessments || (Array.isArray(student.assessments) && student.assessments.every((assessment) =>
        typeof assessment?.id === 'string' && Array.isArray(assessment.answers))))) &&
    new Set(data.teachers.map((teacher) => teacher?.id)).size === data.teachers.length &&
    new Set(data.teachers.map((teacher) => teacher?.fingerprint)).size === data.teachers.length &&
    data.teachers.every((teacher) => protectedPaths.test(teacher?.id) && typeof teacher.name === 'string' &&
      hex(teacher.fingerprint, 64) && hex(teacher.credential?.salt, 32) && hex(teacher.credential?.hash, 64) &&
      strings(teacher.studentIds)) &&
    new Set(data.questions.map((item) => item?.id)).size === data.questions.length &&
    data.questions.every((item) => typeof item?.id === 'string' && validateQuestion(item, bank, difficulties) &&
      (!item.status || ['draft', 'published', 'archived'].includes(item.status))) &&
    data.tickets.every((ticket) => typeof ticket?.id === 'string' && typeof ticket.message === 'string') &&
    data.audit.every((entry) => typeof entry?.action === 'string');
}

function mountStaffRoutes(app, bank, difficulties, countActiveAssessments) {
  const secret = credentialsKey();
  auth.initAuth(secret);
  aiConfig.initialize(secret);
  mountAiRoutes(app, developer);
  backupKey = createHmac('sha256', secret).update('SmartQuiz Backup v1').digest();
  const baseQuestions = [...bank.questions];
  function refreshBank(data) {
    const overrides = new Map(data.questions.map((question) => [question.id, question]));
    const combined = baseQuestions.map((question) => overrides.get(question.id) || question);
    const original = new Set(baseQuestions.map((question) => question.id));
    combined.push(...data.questions.filter((question) => !original.has(question.id)));
    bank.questions = combined;
  }
  refreshBank(readData());

  app.post('/api/staff/login', auth.rateLimit((req) => req.body?.role === 'developer' ? 'developer' : 'teacher', 8), guarded(async (req, res) => {
    const { role, password } = req.body || {};
    if (!['teacher', 'developer'].includes(role) || typeof password !== 'string' || password.length > 256) {
      return fail(res, 401, auth.genericError);
    }
    if (role === 'developer') {
      if (!await auth.verifyPassword(password, await auth.developerCredential())) return fail(res, 401, auth.genericError);
      req.clearLoginLimit();
      const data = readData();
      record(data, { identity: { role } }, 'دخول المطوّر');
      saveData(data);
      return res.json({ token: auth.issueSession(role, 'developer'), profile: { name: 'المطوّر' } });
    }
    const hash = auth.fingerprint(password);
    const candidate = readData().teachers.find((teacher) => teacher.fingerprint === hash);
    if (!await auth.verifyPassword(password, candidate?.credential)) return fail(res, 401, auth.genericError);
    const data = readData();
    const teacher = data.teachers.find((item) => item.id === candidate.id && item.fingerprint === hash);
    if (!teacher || teacher.disabled || teacher.deletedAt) return fail(res, 401, auth.genericError);
    teacher.lastLoginAt = new Date().toISOString();
    record(data, { identity: { role } }, 'دخول مدرّس', teacher.id);
    saveData(data);
    req.clearLoginLimit();
    res.json({ token: auth.issueSession(role, teacher.id), profile: teacherSummary(teacher) });
  }));

  app.post('/api/staff/logout', (req, res) => {
    auth.logout(req);
    res.json({ ok: true });
  });

  app.get('/api/staff/teachers', developer, (req, res) => {
    res.json({ teachers: readData().teachers.filter((teacher) => !teacher.deletedAt).map(teacherSummary) });
  });

  app.post('/api/staff/teachers', developer, guarded(async (req, res) => {
    const name = clean(req.body?.name, 120);
    if (!name) return fail(res, 400, 'أدخل اسم المدرّس');
    const teacher = { id: randomUUID(), name, specialization: clean(req.body.specialization, 150),
      disabled: false, createdAt: new Date().toISOString(), studentIds: [] };
    if (Array.isArray(req.body.studentIds)) {
      const known = new Set(students.listAccounts().map((account) => account.id));
      teacher.studentIds = [...new Set(req.body.studentIds)].filter((id) => known.has(id));
    }
    const password = clean(req.body?.password, 257) || randomBytes(18).toString('base64url');
    const credential = await prepareTeacherPassword(password);
    if (!credential) return fail(res, 400, 'استخدم كلمة مرور من 6 إلى 256 محرفاً');
    if (credential.conflict) return fail(res, 409, 'كلمة المرور مستخدمة');
    const latest = readData();
    if (passwordInUse(latest, credential.fingerprint)) return fail(res, 409, 'كلمة المرور مستخدمة');
    Object.assign(teacher, credential);
    latest.teachers.push(teacher);
    record(latest, req, 'إنشاء حساب مدرّس', teacher.id);
    saveData(latest);
    res.status(201).json({ teacher: teacherSummary(teacher), password });
  }));

  app.post('/api/staff/teachers/:id', developer, guarded(async (req, res) => {
    const replacement = req.body?.resetPassword
      ? randomBytes(18).toString('base64url') : clean(req.body?.password, 257);
    const credential = replacement ? await prepareTeacherPassword(replacement) : null;
    if (replacement && !credential) return fail(res, 400, 'استخدم كلمة مرور من 6 إلى 256 محرفاً');
    if (credential?.conflict) return fail(res, 409, 'كلمة المرور مستخدمة');
    const data = readData();
    const teacher = data.teachers.find((item) => item.id === req.params.id && !item.deletedAt);
    if (!teacher) return fail(res, 404, 'حساب المدرّس غير موجود');
    if (credential && passwordInUse(data, credential.fingerprint, teacher.id)) return fail(res, 409, 'كلمة المرور مستخدمة');
    if (req.body.name !== undefined) {
      const name = clean(req.body.name, 120);
      if (!name) return fail(res, 400, 'أدخل اسم المدرّس');
      Object.assign(teacher, { name, specialization: clean(req.body.specialization, 150) });
    }
    if (typeof req.body.disabled === 'boolean') teacher.disabled = req.body.disabled;
    if (Array.isArray(req.body.studentIds)) {
      const known = new Set(students.listAccounts().map((account) => account.id));
      teacher.studentIds = [...new Set(req.body.studentIds)].filter((id) => known.has(id));
    }
    if (credential) Object.assign(teacher, credential);
    record(data, req, 'تحديث حساب مدرّس', teacher.id);
    saveData(data);
    if (teacher.disabled || replacement) auth.revoke('teacher', teacher.id);
    res.json({ teacher: teacherSummary(teacher), ...(replacement ? { password: replacement } : {}) });
  }));

  app.post('/api/staff/teachers/:id/delete', developer, (req, res) => {
    const data = readData();
    const teacher = data.teachers.find((item) => item.id === req.params.id);
    if (!teacher) return fail(res, 404, 'حساب المدرّس غير موجود');
    if (!teacher.deletedAt) {
      teacher.deletedAt = new Date().toISOString();
      teacher.disabled = true;
      record(data, req, 'حذف حساب مدرّس', teacher.id);
      saveData(data);
    }
    auth.revoke('teacher', teacher.id);
    res.json({ ok: true });
  });

  app.post('/api/staff/accounts/:id/delete', developer, (req, res) => {
    const id = req.params.id;
    const student = students.getStudent(id);
    if (!student) return fail(res, 404, 'الحساب غير موجود');
    students.archiveAccount(id);
    auth.revoke('student', id);
    if (!student.deletedAt) {
      const data = readData();
      record(data, req, 'حذف حساب طالب', id);
      saveData(data);
    }
    res.json({ ok: true });
  });

  app.get('/api/staff/accounts', staff, (req, res) => {
    const ids = scope(req, readData());
    res.json({ accounts: students.listAccounts().filter((account) => permitted(ids, account.id)) });
  });
  app.get('/api/staff/accounts/:id', staff, (req, res) => {
    if (!permitted(scope(req, readData()), req.params.id)) return fail(res, 404, 'الحساب غير موجود');
    const student = students.getStudent(req.params.id);
    if (!student || student.deletedAt) return fail(res, 404, 'الحساب غير موجود');
    res.json({ student });
  });
  app.post('/api/staff/accounts/status', developer, (req, res) => {
    const { id, disabled } = req.body || {};
    if (typeof id !== 'string' || typeof disabled !== 'boolean') return fail(res, 400, 'بيانات الحساب غير صالحة');
    const account = students.setAccountDisabled(id, disabled);
    if (!account) return fail(res, 404, 'الحساب غير موجود');
    if (disabled) auth.revoke('student', id);
    const data = readData();
    record(data, req, disabled ? 'إيقاف حساب طالب' : 'تفعيل حساب طالب', id);
    saveData(data);
    res.json({ account });
  });
  app.post('/api/staff/accounts/:id', developer, guarded(async (req, res) => {
    const result = await students.updateAccount(req.params.id, req.body || {});
    if (result.error) return fail(res, result.status, result.error);
    auth.revoke('student', req.params.id);
    const data = readData();
    record(data, req, 'تحديث حساب طالب', req.params.id);
    saveData(data);
    res.json(result);
  }));

  app.post('/api/support/tickets', auth.authenticate('student'), (req, res) => {
    const student = students.getStudent(req.identity.id);
    if (!student || student.disabled) return fail(res, 403, 'حساب الطالب غير متاح');
    const email = clean(req.body?.email, 254);
    const subject = clean(req.body?.subject, 150);
    const message = clean(req.body?.message, 3000);
    if (!subject || !message || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return fail(res, 400, 'أدخل الموضوع والسؤال وبريداً صالحاً إذا رغبت بالرد عبر البريد');
    }
    const ticket = { id: randomUUID(), studentId: student.id, name: student.name, number: student.number,
      email, subject, message, reply: '', status: 'open', unread: true, createdAt: new Date().toISOString() };
    const data = readData();
    data.tickets.unshift(ticket);
    saveData(data);
    res.status(201).json({ id: ticket.id });
  });
  app.post('/api/support/status', auth.authenticate('student'), (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 100) : [];
    res.json({ tickets: readData().tickets.filter((ticket) =>
      ticket.studentId === req.identity.id || (!ticket.studentId && ids.includes(ticket.id))) });
  });
  app.get('/api/staff/tickets', staff, (req, res) => {
    const data = readData();
    const ids = scope(req, data);
    res.json({ tickets: data.tickets.filter((ticket) => permitted(ids, ticket.studentId)) });
  });
  app.post('/api/staff/tickets/:id', staff, (req, res) => {
    const data = readData();
    const ticket = data.tickets.find((item) => item.id === req.params.id);
    if (!ticket || !permitted(scope(req, data), ticket.studentId)) return fail(res, 404, 'التذكرة غير موجودة');
    const { status } = req.body || {};
    if (status && !['open', 'pending', 'closed'].includes(status)) return fail(res, 400, 'حالة التذكرة غير صالحة');
    if (req.body?.reply !== undefined) ticket.reply = clean(req.body.reply, 3000);
    ticket.status = status || ticket.status || 'open';
    ticket.unread = false;
    record(data, req, 'تحديث تذكرة', ticket.id);
    saveData(data);
    res.json({ ticket });
  });

  app.get('/api/staff/questions', staff, (req, res) => {
    res.json({ questions: bank.questions.map((question) => ({ ...question, status: question.status || 'published' })) });
  });
  app.post('/api/staff/questions', staff, (req, res) => {
    const question = validateQuestion(req.body, bank, difficulties);
    if (!question) return fail(res, 400, 'أكمل بيانات السؤال وحدّد الإجابة الصحيحة وأدخل أربعة خيارات مختلفة');
    const id = req.body?.id || randomUUID();
    if (req.body?.id && !bank.questions.some((item) => item.id === id)) return fail(res, 404, 'السؤال غير موجود');
    const status = req.body?.status || 'published';
    if (!['published', 'archived', 'draft'].includes(status)) return fail(res, 400, 'حالة النشر غير صالحة');
    Object.assign(question, { id, status });
    const data = readData();
    data.questions = data.questions.filter((item) => item.id !== id);
    data.questions.push(question);
    record(data, req, 'حفظ سؤال (' + status + ')', id);
    saveData(data);
    refreshBank(data);
    res.status(req.body?.id ? 200 : 201).json({ question });
  });

  app.post('/api/staff/generate', staff, guarded(async (req, res) => {
    const { topicId, difficulty, count = 1 } = req.body || {};
    const topic = bank.topics.find((item) => item.id === topicId);
    if (!topic || !difficulties.includes(difficulty) || !Number.isInteger(count) || count < 1 || count > 5) {
      return fail(res, 400, 'اختر موضوعاً ومستوى وعدداً بين 1 و5');
    }
    const references = bank.questions.filter((item) => item.topicId === topicId && !['draft', 'archived'].includes(item.status))
      .slice(0, 4).map((item) => item.referenceContent);
    const abort = new AbortController();
    res.once('close', () => abort.abort());
    const result = await callGemini({ jsonMode: true, signal: abort.signal, maxOutputTokens: 2500,
      systemInstruction: 'صمّم أسئلة عربية تعليمية لمقرر مقدمة في الحاسوب. أرجع JSON فقط.',
      prompt: 'أنشئ ' + count + ' أسئلة متنوعة عن ' + topic.title + '؛ المفهوم: ' + clean(req.body?.concept, 150) +
        '؛ الصعوبة: ' + difficulty + '؛ المراجع: ' + JSON.stringify(references) +
        '. أرجع {"questions":[{"concept":"المفهوم","prompt":"السؤال","options":["أ","ب","ج","د"],"correctIndex":0,"referenceExplanation":"شرح"}]}.'
    });
    if (abort.signal.aborted) return;
    if (!result.ok) {
      const messages = {
        quota: 'بلغ Gemini حد الطلبات. أعد المحاولة لاحقاً أو أضف السؤال يدوياً.',
        model: 'نماذج Gemini المهيّأة غير متاحة. أضف السؤال يدوياً أو راجع المطوّر.'
      };
      return fail(res, ['quota', 'rateLimit'].includes(result.reason) ? 429 : 503,
        messages[result.reason] || result.error || 'تعذّر التوليد عبر Gemini. أعد المحاولة أو أضف السؤال يدوياً.');
    }
    const parsed = safeParseJson(result.text);
    const drafts = Array.isArray(parsed?.questions) && parsed.questions.length === count &&
      parsed.questions.map((item) => validateQuestion({ ...item, topicId, difficulty }, bank, difficulties));
    if (!drafts || drafts.some((draft) => !draft) ||
        new Set(drafts.map((draft) => draft.prompt)).size !== count) {
      return fail(res, 422, 'أعاد Gemini أسئلة ناقصة أو مكررة. جرّب التوليد مرة أخرى.');
    }
    res.json({ drafts });
  }));

  app.get('/api/staff/results', staff, (req, res) => {
    const data = readData();
    const ids = scope(req, data);
    const accounts = Object.values(students.readDb().students).filter((student) => permitted(ids, student.id));
    const assessments = accounts.flatMap((student) => (student.assessments || []).map((item) => ({
      ...item, studentId: student.id, name: student.name, number: student.number
    }))).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    const studentCount = accounts.filter((item) => !item.deletedAt).length;
    const activeStudents = accounts.filter((item) => !item.disabled).length;
    const activity = req.identity.role === 'developer' ? data.audit.slice(0, 10) :
      assessments.slice(0, 10).map((item) => ({ date: item.completedAt, action: 'اختبار مكتمل', item: item.name }));
    const active = accounts.filter((item) => !item.disabled && item.activeAssessment && !item.activeAssessment.completedAt &&
      Date.now() - Date.parse(item.activeAssessment.lastActivityAt) < 8 * 60 * 60 * 1000).map((item) => ({
      id: item.activeAssessment.id, topicId: item.activeAssessment.topicId, startedAt: item.activeAssessment.startedAt,
      name: item.name, number: item.number, level: item.activeAssessment.diagnostic?.diagnosedLevel, answers: item.activeAssessment.answers
    }));
    res.json({ assessments, active, activity, overview: {
      students: studentCount, activeStudents, suspendedStudents: studentCount - activeStudents,
      ...(ids === null ? { teachers: data.teachers.filter((item) => !item.deletedAt).length, activeTeachers: data.teachers.filter((item) => !item.disabled).length } : {}),
      questions: bank.questions.filter((item) => !['draft', 'archived'].includes(item.status)).length,
      completed: accounts.reduce((sum, item) => sum + (item.sessionsCompleted || 0), 0),
      activeAssessments: countActiveAssessments(ids),
      average: assessments.length ? Math.round(assessments.reduce((sum, item) => sum + item.percent, 0) / assessments.length) : null
    } });
  });

  app.get('/api/staff/system', developer, (req, res) => {
    students.readDb();
    readData();
    res.json({ gemini: getGeminiStatus(), backend: true, database: true, storage: 'JSON', sessionHours: 8 });
  });
  app.post('/api/staff/system/gemini', developer, guarded(async (req, res) => {
    await callGemini({ prompt: 'Reply with OK.' });
    res.json({ gemini: getGeminiStatus() });
  }));
  app.get('/api/staff/audit', developer, (req, res) => res.json({ entries: readData().audit }));

  app.get('/api/staff/backups', developer, (req, res) => {
    const files = fs.existsSync(backupsPath) ? fs.readdirSync(backupsPath) : [];
    res.json({ backups: files.filter((file) => protectedPaths.test(path.basename(file, '.json'))).map((file) => {
      const stat = fs.statSync(path.join(backupsPath, file));
      return { id: path.basename(file, '.json'), date: stat.mtime.toISOString(), bytes: stat.size };
    }).sort((a, b) => b.date.localeCompare(a.date)) });
  });
  app.post('/api/staff/backups', developer, (req, res) => res.status(201).json(makeBackup()));
  app.get('/api/staff/backups/:id', developer, (req, res) => {
    const file = path.join(backupsPath, req.params.id + '.json');
    if (!protectedPaths.test(req.params.id) || !fs.existsSync(file)) return fail(res, 404, 'النسخة غير موجودة');
    res.set('Cache-Control', 'no-store').download(file, 'smartquiz-backup-' + req.params.id + '.json');
  });
  app.post('/api/staff/backups/restore', developer, (req, res) => {
    const { confirm } = req.body || {};
    const snapshot = decryptBackup(req.body?.snapshot);
    if (!validBackup(snapshot, bank, difficulties)) return fail(res, 400, 'النسخة تالفة أو أُنشئت بمفتاح خادم مختلف');
    if (!confirm) return res.json({ valid: true, date: snapshot.date, students: Object.keys(snapshot.students.students).length });
    if (confirm !== 'استعادة') return fail(res, 400, 'أكّد الاستعادة');
    const previous = readData();
    const oldDb = students.readDb();
    const backup = makeBackup(previous);
    try {
      students.writeDb(snapshot.students);
      record(snapshot.staff, req, 'استعادة نسخة احتياطية', backup.id);
      saveData(snapshot.staff);
    } catch (error) {
      students.writeDb(oldDb);
      throw error;
    }
    for (const teacher of [...previous.teachers, ...snapshot.staff.teachers]) auth.revoke('teacher', teacher.id);
    for (const id of new Set([...Object.keys(oldDb.students), ...Object.keys(snapshot.students.students)])) auth.revoke('student', id);
    refreshBank(snapshot.staff);
    res.json({ restored: true, safetyBackup: backup.id });
  });
}

module.exports = { mountStaffRoutes };
