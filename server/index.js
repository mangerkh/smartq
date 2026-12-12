const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const { randomUUID } = require('node:crypto');

// Load .env from next to .exe (if packaged) or project root
const localEnvPath = process.pkg
  ? path.join(path.dirname(process.execPath), '.env')
  : path.join(__dirname, '..', '.env');
const bundledEnvPath = path.join(__dirname, '..', '.env');
require('dotenv').config({
  path: fs.existsSync(localEnvPath) ? localEnvPath : bundledEnvPath
});

const express = require('express');
const cors = require('cors');
const { callGemini, safeParseJson, getGeminiStatus } = require('./geminiClient');
const studentsDb = require('./studentsDb');
const { mountStaffRoutes } = require('./staff');
const auth = require('./auth');
const requireStudent = auth.authenticate('student');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use('/api/staff/backups/restore', express.json({ limit: '30mb' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/staff', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api/students', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const bankPath = path.join(__dirname, 'data', 'questions.json');
const questionBank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));

const DIFFICULTY_ORDER = ['beginner', 'intermediate', 'advanced'];
mountStaffRoutes(app, questionBank, DIFFICULTY_ORDER, studentsDb.countActiveAssessments);
const DIFFICULTY_LABELS = {
  beginner: 'مبتدئ',
  intermediate: 'متوسط',
  advanced: 'متقدم'
};

const CONTEXT_LABELS = {
  commuting: 'أثناء التنقل والمواصلات (جلسة خاطفة)',
  campus: 'في الحرم الجامعي (مراجعة بين المحاضرات)',
  'deep-study': 'تركيز عميق (دراسة منزلية مفصلة)',
  'exam-crunch': 'استعداد سريع للامتحان (أسئلة مركزة)'
};

const LEVEL_RULES = [
  { range: '0–2 من 5', min: 0, max: 2, label: 'يحتاج إلى دعم', targetDifficulty: 'beginner', color: 'rose' },
  { range: '3–4 من 5', min: 3, max: 4, label: 'متوسط', targetDifficulty: 'intermediate', color: 'amber' },
  { range: '5 من 5', min: 5, max: 5, label: 'متقدم', targetDifficulty: 'advanced', color: 'cyan' }
];

function publishedQuestions() {
  return questionBank.questions.filter((question) => !['draft', 'archived'].includes(question.status));
}

function findQuestion(id) {
  return questionBank.questions.find((q) => q.id === id);
}

function sanitizeQuestion(q) {
  return {
    id: q.id,
    topicId: q.topicId,
    difficulty: q.difficulty,
    difficultyLabel: DIFFICULTY_LABELS[q.difficulty],
    bloom: q.bloom,
    concept: q.concept,
    prompt: q.prompt,
    options: q.options
  };
}

function describeContextForPrompt(context = {}) {
  const mode = CONTEXT_LABELS[context.mobility] || CONTEXT_LABELS.campus;
  const device = context.deviceType === 'mobile' ? 'هاتف محمول (شاشة صغيرة)' : 'حاسوب/شاشة عريضة';
  const battery =
    context.batteryLevel != null ? `البطارية ${context.batteryLevel}%` : '';
  return `السياق النقال الحالي للطالب: ${mode} • الجهاز: ${device} ${battery}`.trim();
}

function pickDiagnosticQuestions(topicId) {
  const pool =
    topicId === 'all'
      ? publishedQuestions()
      : publishedQuestions().filter((q) => q.topicId === topicId);

  const beginners = pool.filter((q) => q.difficulty === 'beginner');
  const intermediates = pool.filter((q) => q.difficulty === 'intermediate');
  const advanceds = pool.filter((q) => q.difficulty === 'advanced');

  const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

  const selected = [
    ...shuffle(beginners).slice(0, 2),
    ...shuffle(intermediates).slice(0, 2),
    ...shuffle(advanceds).slice(0, 1)
  ];

  return selected.map(sanitizeQuestion);
}

function pickNextAdaptiveQuestion(topicId, targetDifficulty, usedIds = []) {
  const usedSet = new Set(usedIds);
  const pool =
    topicId === 'all'
      ? publishedQuestions()
      : publishedQuestions().filter((q) => q.topicId === topicId);

  const idx = DIFFICULTY_ORDER.indexOf(targetDifficulty);
  const searchOrder = [
    targetDifficulty,
    DIFFICULTY_ORDER[Math.min(2, idx + 1)],
    DIFFICULTY_ORDER[Math.max(0, idx - 1)],
    ...DIFFICULTY_ORDER
  ];

  for (const diff of searchOrder) {
    const candidates = pool.filter((q) => q.difficulty === diff && !usedSet.has(q.id));
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      return sanitizeQuestion(picked);
    }
  }
  return null;
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    project: 'SmartQuiz AI',
    course: questionBank.course,
    academicYear: questionBank.academicYear,
    author: 'محمد محسن موسى',
    supervisor: 'د.م. عبدالعزيز عصام خليل',
    geminiConfigured: getGeminiStatus().configured,
    stats: {
      topicsCount: questionBank.topics.length,
      totalQuestions: publishedQuestions().length,
      byDifficulty: {
        beginner: publishedQuestions().filter((q) => q.difficulty === 'beginner').length,
        intermediate: publishedQuestions().filter((q) => q.difficulty === 'intermediate').length,
        advanced: publishedQuestions().filter((q) => q.difficulty === 'advanced').length
      }
    },
    adaptationRules: LEVEL_RULES
  });
});

