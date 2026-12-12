const fs = require('fs');
const path = require('path');
const identity = import('../shared/studentIdentity.mjs');

/**
 * Resolves a writable database path:
 * - When packaged, reuses server/data in a project checkout or stores data beside the executable
 * - Otherwise stores in server/data/students_db.json
 */
function getDbPath() {
  let baseDir = path.join(__dirname, 'data');
  if (process.pkg) {
    const executableDir = path.dirname(process.execPath);
    const projectData = path.join(executableDir, 'server', 'data');
    baseDir = fs.existsSync(projectData) ? projectData : executableDir;
  }
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }
  return path.join(baseDir, 'students_db.json');
}

function readDb() {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    return { students: Object.create(null) };
  }
  try {
    const raw = fs.readFileSync(dbPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed?.students || typeof parsed.students !== 'object' || Array.isArray(parsed.students)) throw new Error('Invalid student data');
    return { students: Object.assign(Object.create(null), parsed.students) };
  } catch (error) {
    throw new Error('تعذّر قراءة قاعدة بيانات الطلبة', { cause: error });
  }
}

function writeDb(db) {
  const dbPath = getDbPath();
  fs.writeFileSync(dbPath + '.tmp', JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(dbPath + '.tmp', dbPath);
}

function computeAchievements(student) {
  const list = [];
  if ((student.sessionsCompleted || 0) >= 1) {
    list.push({ id: 'first-session', title: 'البداية الذكية', icon: '🎯' });
  }
  if ((student.bestStreak || 0) >= 3) {
    list.push({ id: 'streak-3', title: 'سلسلة 3 إجابات', icon: '🔥' });
  }
  if ((student.xp || 0) >= 100) {
    list.push({ id: 'xp-100', title: 'نادي الـ 100 نقطة', icon: '⚡' });
  }
  if ((student.masteredConceptsCount || 0) >= 4) {
    list.push({ id: 'concept-master', title: 'متقن المفاهيم', icon: '🧠' });
  }
  if ((student.sessionsCompleted || 0) >= 3) {
    list.push({ id: 'persistent-learner', title: 'مثابر الحوسبة', icon: '🏆' });
  }
  return list;
}

async function upsertStudentSession(inputName, inputNumber) {
  const { normalizeStudentName, normalizeStudentNumber, studentNameKey, studentNameError, studentNumberError } = await identity;
  const name = normalizeStudentName(inputName);
  const number = normalizeStudentNumber(inputNumber);
  if (!name || !number) return { error: name ? studentNumberError : studentNameError, status: 400 };
  const db = readDb();
  const entries = Object.entries(db.students);
  const existing = entries.find(([, record]) => record.number === number);
  if (existing && studentNameKey(existing[1].name) !== studentNameKey(name)) {
    return { error: 'بيانات الطالب غير متطابقة.', status: 403 };
  }
  const legacy = entries.filter(([, record]) => !record.number && studentNameKey(record.name) === studentNameKey(name));
  if (!existing && legacy.length > 1) return { error: 'يرجى مراجعة الإدارة لربط سجل الطالب.', status: 409 };
  const [key, record] = existing || legacy[0] || ['student:' + number, null];
  if (record?.deletedAt) return { error: 'حساب الطالب غير متاح', status: 403 };
  if (record?.disabled) return { error: 'حساب الطالب موقوف', status: 403 };
  const now = new Date().toISOString();
  const student = record
    ? { ...record, id: key, number, legacyAccount: Boolean(record.legacyAccount || !record.number), lastSeenAt: now }
    : { id: key, name, number, createdAt: now, lastSeenAt: now, xp: 0, streak: 0, bestStreak: 0,
        sessionsCompleted: 0, topicMastery: {}, conceptStatus: {}, achievements: [] };
  db.students[key] = student;
  writeDb(db);
  return { student };
}

function getStudent(id) {
  return readDb().students[id] || null;
}

function syncStudentProgress(id, payload) {
  const db = readDb();
  const existing = db.students[id];
  if (!existing || existing.disabled) return null;
  const now = new Date().toISOString();

  const conceptStatus = payload.conceptStatus && typeof payload.conceptStatus === 'object' && !Array.isArray(payload.conceptStatus)
    ? payload.conceptStatus : existing.conceptStatus || {};
  const metric = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const masteredConceptsCount = Object.values(conceptStatus).filter(
    (s) => s === 'mastered'
  ).length;

  const updated = {
    ...existing,
    xp: Math.max(existing.xp || 0, metric(payload.xp)),
    streak: metric(payload.streak),
    bestStreak: Math.max(existing.bestStreak || 0, metric(payload.bestStreak)),
    sessionsCompleted: existing.sessionsCompleted || 0,
    topicMastery: { ...(existing.topicMastery || {}), ...(payload.topicMastery || {}) },
    conceptStatus,
    masteredConceptsCount,
    lastContext: payload.lastContext || existing.lastContext || 'campus',
    lastSeenAt: now
  };

  updated.achievements = computeAchievements(updated);
  db.students[id] = updated;
  writeDb(db);
  return updated;
}

function saveAssessment(id, active, completed) {
  const db = readDb();
  const student = db.students[id];
  if (!student || student.disabled) return null;
  student.activeAssessment = active;
  if (completed) {
    const history = student.assessments || [];
    if (!history.some((item) => item.id === completed.id)) {
      student.assessments = [...history, completed];
      student.sessionsCompleted = Math.max(active.previousCompleted + 1, student.sessionsCompleted || 0, student.assessments.length);
    }
  }
  writeDb(db);
  return student;
}

function countActiveAssessments(scope) {
  const now = Date.now();
  return Object.values(readDb().students).filter((student) =>
    !student.disabled && (scope === null || scope.has(student.id)) &&
    student.activeAssessment && !student.activeAssessment.completedAt &&
    now - Date.parse(student.activeAssessment.lastActivityAt) < 8 * 60 * 60 * 1000
  ).length;
}

function listStudents() {
  const db = readDb();
  return Object.values(db.students)
    .filter((student) => !student.disabled)
    .sort((a, b) => (b.xp || 0) - (a.xp || 0))
    .slice(0, 30)
    .map(({ name, xp, achievements, bestStreak, sessionsCompleted }) => ({ name: name.split(/\s+/)[0], xp, achievements, bestStreak, sessionsCompleted }));
}

function accountSummary(student) {
  const { id, name, number, disabled, createdAt, lastSeenAt, sessionsCompleted, topicMastery } = student;
  const levels = Object.values(topicMastery || {});
  return { id, name, number, disabled: Boolean(disabled), createdAt, lastSeenAt,
    sessionsCompleted: sessionsCompleted || 0, level: student.assessments?.at(-1)?.level || levels.at(-1)?.lastLevel };
}

async function updateAccount(id, changes) {
  const { normalizeStudentName, normalizeStudentNumber, studentNameError, studentNumberError } = await identity;
  const db = readDb();
  const student = db.students[id];
  if (!student || student.deletedAt) return { status: 404, error: 'الحساب غير موجود' };
  const name = normalizeStudentName(changes.name);
  const number = normalizeStudentNumber(changes.number);
  if (!name || !number) return { status: 400, error: name ? studentNumberError : studentNameError };
  if (Object.values(db.students).some((item) => item.id !== id && item.number === number)) {
    return { status: 409, error: 'رقم الطالب مستخدم بالفعل' };
  }
  Object.assign(student, { name, number, legacyAccount: Boolean(student.legacyAccount || !student.number) });
  writeDb(db);
  return { account: accountSummary(student) };
}

function listAccounts() {
  return Object.values(readDb().students).filter((student) => !student.deletedAt).map(accountSummary);
}

function setAccountDisabled(id, disabled) {
  const db = readDb();
  const account = db.students[id];
  if (!account || account.deletedAt) return null;
  account.disabled = disabled;
  writeDb(db);
  return accountSummary(account);
}

function archiveAccount(id) {
  const db = readDb();
  const account = db.students[id];
  if (!account) return false;
  if (!account.deletedAt) {
    account.deletedAt = new Date().toISOString();
    account.disabled = true;
    writeDb(db);
  }
  return true;
}

module.exports = {
  archiveAccount,
  listAccounts,
  readDb,
  writeDb,
  getStudent,
  updateAccount,
  saveAssessment,
  countActiveAssessments,
  setAccountDisabled,
  getDbPath,
  upsertStudentSession,
  syncStudentProgress,
  listStudents
};
