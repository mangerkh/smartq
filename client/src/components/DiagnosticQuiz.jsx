import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Lightbulb,
  CheckCircle2,
  Sparkles,
  WifiOff,
  Loader2,
  ShieldAlert,
  Target,
  Compass
} from 'lucide-react';
import { api } from '../utils/api';
import { playTone } from '../utils/soundAndSpeech';
import { MOBILITY_MODES } from '../utils/contextDetector';

const DIFF_BADGES = {
  beginner: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  intermediate: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  advanced: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40'
};

export default function DiagnosticQuiz({
  topicTitle,
  questions,
  answers,
  context,
  isMobileLayout,
  onSelectAnswer,
  onSubmitDiagnostic,
  submitting,
  simulateOffline,
  soundEnabled
}) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [hints, setHints] = useState({});
  const [loadingHint, setLoadingHint] = useState(false);

  const q = questions[currentIdx];
  if (!q) return null;

  const selected = answers[q.id];
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === questions.length;
  const currentHint = hints[q.id];
  const modeInfo =
    MOBILITY_MODES.find((m) => m.id === context?.mobility) || MOBILITY_MODES[1];

  const handleRequestHint = async () => {
    if (loadingHint) return;
    playTone('click', soundEnabled);
    setLoadingHint(true);
    try {
      const data = await api.getHint(q.id, simulateOffline, context);
      setHints((prev) => ({ ...prev, [q.id]: data }));
    } catch {
      setHints((prev) => ({
        ...prev,
        [q.id]: {
          source: 'reference-fallback',
          hint: `ركّز على مفهوم «${q.concept}» وفكّر في أثره العملي.`
        }
      }));
    } finally {
      setLoadingHint(false);
    }
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Modern Segmented Timeline & Context Header */}
      <div className="glass-panel rounded-3xl p-4 space-y-3 border border-cyan-400/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-cyan-300">
              <Target className="w-3.5 h-3.5" />
              المرحلة 1: التشخيص التفاعلي السريع
            </div>
            <h2 className="text-base sm:text-lg font-black mt-0.5">{topicTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
              <Compass className="w-3 h-3 text-cyan-300" />
              {modeInfo.emoji} {modeInfo.label}
            </span>
          </div>
        </div>

        {/* Sleek Segmented Neon Stepper */}
        <div className="grid grid-cols-5 gap-2">
          {questions.map((item, idx) => {
            const isDone = answers[item.id] !== undefined;
            const isCurrent = idx === currentIdx;
            return (
              <button
                key={item.id}
                onClick={() => {
                  playTone('click', soundEnabled);
                  setCurrentIdx(idx);
                }}
                className={`group rounded-2xl py-2 px-1 transition-all cursor-pointer border text-center ${
                  isCurrent
                    ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 border-white shadow-lg shadow-cyan-500/25 font-black'
                    : isDone
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 font-bold'
                    : 'bg-white/5 border-white/10 opacity-70 hover:opacity-100 font-bold'
                }`}
              >
                <span className="text-xs">س{idx + 1}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modern Quiz Studio Card */}
      <div className="glass-panel rounded-3xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-400 via-violet-500 to-fuchsia-500" />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold px-3 py-1 rounded-full bg-white/10">
            سؤال {currentIdx + 1} من {questions.length}
          </span>
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full border font-bold ${DIFF_BADGES[q.difficulty]}`}>
              {q.difficultyLabel}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-bold">
              {q.bloom}
            </span>
          </div>
        </div>

        <h3 className="text-lg sm:text-2xl font-black leading-relaxed">
          {q.prompt}
        </h3>

        {/* Modern 2x2 Tile Grid on Tablet/Desktop, Tactile Cards on Mobile */}
        <div className={`grid gap-3 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {q.options.map((opt, idx) => {
            const isSelected = selected === idx;
            return (
              <button
                key={idx}
                onClick={() => {
                  playTone('click', soundEnabled);
                  onSelectAnswer(q.id, idx);
                }}
                className={`text-right p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-br from-cyan-500/25 via-blue-500/20 to-fuchsia-500/25 border-cyan-300 shadow-xl shadow-cyan-500/20 scale-[1.01]'
                    : 'bg-white/5 border-white/10 hover:border-cyan-400/45 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-gradient-to-br from-cyan-400 to-fuchsia-500 text-slate-950'
                        : 'bg-white/10 opacity-85'
                    }`}
                  >
                    {['أ', 'ب', 'ج', 'د'][idx]}
                  </span>
                  <span className="text-sm sm:text-base font-bold leading-snug">{opt}</span>
                </div>
                {isSelected && <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Hint Before Lock + Agent Note */}
        <div className="pt-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={handleRequestHint}
              disabled={loadingHint}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-500/25 transition-all cursor-pointer disabled:opacity-50"
            >
              {loadingHint ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lightbulb className="w-4 h-4" />
              )}
              <span>احصل على تلميح قبل التثبيت</span>
            </button>
            <span className="text-[11px] opacity-70">
              يمكنك أيضاً سؤال فقاعة الوكيل على اليسار للمساعدة دون كشف الحل!
            </span>
          </div>

          {currentHint && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 text-xs sm:text-sm leading-relaxed space-y-1">
              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-300">
                {currentHint.source === 'gemini' ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    تلميح ذكي من Gemini
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5" />
                    تلميح مرجعي محلي
                  </>
                )}
              </div>
              <p className="opacity-95">{currentHint.hint}</p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Bar (kept clear of bottom-left floating Agent bubble) */}
      <div className="glass-panel rounded-2xl p-3 flex items-center justify-between sm:justify-start gap-3">
        <button
          onClick={() => {
            playTone('click', soundEnabled);
            setCurrentIdx((i) => Math.max(0, i - 1));
          }}
          disabled={currentIdx === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/5 border border-white/10 disabled:opacity-35 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>السابق</span>
        </button>

        {currentIdx < questions.length - 1 ? (
          <button
            onClick={() => {
              playTone('click', soundEnabled);
              setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
            }}
            className="btn-radiant inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
          >
            <span>السؤال التالي</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={onSubmitDiagnostic}
            disabled={!allAnswered || submitting}
            className="btn-radiant inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm disabled:opacity-45 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldAlert className="w-4 h-4" />
            )}
            <span>
              {allAnswered
                ? 'تصحيح التشخيص وتحديد المستوى'
                : `أجب عن كل الأسئلة (${answeredCount}/${questions.length})`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