// Student Profile & Achievements Lightweight JSON Database
app.post('/api/students/login', auth.rateLimit('student', 30), (req, res, next) => {
  const { name, number } = req.body || {};
  studentsDb.upsertStudentSession(name, number).then(({ student, error, status }) => {
    if (!student) return res.status(status).json({ error });
    req.clearLoginLimit();
    const { id, xp, streak, bestStreak, sessionsCompleted, topicMastery, conceptStatus, achievements } = student;
    res.json({ token: auth.issueSession('student', id), student: {
      id, name: student.name, number: student.number, xp, streak, bestStreak, sessionsCompleted, topicMastery, conceptStatus, achievements
    } });
  }).catch(next);
});

app.post('/api/students/sync', requireStudent, (req, res) => {
  const student = studentsDb.syncStudentProgress(req.identity.id, req.body || {});
  if (!student) return res.status(403).json({ error: 'حساب الطالب موقوف' });
  res.json({ synced: true, student: { achievements: student.achievements } });
});

app.get('/api/students/leaderboard', requireStudent, (req, res) => {
  res.json({ students: studentsDb.listStudents() });
});

// Adaptive Misconception Clinic (Item 7: targeted concept mastery)
app.post('/api/ai/concept-clinic', requireStudent, async (req, res) => {
  const { concept, questionId, simulateOffline = false, context = {} } = req.body || {};
  const q =
    (questionId && findQuestion(questionId)) ||
    publishedQuestions().find((item) => item.concept === concept) ||
    publishedQuestions()[0];

  const systemInstruction =
    'أنت عيادة مفاهيم ذكية في مقرر «مقدمة في الحاسوب». اشرح المفهوم المختار بتشبيه بصري مبدع وقصير، ثم صغ سؤال تحقق سريع من 4 خيارات لقياس إتقان الطالب فوراً. أجب بصيغة JSON صالحة فقط.';

  const prompt = `
${describeContextForPrompt(context)}
المفهوم المستهدف: ${q.concept}
المحتوى المرجعي: ${q.referenceContent}
التفسير المرجعي: ${q.referenceExplanation}

أرجع JSON بالمفاتيح التالية فقط:
{
  "analogyTitle": "عنوان تشبيهي جذاب قصير",
  "visualLesson": "شرح مبدع ومختصر في 3 جمل يربط المفهوم بتشبيه واقعي",
  "drillPrompt": "سؤال تحقق تطبيقي قصير ومختلف الصياغة عن السؤال الأصلي",
  "options": ["خيار 1", "خيار 2", "خيار 3", "خيار 4"],
  "correctIndex": 0,
  "drillFeedback": "توضيح سريع عند الحل"
}`;

  const ai = await callGemini({
    prompt,
    systemInstruction,
    jsonMode: true,
    simulateOffline
  });

  if (ai.ok) {
    const parsed = safeParseJson(ai.text);
    if (
      parsed &&
      parsed.visualLesson &&
      parsed.drillPrompt &&
      Array.isArray(parsed.options) &&
      parsed.options.length === 4
    ) {
      return res.json({
        source: 'gemini',
        model: ai.model,
        concept: q.concept,
        questionId: q.id,
        analogyTitle: parsed.analogyTitle || q.concept,
        visualLesson: parsed.visualLesson,
        drillPrompt: parsed.drillPrompt,
        options: parsed.options,
        correctIndex: Math.max(0, Math.min(3, Number(parsed.correctIndex) || 0)),
        drillFeedback: parsed.drillFeedback || q.referenceExplanation
      });
    }
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    concept: q.concept,
    questionId: q.id,
    analogyTitle: `مختبر ترسيخ: ${q.concept}`,
    visualLesson: `${q.referenceContent} — ${q.referenceExplanation}`,
    drillPrompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    drillFeedback: q.referenceExplanation
  });
});

// Serve Project PDF Guide
app.get('/api/project-pdf', (req, res) => {
  const externalPdf = process.pkg
    ? path.join(path.dirname(process.execPath), 'SmartQuiz-AI-Project-Guide.pdf')
    : null;
  const bundledPdf = path.join(__dirname, '..', 'SmartQuiz-AI-Project-Guide.pdf');
  const pdfPath = externalPdf && fs.existsSync(externalPdf) ? externalPdf : bundledPdf;
  if (!fs.existsSync(pdfPath)) {
    return res.status(404).json({ error: 'ملف الدليل PDF غير متوفر حالياً' });
  }
  res.download(pdfPath, 'SmartQuiz-AI-Project-Guide.pdf');
});

app.get('/api/topics', (req, res) => {
  const topics = questionBank.topics.map((t) => {
    const qs = publishedQuestions().filter((q) => q.topicId === t.id);
    return {
      ...t,
      questionCount: qs.length,
      levels: {
        beginner: qs.filter((q) => q.difficulty === 'beginner').length,
        intermediate: qs.filter((q) => q.difficulty === 'intermediate').length,
        advanced: qs.filter((q) => q.difficulty === 'advanced').length
      }
    };
  });
  res.json({ course: questionBank.course, topics });
});

