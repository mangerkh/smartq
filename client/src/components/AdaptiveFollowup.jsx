import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Sparkles,
  WifiOff,
  Volume2,
  Square,
  Send,
  ThumbsUp,
  ThumbsDown,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  BookOpen,
  Wand2,
  Timer
} from 'lucide-react';
import { api } from '../utils/api';
import { playTone, speakArabic, stopSpeaking } from '../utils/soundAndSpeech';
import AdaptiveBrainPanel from './AdaptiveBrainPanel';
import ContextRadarBar from './ContextRadarBar';

const DIFF_BADGES = {
  beginner: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  intermediate: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  advanced: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40'
};

export default function AdaptiveFollowup({
  assessmentId,
  topicId,
  topicTitle,
  diagnosticResult,
  currentQuestion,
  stepNumber,
  maxFollowups,
  trajectory,
  lastRule,
  lastContextTrigger,
  usedIds,
  context,
  telemetry,
  isMobileLayout,
  onChangeMobility,
  simulateOffline,
  soundEnabled,
  onQuestionGraded,
  onAdvanceNext,
  onAuditLog
}) {
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [gradeData, setGradeData] = useState(null);
  const [aiExplain, setAiExplain] = useState(null);
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [compareRef, setCompareRef] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [questionStartMs, setQuestionStartMs] = useState(Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);

  // Mini-tutor chat
  const [tutorInput, setTutorInput] = useState('');
  const [tutorReplies, setTutorReplies] = useState([]);
  const [loadingTutor, setLoadingTutor] = useState(false);

  // AI-generated extra question + verification
  const [aiPractice, setAiPractice] = useState(null);
  const [loadingPractice, setLoadingPractice] = useState(false);
  const [aiPracticeSelected, setAiPracticeSelected] = useState(null);

  useEffect(() => {
    setQuestionStartMs(Date.now());
    setElapsedSec(0);
  }, [currentQuestion?.id]);

  useEffect(() => {
    if (gradeData) return;
    const t = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - questionStartMs) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [questionStartMs, gradeData]);

  if (!currentQuestion) return null;

  const handleGrade = async () => {
    if (selectedIdx === null || submitting) return;
    setSubmitting(true);
    setLoadingExplain(true);

    const responseTimeMs = Math.max(1000, Date.now() - questionStartMs);

    try {
      const graded = await api.answerFollowup({
        assessmentId,
        topicId,
        questionId: currentQuestion.id,
        selectedIndex: selectedIdx,
        currentDifficulty: currentQuestion.difficulty,
        usedIds,
        stepNumber,
        maxFollowups,
        context,
        responseTimeMs
      });

      setGradeData(graded);
      playTone(graded.isCorrect ? 'correct' : 'wrong', soundEnabled);
      onQuestionGraded(graded);

      const explain = await api.explainAnswer(
        currentQuestion.id,
        selectedIdx,
        simulateOffline,
        context
      );
      setAiExplain(explain);
    } finally {
      setSubmitting(false);
      setLoadingExplain(false);
    }
  };

  const handleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = [
      gradeData?.isCorrect ? 'إجابة صحيحة.' : 'إجابة غير صحيحة.',
      aiExplain?.explanation || gradeData?.referenceExplanation,
      aiExplain?.goldenRule ? `القاعدة الذهبية: ${aiExplain.goldenRule}` : ''
    ]
      .filter(Boolean)
      .join(' ');
    speakArabic(text, setSpeaking);
  };

  const handleAskTutor = async (msgText) => {
    const clean = (msgText || tutorInput).trim();
    if (!clean || loadingTutor) return;
    setTutorInput('');
    setLoadingTutor(true);
    try {
      const res = await api.tutorChat({
        questionId: currentQuestion.id,
        userMessage: clean,
        simulateOffline,
        context
      });
      setTutorReplies((prev) => [
        ...prev,
        { q: clean, a: res.reply, source: res.source }
      ]);
    } finally {
      setLoadingTutor(false);
    }
  };

  const handleGenerateAiQuestion = async () => {
    if (loadingPractice) return;
    setLoadingPractice(true);
    setAiPracticeSelected(null);
    try {
      const res = await api.generateFollowupQuestion({
        topicId,
        difficulty: gradeData?.nextDifficulty || currentQuestion.difficulty,
        weakConcept: currentQuestion.concept,
        simulateOffline
      });
      setAiPractice({ ...res, status: 'pending' });
    } catch (err) {
      setAiPractice({ error: err.message });
    } finally {
      setLoadingPractice(false);
    }
  };

  const handleReviewAiQuestion = (decision) => {
    if (!aiPractice?.question) return;
    setAiPractice((prev) => ({ ...prev, status: decision }));
    onAuditLog({
      id: aiPractice.question.id,
      concept: aiPractice.question.concept,
      prompt: aiPractice.question.prompt,
      model: aiPractice.model || 'gemini',
      decision,
      timestamp: new Date().toLocaleTimeString('ar-EG')
    });
    playTone(decision === 'approved' ? 'correct' : 'click', soundEnabled);
  };

  const handleNext = () => {
    stopSpeaking();
    setSpeaking(false);
    setSelectedIdx(null);
    setGradeData(null);
    setAiExplain(null);
    setCompareRef(false);
    setTutorReplies([]);
    setAiPractice(null);
    setAiPracticeSelected(null);
    onAdvanceNext(gradeData);
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Live Context Bar inside Follow-up */}
      <ContextRadarBar
        activeMobility={context.mobility}
        onChangeMobility={onChangeMobility}
        telemetry={telemetry}
        compact
      />

      <div className={`grid gap-4 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
        {/* Main Interactive Quiz Column */}
        <div className={`${isMobileLayout ? '' : 'lg:col-span-7'} space-y-4`}>
          {/* Progress Header */}
          <div className="glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold text-fuchsia-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                المرحلة 2: الاختبار التكيفي الواعي بالسياق ({topicTitle})
              </div>
              <div className="text-xs opacity-75 mt-0.5">
                سؤال {stepNumber} من {maxFollowups} • التصحيح برمجي + التكيف يراعي زمن الإجابة والسياق
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-mono-tech font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
                <Timer className="w-3.5 h-3.5 text-cyan-300" />
                {elapsedSec}ث
              </span>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                  DIFF_BADGES[currentQuestion.difficulty]
                }`}
              >
                {currentQuestion.difficultyLabel}
              </span>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
                {currentQuestion.bloom}
              </span>
            </div>
          </div>

          {/* Modern Question Card */}
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-amber-400" />

            <div className="inline-block text-[11px] font-bold px-3 py-1 rounded-full bg-white/10 border border-white/10">
              المفهوم: {currentQuestion.concept}
            </div>

            <h3 className="text-lg sm:text-xl font-black leading-relaxed">
              {currentQuestion.prompt}
            </h3>

            {/* Modern 2x2 Tile Options */}
            <div className={`grid gap-3 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = selectedIdx === idx;
                const isCorrectOpt = gradeData && gradeData.correctIndex === idx;
                const isWrongChosen =
                  gradeData && isSelected && !gradeData.isCorrect;

                let styleClass =
                  'bg-white/5 border-white/10 hover:border-cyan-400/45 hover:bg-white/10';
                if (gradeData) {
                  if (isCorrectOpt) {
                    styleClass =
                      'bg-emerald-500/20 border-emerald-400 text-emerald-100 shadow-md shadow-emerald-500/20';
                  } else if (isWrongChosen) {
                    styleClass = 'bg-rose-500/20 border-rose-400 text-rose-100';
                  } else {
                    styleClass = 'bg-white/5 border-white/5 opacity-55';
                  }
                } else if (isSelected) {
                  styleClass =
                    'bg-gradient-to-br from-cyan-500/25 to-fuchsia-500/25 border-cyan-300 shadow-lg scale-[1.01]';
                }

                return (
                  <button
                    key={idx}
                    disabled={Boolean(gradeData)}
                    onClick={() => {
                      playTone('click', soundEnabled);
                      setSelectedIdx(idx);
                    }}
                    className={`text-right p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${styleClass}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                          isSelected && !gradeData
                            ? 'bg-gradient-to-br from-cyan-400 to-fuchsia-500 text-slate-950'
                            : 'bg-white/10'
                        }`}
                      >
                        {['أ', 'ب', 'ج', 'د'][idx]}
                      </span>
                      <span className="text-sm font-bold leading-snug">{opt}</span>
                    </div>
                    {gradeData && isCorrectOpt && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    )}
                    {gradeData && isWrongChosen && (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {!gradeData && (
              <button
                onClick={handleGrade}
                disabled={selectedIdx === null || submitting}
                className="btn-radiant w-full py-3.5 rounded-2xl text-sm flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>تحقق برمجياً واعرض التغذية الراجعة السياقية</span>
              </button>
            )}
          </div>

          {/* AI Explanation + Verification + Tutor Card */}
          {gradeData && (
            <div className="glass-panel rounded-3xl p-5 space-y-4 border border-cyan-400/35">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {gradeData.isCorrect ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-300">
                      <CheckCircle2 className="w-5 h-5" />
                      إجابة صحيحة! ({gradeData.responseTimeSec} ث)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm font-black text-rose-300">
                      <XCircle className="w-5 h-5" />
                      إجابة غير صحيحة — إليك الشرح الفوري
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleSpeak}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      speaking
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25'
                    }`}
                  >
                    {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{speaking ? 'إيقاف' : 'استمع للشرح'}</span>
                  </button>

                  <button
                    onClick={() => setCompareRef((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/5 border border-white/15 hover:bg-white/10 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                    <span>{compareRef ? 'إخفاء المرجع' : 'مقارنة بالمرجع'}</span>
                  </button>
                </div>
              </div>

              {loadingExplain ? (
                <div className="flex items-center gap-2 text-xs opacity-80 py-3">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
                  <span>جاري تكييف الشرح عبر Gemini حسب سياقك النقال...</span>
                </div>
              ) : aiExplain ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    {aiExplain.source === 'gemini' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
                        <Sparkles className="w-3 h-3" />
                        شرح سياقي بـ Gemini ({aiExplain.model})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35">
                        <WifiOff className="w-3 h-3" />
                        تفسير مرجعي محفوظ محلياً (دون إنترنت)
                      </span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed">{aiExplain.explanation}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/25 p-3">
                      <div className="font-extrabold text-cyan-300 mb-1">💎 القاعدة الذهبية</div>
                      <p className="opacity-90 leading-relaxed">{aiExplain.goldenRule}</p>
                    </div>
                    <div className="rounded-2xl bg-fuchsia-500/10 border border-fuchsia-400/25 p-3">
                      <div className="font-extrabold text-fuchsia-300 mb-1">⚡ فائدة سريعة</div>
                      <p className="opacity-90 leading-relaxed">{aiExplain.microTip}</p>
                    </div>
                  </div>

                  {compareRef && (
                    <div className="rounded-2xl bg-slate-950/70 border border-amber-400/35 p-3.5 text-xs space-y-1.5">
                      <div className="font-extrabold text-amber-300">
                        مقارنة التحقق الأكاديمي — النص المرجعي المحفوظ في JSON:
                      </div>
                      <p className="opacity-90">{aiExplain.referenceExplanation}</p>
                      <p className="opacity-70 text-[11px]">
                        المرجع العلمي: {aiExplain.referenceContent}
                      </p>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Mini-Tutor Quick Ask */}
              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold opacity-75 ml-1">اسأل المرشد:</span>
                  {['بسّط لي أكثر', 'أعطني مثالاً عملياً', 'لماذا الخيارات الأخرى خطأ؟'].map(
                    (chip) => (
                      <button
                        key={chip}
                        onClick={() => handleAskTutor(chip)}
                        disabled={loadingTutor}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 hover:bg-cyan-500/20 border border-white/15 transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    )
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAskTutor()}
                    placeholder="استفسر عن هذا السؤال..."
                    className="flex-1 rounded-xl bg-white/5 border border-white/15 focus:border-cyan-300 focus:outline-none px-3 py-2 text-xs"
                  />
                  <button
                    onClick={() => handleAskTutor()}
                    disabled={loadingTutor || !tutorInput.trim()}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {loadingTutor ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>

                {tutorReplies.map((item, i) => (
                  <div key={i} className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs space-y-1">
                    <div className="font-bold text-cyan-300">سؤالك: {item.q}</div>
                    <p className="opacity-90 leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>

              {/* Optional AI Practice Generator + Review/Reject Gate */}
              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <button
                  onClick={handleGenerateAiQuestion}
                  disabled={loadingPractice}
                  className="inline-flex items-center gap-2 text-xs font-extrabold px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-500/20 to-fuchsia-500/20 border border-violet-400/40 hover:border-fuchsia-300 cursor-pointer"
                >
                  {loadingPractice ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4 text-fuchsia-300" />
                  )}
                  <span>توليد سؤال تدريبي مقترح بـ AI (خاضع للاعتماد/الرفض)</span>
                </button>

                {aiPractice?.error && (
                  <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-3">
                    {aiPractice.error}
                  </div>
                )}

                {aiPractice?.question && (
                  <div className="rounded-2xl bg-slate-950/65 border border-fuchsia-400/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-fuchsia-300">
                        سؤال مقترح من Gemini ({aiPractice.model}):
                      </span>
                      {aiPractice.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleReviewAiQuestion('approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold cursor-pointer"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            اعتماد
                          </button>
                          <button
                            onClick={() => handleReviewAiQuestion('rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-300 font-bold cursor-pointer"
                          >
                            <ThumbsDown className="w-3 h-3" />
                            رفض المخرج
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
                            aiPractice.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {aiPractice.status === 'approved'
                            ? '✓ تم اعتماد السؤال'
                            : '✕ تم رفض المخرج غير الدقيق'}
                        </span>
                      )}
                    </div>

                    {aiPractice.status !== 'rejected' && (
                      <>
                        <p className="text-sm font-bold">{aiPractice.question.prompt}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {aiPractice.question.options.map((o, i) => (
                            <button
                              key={i}
                              onClick={() => setAiPracticeSelected(i)}
                              className={`text-right text-xs p-2.5 rounded-xl border cursor-pointer ${
                                aiPracticeSelected === null
                                  ? 'bg-white/5 border-white/15 hover:border-fuchsia-400'
                                  : i === aiPractice.question.correctIndex
                                  ? 'bg-emerald-500/20 border-emerald-400'
                                  : aiPracticeSelected === i
                                  ? 'bg-rose-500/20 border-rose-400'
                                  : 'bg-white/5 border-white/10 opacity-60'
                              }`}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                        {aiPracticeSelected !== null && (
                          <p className="text-xs text-cyan-200 bg-cyan-500/10 rounded-xl p-2.5">
                            {aiPractice.question.referenceExplanation}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={handleNext}
                className="btn-radiant w-full py-3.5 rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {gradeData.completed
                    ? 'إنهاء الجلسة وعرض التقرير الشامل'
                    : `الانتقال إلى سؤال المتابعة التالي (${gradeData.nextDifficultyLabel})`}
                </span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Live Adaptive Brain Side Column */}
        <div className={`${isMobileLayout ? '' : 'lg:col-span-5'} space-y-4`}>
          <AdaptiveBrainPanel
            trajectory={trajectory}
            bloomStats={diagnosticResult?.bloomStats || {}}
            diagnosedLevel={diagnosticResult?.diagnosedLevel}
            lastRule={lastRule}
            lastContextTrigger={lastContextTrigger}
          />

          {diagnosticResult?.ruleApplied && (
            <div className="glass-panel rounded-2xl p-4 text-xs space-y-1.5 border border-white/10">
              <div className="font-extrabold text-amber-300">
                نتيجة التشخيص المرجعي (المرحلة 1): {diagnosticResult.score}/{diagnosticResult.total}
              </div>
              <p className="opacity-80 leading-relaxed">{diagnosticResult.ruleApplied}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