app.get('/api/bank', (req, res) => {
  res.json({
    course: questionBank.course,
    topics: questionBank.topics,
    questions: publishedQuestions().map(sanitizeQuestion),
    adaptationRules: LEVEL_RULES
  });
});

app.get('/api/study/cards', requireStudent, (req, res) => {
  const unique = new Map();
  for (const question of publishedQuestions()) {
    if (!unique.has(question.concept)) unique.set(question.concept, question);
    if (unique.size >= 12) break;
  }
  const cards = [...unique.values()].map((question) => ({
    id: question.id, concept: question.concept, bloom: question.bloom,
    difficultyLabel: DIFFICULTY_LABELS[question.difficulty], prompt: 'كيف تشرح مفهوم «' + question.concept + '»؟',
    answerText: question.referenceContent, referenceExplanation: 'مراجعة المفهوم من المرجع التعليمي.'
  }));
  res.json({ cards });
});

app.post('/api/quiz/diagnostic', requireStudent, (req, res) => {
  const { topicId = 'hardware-architecture' } = req.body || {};
  const student = studentsDb.getStudent(req.identity.id);
  if (!student || student.disabled) return res.status(403).json({ error: 'حساب الطالب موقوف' });
  const questions = pickDiagnosticQuestions(topicId);
  if (!questions.length) return res.status(404).json({ error: 'لا توجد أسئلة منشورة لهذا الموضوع' });
  const startedAt = new Date().toISOString();
  const assessment = {
    id: randomUUID(), topicId, startedAt, lastActivityAt: startedAt,
    previousCompleted: student.sessionsCompleted || 0, questionIds: questions.map((question) => question.id),
    answers: [], followups: []
  };
  studentsDb.saveAssessment(student.id, assessment);
  res.json({ assessmentId: assessment.id, questions });
});

function assessmentFor(req, res) {
  const student = studentsDb.getStudent(req.identity.id);
  const active = student?.activeAssessment;
  const id = req.body?.assessmentId;
  if (!student || student.disabled || (id ? active?.id !== id : !student.legacyAccount || Boolean(active))) {
    res.status(409).json({ error: 'تعذّر استئناف هذا الاختبار. ابدأ جلسة جديدة من صفحة الموضوعات.' });
    return false;
  }
  return id ? active : null;
}

function assessmentAnswer(question, selectedIndex, phase, transition) {
  return {
    questionId: question.id, topicId: question.topicId, difficulty: question.difficulty,
    concept: question.concept, correct: Number(selectedIndex) === question.correctIndex,
    phase, ...(transition ? { transition } : {})
  };
}

function saveAssessmentStep(req, active, finished) {
  active.lastActivityAt = new Date().toISOString();
  if (!finished) return studentsDb.saveAssessment(req.identity.id, active);
  active.completedAt = active.lastActivityAt;
  const total = active.answers.length;
  const correct = active.answers.filter((answer) => answer.correct).length;
  const completed = {
    id: active.id, topicId: active.topicId, startedAt: active.startedAt, completedAt: active.completedAt,
    level: active.diagnostic.diagnosedLevel, total, correct, incorrect: total - correct,
    percent: Math.round(correct * 100 / total), durationSeconds: Math.max(0,
      Math.round((Date.parse(active.completedAt) - Date.parse(active.startedAt)) / 1000)), answers: active.answers
  };
  return studentsDb.saveAssessment(req.identity.id, active, completed);
}

app.post('/api/quiz/hint', requireStudent, async (req, res) => {
  const { questionId, simulateOffline = false, context = {} } = req.body || {};
  const q = findQuestion(questionId);
  if (!q) {
    return res.status(404).json({ error: 'السؤال غير موجود في البنك المرجعي' });
  }

  const systemInstruction =
    'أنت مرشد أكاديمي ذكي في مقرر «مقدمة في الحاسوب». قدّم تلميحاً تعليمياً قصيراً باللغة العربية الفصحى السليمة يساعد الطالب على التفكير دون كشف رقم الإجابة الصحيحة أو نصها مباشرة.';
  const prompt = `${describeContextForPrompt(context)}\nالسؤال: ${q.prompt}\nالمفهوم: ${q.concept}\nالمحتوى المرجعي: ${q.referenceContent}\nاكتب تلميحاً موجزاً في جملتين فقط يناسب السياق الحالي دون الإفصاح عن الإجابة الصحيحة.`;

  const ai = await callGemini({ prompt, systemInstruction, simulateOffline });
  if (ai.ok) {
    return res.json({
      source: 'gemini',
      model: ai.model,
      hint: ai.text
    });
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    hint: `تذكير مرجعي (${q.concept}): ${q.referenceContent}`
  });
});

app.post('/api/quiz/grade-diagnostic', requireStudent, (req, res) => {
  const active = assessmentFor(req, res);
  if (active === false) return;
  if (active?.diagnostic) return res.json(active.diagnostic);
  const { answers = [], context = {} } = req.body || {};
  const topicId = active?.topicId || req.body?.topicId || 'hardware-architecture';
  if (active && (!Array.isArray(answers) || answers.length !== active.questionIds.length ||
      new Set(answers.map((item) => item?.questionId)).size !== answers.length ||
      answers.some((item) => !active.questionIds.includes(item?.questionId) ||
        !Number.isInteger(item.selectedIndex) || item.selectedIndex < 0 || item.selectedIndex > 3))) {
    return res.status(400).json({ error: 'أجب على جميع أسئلة هذه الجلسة' });
  }

  if (!Array.isArray(answers) || answers.length === 0) {
    return res.status(400).json({ error: 'لم يتم إرسال إجابات للتصحيح' });
  }

  let score = 0;
  const results = [];
  const weakConcepts = [];
  const bloomStats = {
    تذكر: { total: 0, correct: 0 },
    فهم: { total: 0, correct: 0 },
    تطبيق: { total: 0, correct: 0 }
  };

  for (const item of answers) {
    const q = findQuestion(item.questionId);
    if (!q) continue;
    const isCorrect = Number(item.selectedIndex) === q.correctIndex;
    if (isCorrect) score += 1;
    else {
      weakConcepts.push({
        questionId: q.id,
        concept: q.concept,
        difficulty: q.difficulty,
        referenceContent: q.referenceContent,
        referenceExplanation: q.referenceExplanation
      });
    }

    if (bloomStats[q.bloom]) {
      bloomStats[q.bloom].total += 1;
      if (isCorrect) bloomStats[q.bloom].correct += 1;
    }

    results.push({
      questionId: q.id,
      prompt: q.prompt,
      options: q.options,
      concept: q.concept,
      bloom: q.bloom,
      difficulty: q.difficulty,
      difficultyLabel: DIFFICULTY_LABELS[q.difficulty],
      selectedIndex: item.selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      referenceContent: q.referenceContent,
      referenceExplanation: q.referenceExplanation
    });
  }

  const rule =
    LEVEL_RULES.find((r) => score >= r.min && score <= r.max) || LEVEL_RULES[0];

  // Context-Aware calibration note
  let effectiveTarget = rule.targetDifficulty;
  let contextNote = '';
  if (context.mobility === 'exam-crunch' && score >= 3 && effectiveTarget === 'intermediate') {
    effectiveTarget = 'advanced';
    contextNote = ' وبسبب تفعيل سياق «الاستعداد للامتحان»، تم رفع نقطة الانطلاق لتحدّي الأسئلة التطبيقية.';
  } else if (context.mobility === 'commuting') {
    contextNote = ' وبسبب «وضع التنقل النقال»، تم تفعيل الشروحات الخاطفة والقراءة الصوتية التلقائية.';
  }

  const usedIds = results.map((r) => r.questionId);
  const firstFollowup = pickNextAdaptiveQuestion(topicId, effectiveTarget, usedIds);

  const evaluation = {
    gradedBy: 'programmatic-bank',
    score,
    total: results.length,
    diagnosedLevel: rule.label,
    levelColor: rule.color,
    ruleApplied: `نتيجتك التشخيصية ${score} من ${results.length} (${rule.range}) ← تصنيفك المبدئي «${rule.label}» وضبط المتابعة على «${DIFFICULTY_LABELS[effectiveTarget]}».${contextNote}`,
    targetDifficulty: effectiveTarget,
    targetDifficultyLabel: DIFFICULTY_LABELS[effectiveTarget],
    bloomStats,
    weakConcepts,
    results,
    firstFollowup
  };
  if (active) {
    active.diagnostic = evaluation;
    active.answers = answers.map((item) => assessmentAnswer(findQuestion(item.questionId), item.selectedIndex, 'diagnostic'));
    saveAssessmentStep(req, active, !firstFollowup);
  }
  res.json(evaluation);
});

app.post('/api/quiz/answer-followup', requireStudent, (req, res) => {
  const active = assessmentFor(req, res);
  if (active === false) return;
  let {
    topicId = 'hardware-architecture',
    questionId,
    selectedIndex,
    currentDifficulty = 'intermediate',
    usedIds = [],
    stepNumber = 1,
    maxFollowups = 4,
    context = {},
    responseTimeMs = 15000
  } = req.body || {};

  if (active) {
    const previous = active.followups.find((answer) => answer.questionId === questionId);
    if (previous) return res.json(previous);
    const expected = active.followups.length ? active.followups.at(-1).nextQuestion : active.diagnostic?.firstFollowup;
    if (!expected || expected.id !== questionId || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      return res.status(400).json({ error: 'الإجابة لا تنتمي إلى السؤال الحالي' });
    }
    topicId = active.topicId;
    currentDifficulty = expected.difficulty;
    usedIds = active.answers.map((answer) => answer.questionId);
    stepNumber = active.followups.length + 1;
    maxFollowups = 4;
  }
  const q = findQuestion(questionId);
  if (!q) {
    return res.status(404).json({ error: 'السؤال المرجعي غير موجود' });
  }

  const isCorrect = Number(selectedIndex) === q.correctIndex;
  const idx = DIFFICULTY_ORDER.indexOf(currentDifficulty);
  const isFast = Number(responseTimeMs) <= 10000;
  const isSlow = Number(responseTimeMs) >= 32000;
  const mobilityLabel = CONTEXT_LABELS[context.mobility] || 'السياق العام';

  let nextDifficulty = currentDifficulty;
  let adaptationReason = '';
  let contextTrigger = '';

  if (isCorrect) {
    if (context.mobility === 'exam-crunch' && idx === 0 && isFast) {
      nextDifficulty = 'advanced';
      contextTrigger = 'سياق الامتحان + استجابة خاطفة (<10ث)';
      adaptationReason = `إجابة صحيحة سريعة في وضع الاستعداد للامتحان ← قفزة ذكية إلى المستوى «متقدم» لاختبار الجاهزية القصوى.`;
    } else if (idx < 2) {
      nextDifficulty = DIFFICULTY_ORDER[idx + 1];
      contextTrigger = isFast ? 'إتقان سريع + سياق نشط' : mobilityLabel;
      adaptationReason = `إجابة صحيحة (${isFast ? 'بثقة وسرعة عالية' : 'بدقة'}) ضمن «${mobilityLabel}» ← ترقية الصعوبة إلى «${DIFFICULTY_LABELS[nextDifficulty]}».`;
    } else {
      nextDifficulty = 'advanced';
      contextTrigger = 'تثبيت القمة + السياق النقال';
      adaptationReason = `تألق متواصل في المستوى المتقدم ضمن «${mobilityLabel}» ← تقديم تحدٍ تطبيقي جديد.`;
    }
  } else {
    if (idx > 0) {
      nextDifficulty = DIFFICULTY_ORDER[idx - 1];
      contextTrigger = context.mobility === 'commuting' ? 'تخفيف الحمل في وضع التنقل' : isSlow ? 'تردد زمني + تصحيح مسار' : mobilityLabel;
      adaptationReason = `خطأ في «${q.concept}» ${context.mobility === 'commuting' ? 'أثناء التنقل' : ''} ← تكييف المسار إلى «${DIFFICULTY_LABELS[nextDifficulty]}» مع تغذية راجعة مبسطة لترسيخ الفكرة.`;
    } else {
      nextDifficulty = 'beginner';
      contextTrigger = 'دعم تأسيسي واعي بالسياق';
      adaptationReason = `دعم فوري في «${q.concept}» ← التثبيت على المستوى التأسيسي وتبسيط الشرح حسب سياقك الحالي.`;
    }
  }

  const updatedUsed = Array.from(new Set([...usedIds, q.id]));
  const hasMore = stepNumber < maxFollowups;
  const nextQuestion = hasMore
    ? pickNextAdaptiveQuestion(topicId, nextDifficulty, updatedUsed)
    : null;

  const evaluation = {
    gradedBy: 'programmatic-bank',
    questionId: q.id,
    concept: q.concept,
    bloom: q.bloom,
    difficulty: q.difficulty,
    difficultyLabel: DIFFICULTY_LABELS[q.difficulty],
    selectedIndex: Number(selectedIndex),
    correctIndex: q.correctIndex,
    correctOptionText: q.options[q.correctIndex],
    selectedOptionText: q.options[Number(selectedIndex)] || 'لم يُحدد',
    isCorrect,
    responseTimeSec: Math.max(1, Math.round(Number(responseTimeMs) / 1000)),
    referenceContent: q.referenceContent,
    referenceExplanation: q.referenceExplanation,
    nextDifficulty,
    nextDifficultyLabel: DIFFICULTY_LABELS[nextDifficulty],
    adaptationReason,
    contextTrigger,
    nextQuestion,
    completed: !nextQuestion
  };
  if (active) {
    active.followups.push(evaluation);
    active.answers.push(assessmentAnswer(q, selectedIndex, 'followup', { nextDifficulty, reason: adaptationReason }));
    saveAssessmentStep(req, active, evaluation.completed);
  }
  res.json(evaluation);
});

app.post('/api/ai/explain', requireStudent, async (req, res) => {
  const { questionId, selectedIndex, simulateOffline = false, context = {} } = req.body || {};
  const student = studentsDb.getStudent(req.identity.id);
  const answered = student?.activeAssessment?.answers?.some((answer) => answer.questionId === questionId);
  if (!answered && !(student?.legacyAccount && !student.activeAssessment)) {
    return res.status(403).json({ error: 'يصبح شرح الإجابة متاحاً بعد الإجابة عن السؤال' });
  }
  const q = findQuestion(questionId);
  if (!q) {
    return res.status(404).json({ error: 'السؤال غير موجود' });
  }

  const isCorrect = Number(selectedIndex) === q.correctIndex;
  const chosenText = q.options[Number(selectedIndex)] || 'غير محدد';
  const correctText = q.options[q.correctIndex];

  const styleHint =
    context.mobility === 'commuting'
      ? 'اجعل الشرح خاطفاً جداً (جملتان قصيرتان واضحتان مناسبتان للقراءة الصوتية أثناء التنقل).'
      : context.mobility === 'deep-study'
      ? 'قدّم شرحاً تحليلياً معمقاً مع تشبيه حاسوبي واضح وربط عملي.'
      : context.mobility === 'exam-crunch'
      ? 'ركّز على فخ الامتحان الشائع وكيفية تمييز الخيار الصحيح في 5 ثوانٍ.'
      : 'قدّم شرحاً متوازناً وواضحاً يناسب شاشة الهاتف.';

  const systemInstruction =
    'أنت مدرس جامعي متخصص في مقرر «مقدمة في الحاسوب» وتدعم التعلم النقال الواعي بالسياق. اشرح سبب صحة أو خطأ إجابة الطالب بلغة عربية فصحى سليمة دون دمج كلمات إنجليزية ملتصقة بكلمات عربية. اعتمد على المحتوى المرجعي وأجب بصيغة JSON صالحة فقط.';

  const prompt = `
${describeContextForPrompt(context)}
توجيه الأسلوب: ${styleHint}
السؤال: ${q.prompt}
المفهوم: ${q.concept}
مستوى بلوم: ${q.bloom}
إجابة الطالب: ${chosenText} (${isCorrect ? 'صحيحة' : 'خاطئة'})
الإجابة المرجعية المعتمدة برمجياً: ${correctText}
المحتوى المرجعي المعتمد: ${q.referenceContent}

أرجع JSON بالمفاتيح التالية فقط:
{
  "explanation": "تفسير واضح يتبع توجيه الأسلوب السياقي",
  "goldenRule": "قاعدة ذهبية من جملة واحدة يسهل حفظها",
  "microTip": "تطبيق عملي أو تنبيه امتحاني سريع"
}`;

  const ai = await callGemini({
    prompt,
    systemInstruction,
    jsonMode: true,
    simulateOffline
  });

  if (ai.ok) {
    const parsed = safeParseJson(ai.text);
    if (parsed && parsed.explanation) {
      return res.json({
        source: 'gemini',
        model: ai.model,
        explanation: parsed.explanation,
        goldenRule: parsed.goldenRule || q.referenceContent,
        microTip: parsed.microTip || 'راجع المفهوم في بطاقات التنقل السريعة.',
        referenceExplanation: q.referenceExplanation,
        referenceContent: q.referenceContent
      });
    }
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    fallbackReason: ai.error || 'تعذر الاتصال بالخادم الذكي',
    explanation: q.referenceExplanation,
    goldenRule: q.referenceContent,
    microTip: isCorrect
      ? 'ممتاز! واصل التدرج إلى أسئلة تطبيقية أعلى.'
      : 'أعد قراءة المفهوم المرجعي ثم جرّب سؤال المتابعة التالي.',
    referenceExplanation: q.referenceExplanation,
    referenceContent: q.referenceContent
  });
});

app.post('/api/ai/generate-followup', auth.authenticate('student', 'teacher', 'developer'), async (req, res) => {
  const {
    topicId = 'hardware-architecture',
    difficulty = 'intermediate',
    weakConcept = '',
    simulateOffline = false
  } = req.body || {};

  const topic = questionBank.topics.find((t) => t.id === topicId) || questionBank.topics[0];
  const sampleRefs = publishedQuestions()
    .filter((q) => q.topicId === topic.id)
    .slice(0, 4)
    .map((q) => `- ${q.concept}: ${q.referenceContent}`)
    .join('\n');

  const systemInstruction =
    'أنت مصمم أسئلة اختبارات تكيفية جامعية في مقرر «مقدمة في الحاسوب». صغ سؤالاً تدريبياً جديداً قصيراً ومرتبطاً بالمحتوى المرجعي وبمستوى الصعوبة المطلوب بالعربية الفصحى السليمة. أجب بصيغة JSON صالحة فقط.';

  const prompt = `
الموضوع: ${topic.title}
المستوى المطلوب: ${DIFFICULTY_LABELS[difficulty] || 'متوسط'}
نقطة التركيز: ${weakConcept || topic.description}
المحتوى المرجعي:
${sampleRefs}

أرجع JSON بالمفاتيح التالية فقط:
{
  "prompt": "نص سؤال واضح ومختصر ومناسب لشاشة الهاتف",
  "options": ["خيار 1", "خيار 2", "خيار 3", "خيار 4"],
  "correctIndex": 0,
  "concept": "اسم المفهوم المختبر",
  "explanation": "تفسير مرجعي قصير للإجابة الصحيحة"
}`;

  const ai = await callGemini({
    prompt,
    systemInstruction,
    jsonMode: true,
    simulateOffline
  });

  if (ai.ok) {
    const parsed = safeParseJson(ai.text);
    if (
      parsed &&
      parsed.prompt &&
      Array.isArray(parsed.options) &&
      parsed.options.length === 4 &&
      typeof parsed.correctIndex === 'number'
    ) {
      return res.json({
        source: 'gemini',
        model: ai.model,
        verificationStatus: 'pending-review',
        question: {
          id: `ai-gen-${Date.now()}`,
          topicId: topic.id,
          difficulty,
          difficultyLabel: DIFFICULTY_LABELS[difficulty] || 'متوسط',
          bloom: difficulty === 'beginner' ? 'فهم' : 'تطبيق',
          concept: parsed.concept || weakConcept || topic.shortTitle,
          prompt: parsed.prompt,
          options: parsed.options,
          correctIndex: Math.max(0, Math.min(3, parsed.correctIndex)),
          referenceExplanation: parsed.explanation || 'سؤال تدريبي مقترح من الذكاء الاصطناعي.'
        }
      });
    }
  }

  return res.status(503).json({
    source: 'offline',
    offlineSimulated: Boolean(ai.offlineSimulated),
    error: ai.error || 'توليد سؤال جديد يتطلب اتصالاً نشطاً بخدمة Gemini؛ يمكنك الاعتماد على بنك الأسئلة المرجعي المحلي.'
  });
});

app.post('/api/ai/tutor-chat', requireStudent, async (req, res) => {
  const { questionId, userMessage, simulateOffline = false, context = {} } = req.body || {};
  const q = findQuestion(questionId);
  if (!q) {
    return res.status(404).json({ error: 'السؤال غير موجود' });
  }

  const systemInstruction =
    'أنت المرشد الذكي داخل تطبيق SmartQuiz AI لمقرر «مقدمة في الحاسوب». أجب بالعربية الفصحى السليمة بأسلوب موجز في 3 أسطر كحد أقصى بما يلائم السياق النقال، مع الالتزام بالمحتوى المرجعي.';
  const prompt = `
${describeContextForPrompt(context)}
السؤال الحالي: ${q.prompt}
المفهوم: ${q.concept}
المحتوى المرجعي: ${q.referenceContent}
التفسير المرجعي: ${q.referenceExplanation}
طلب الطالب: ${userMessage}`;

  const ai = await callGemini({ prompt, systemInstruction, simulateOffline });
  if (ai.ok) {
    return res.json({ source: 'gemini', model: ai.model, reply: ai.text });
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    reply: `في الوضع المرجعي المحلي: ${q.referenceExplanation} — المبدأ الأساسي: ${q.referenceContent}`
  });
});

/**
 * Full Context-Aware AI Agent endpoint (powers both Left Floating Bubble & Dedicated Agent Page)
 */
app.post('/api/ai/agent', requireStudent, async (req, res) => {
  const {
    message = '',
    mode = 'tutor',
    context = {},
    activeQuestion = null,
    weakConcepts = [],
    diagnosedLevel = '',
    history = [],
    simulateOffline = false
  } = req.body || {};

  if (!message.trim()) {
    return res.status(400).json({ error: 'الرجاء كتابة سؤالك للوكيل الذكي' });
  }

  const qFull = activeQuestion?.id ? findQuestion(activeQuestion.id) : null;
  const weakList = weakConcepts.map((w) => w.concept || w).filter(Boolean);

  const modeInstruction =
    mode === 'analyzer'
      ? 'دورك الآن «محلل الأخطاء الشخصي»: حلل نقاط ضعف الطالب واقترح له خطة تدريبية دقيقة ومبسطة.'
      : mode === 'lab'
      ? 'دورك الآن «مرشد مختبر الحاسوب»: اشرح التحويلات العددية (عشري/ثنائي/ست عشري) والبوابات المنطقية ومكونات المعالج بخطوات مرقمة واضحة.'
      : 'دورك الآن «الوكيل التعليمي التفاعلي»: تساعد الطالب في فهم المفاهيم وحل الأسئلة خطوة بخطوة بطريقة ذكية.';

  const activeQContext = qFull
    ? `\nالطالب يقف حالياً على السؤال التالي:
- نص السؤال: ${qFull.prompt}
- الخيارات: ${qFull.options.join(' | ')}
- المفهوم: ${qFull.concept}
- المحتوى المرجعي: ${qFull.referenceContent}
تنبيه مهم: إذا لم يُسلّم الطالب إجابته بعد، وجّهه بتلميح ذكي وخطوات تفكير تساعده في الحل دون التصريح برقم الخيار الصحيح مباشرة إلا إذا طلب التأكيد بعد محاولته.`
    : '';

  const systemInstruction = `أنت «SmartAgent AI»، الوكيل التعليمي الذكي الواعي بالسياق داخل تطبيق SmartQuiz AI لمقرر «مقدمة في الحاسوب».
${modeInstruction}
${describeContextForPrompt(context)}
المستوى الحالي للطالب: ${diagnosedLevel || 'لم يُشخّص بعد'}
نقاط الضعف المسجلة: ${weakList.length ? weakList.join('، ') : 'لا توجد نقاط ضعف مسجلة بعد'}
التزم باللغة العربية الفصحى السليمة والوضوح، وبنبرة مشجعة تناسب التعلم النقال (${context.mobility === 'commuting' ? 'رد خاطف ومباشر من 3-4 أسطر' : 'رد منظم بنقاط واضحة'}).`;

  const recentHistory = history
    .slice(-4)
    .map((h) => `${h.role === 'user' ? 'الطالب' : 'الوكيل'}: ${h.text}`)
    .join('\n');

  const prompt = `${recentHistory ? `سياق المحادثة السابقة:\n${recentHistory}\n\n` : ''}${activeQContext}\nسؤال الطالب الحالي: ${message}`;

  const ai = await callGemini({ prompt, systemInstruction, simulateOffline });

  if (ai.ok) {
    return res.json({
      source: 'gemini',
      model: ai.model,
      reply: ai.text
    });
  }

  // Smart Offline Agent Fallback using the local verified bank
  let offlineReply = '';
  if (qFull) {
    offlineReply = `📡 (الوضع المرجعي دون إنترنت)\nبخصوص سؤالك حول «${qFull.concept}»:\n• الفكرة المفتاحية: ${qFull.referenceContent}\n• فكّر في الخيارات بناءً على هذه القاعدة للوصول للإجابة الدقيقة!`;
  } else {
    const matched = publishedQuestions().find(
      (q) =>
        message.includes(q.concept.split(' ')[0]) ||
        q.prompt.includes(message.slice(0, 10))
    );
    if (matched) {
      offlineReply = `📡 (الوضع المرجعي دون إنترنت)\nملخص حول «${matched.concept}»:\n${matched.referenceContent}\n(${matched.referenceExplanation})`;
    } else if (weakList.length) {
      offlineReply = `📡 (الوضع المرجعي دون إنترنت)\nأبرز المفاهيم التي تحتاج لمراجعتها الآن: ${weakList.join('، ')}. يمكنك فتح «بطاقات المراجعة السريعة» للتدرب عليها دون اتصال.`;
    } else {
      offlineReply =
        '📡 (الوضع المرجعي دون إنترنت)\nيمكنني مساعدتك في مراجعة مكونات الحاسوب، التحويل الثنائي، والبوابات المنطقية من البنك المحلي؛ كما يعمل الشرح التفاعلي المعمّق فور عودة الاتصال بـ Gemini.';
    }
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    reply: offlineReply
  });
});

app.post('/api/ai/session-report', requireStudent, async (req, res) => {
  const {
    topicTitle,
    diagnosedLevel,
    diagnosticScore,
    diagnosticTotal,
    followupCorrect,
    followupTotal,
    weakConcepts = [],
    context = {},
    simulateOffline = false
  } = req.body || {};

  const weakNames = weakConcepts.map((c) => c.concept || c).filter(Boolean);

  const systemInstruction =
    'أنت مستشار تعليمي ذكي لطلبة الجامعات في مقرر «مقدمة في الحاسوب». صغ توصيات عملية موجزة ومشجعة تناسب السياق النقال للطالب باللغة العربية الفصحى السليمة وبصيغة JSON صالحة فقط.';

  const prompt = `
${describeContextForPrompt(context)}
الموضوع: ${topicTitle}
المستوى المبدئي: ${diagnosedLevel}
النتيجة التشخيصية: ${diagnosticScore} من ${diagnosticTotal}
نتيجة المتابعة التكيفية: ${followupCorrect} من ${followupTotal}
نقاط الضعف المرصودة: ${weakNames.length ? weakNames.join('، ') : 'لا توجد نقاط ضعف حرجة'}

أرجع JSON بالمفاتيح التالية فقط:
{
  "summary": "خلاصة مشجعة ودقيقة لأداء الطالب في جملتين تراعي سياقه النقال",
  "recommendations": ["توصية عملية 1", "توصية عملية 2", "توصية عملية 3"],
  "nextStep": "الخطوة التالية المقترحة للتعلم النقال"
}`;

  const ai = await callGemini({
    prompt,
    systemInstruction,
    jsonMode: true,
    simulateOffline
  });

  if (ai.ok) {
    const parsed = safeParseJson(ai.text);
    if (parsed && parsed.summary && Array.isArray(parsed.recommendations)) {
      return res.json({
        source: 'gemini',
        model: ai.model,
        ...parsed
      });
    }
  }

  return res.json({
    source: 'reference-fallback',
    offlineSimulated: Boolean(ai.offlineSimulated),
    summary: `أتممت جلسة «${topicTitle}» بمستوى مبدئي «${diagnosedLevel}»، وحققت ${followupCorrect} من ${followupTotal} في أسئلة المتابعة التكيفية ضمن ${CONTEXT_LABELS[context.mobility] || 'جلسة التعلم النقال'}.`,
    recommendations: weakNames.length
      ? [
          `مراجعة المفاهيم التالية عبر بطاقات التعلم السريعة: ${weakNames.slice(0, 3).join('، ')}.`,
          'تجربة مختبر التحويل الثنائي والمنطقي لترسيخ المفاهيم عملياً.',
          'استخدام الوكيل الذكي على اليسار لطرح أمثلة إضافية قبل الاختبار القادم.'
        ]
      : [
          'أداؤك متوازن ومتميز؛ انتقل إلى موضوع آخر لرفع جاهزيتك في مقرر مقدمة في الحاسوب.',
          'جرّب وضع «الاستعداد للامتحان» لاختبار سرعتك في الأسئلة التطبيقية.',
          'استخدم مختبر البوابات والأنظمة العددية لتثبيت المهارات العملية.'
        ],
    nextStep: 'انتقل الآن إلى الوكيل الذكي أو بطاقات المراجعة السريعة لتعزيز ما تعلمته.'
  });
});

// Serve built React app in production if client/dist exists
app.all('/api/*', (req, res) => res.status(404).json({ error: 'الخدمة المطلوبة غير متاحة' }));
const distPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  return res.status(status).json({ error: status === 413 ? 'حجم الملف يتجاوز الحد المسموح' : 'تعذّر إتمام الطلب' });
});

function startServer(port) {
  const server = app.listen({ port, ...(process.pkg ? { host: '127.0.0.1' } : {}) }, () => {
    const url = `http://localhost:${server.address().port}`;
    console.log('====================================================');
    console.log('  SmartQuiz AI - الاختبارات التكيفية الذكية');
    console.log('  مقرر: مقدمة في الحاسوب | إعداد: محمد محسن موسى');
    console.log('  إشراف: د.م. عبدالعزيز عصام خليل');
    console.log(`  التطبيق يعمل الآن على: ${url}`);
    console.log('====================================================');

    if ((process.pkg || process.argv.includes('--open')) && !process.argv.includes('--no-open')) {
      exec(`start "" "${url}"`);
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      startServer(port + 1);
    } else {
      console.error(err);
    }
  });
}

startServer(DEFAULT_PORT);
