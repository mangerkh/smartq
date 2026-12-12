import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Target,
  ShieldCheck
} from 'lucide-react';

const LEVEL_STYLES = {
  rose: 'from-rose-500 to-orange-500 text-white',
  amber: 'from-amber-400 to-orange-500 text-slate-950',
  cyan: 'from-cyan-400 to-emerald-400 text-slate-950'
};

export default function DiagnosticSummary({ topicTitle, result, onStartFollowup }) {
  const [showReview, setShowReview] = useState(false);

  if (!result) return null;

  return (
    <div className="space-y-4 pb-10">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5 relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
              <Target className="w-4 h-4" />
              نتيجة الاختبار التشخيصي — {topicTitle}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black">
              حصلت على{' '}
              <span className="text-radiant">
                {result.score} من {result.total}
              </span>
            </h2>
          </div>

          <div
            className={`px-4 py-2.5 rounded-2xl font-black text-sm shadow-lg bg-gradient-to-r ${
              LEVEL_STYLES[result.levelColor] || LEVEL_STYLES.amber
            }`}
          >
            المستوى المبدئي: {result.diagnosedLevel}
          </div>
        </div>

        {/* Transparent Rule Applied (Section 9) */}
        <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/30 p-4 text-xs sm:text-sm leading-relaxed space-y-1">
          <div className="font-extrabold text-cyan-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            تصحيح برمجي من بنك الأسئلة + قاعدة التكيف المعلنة:
          </div>
          <p className="opacity-90">{result.ruleApplied}</p>
        </div>

        {/* Bloom Breakdown */}
        <div className="grid grid-cols-3 gap-2.5">
          {['تذكر', 'فهم', 'تطبيق'].map((b) => {
            const st = result.bloomStats?.[b] || { total: 0, correct: 0 };
            return (
              <div
                key={b}
                className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center"
              >
                <div className="text-xs font-bold opacity-80">مهارة {b}</div>
                <div dir="ltr" className="text-lg font-black text-cyan-300 mt-0.5 inline-block">
                  {st.correct} / {st.total}
                </div>
              </div>
            );
          })}
        </div>

        {/* Weak concepts */}
        {result.weakConcepts?.length > 0 ? (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-4 space-y-2">
            <div className="text-xs font-extrabold text-rose-300">
              المفاهيم التي تحتاج إلى دعم ومراجعة فورية:
            </div>
            <div className="flex flex-wrap gap-2">
              {result.weakConcepts.map((wc) => (
                <span
                  key={wc.questionId}
                  className="text-xs font-bold px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200"
                >
                  {wc.concept}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-4 text-xs sm:text-sm font-bold text-emerald-300">
            ممتاز! أجبت عن جميع أسئلة التشخيص بدقة — ستنتقل الآن إلى أسئلة متابعة متقدمة لتحدي مهاراتك التطبيقية.
          </div>
        )}

        {/* Expandable Diagnostic Review */}
        <div>
          <button
            onClick={() => setShowReview((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:underline cursor-pointer"
          >
            {showReview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>
              {showReview ? 'إخفاء مراجعة أسئلة التشخيص' : 'استعراض إجابات التشخيص والشرح المرجعي'}
            </span>
          </button>

          {showReview && (
            <div className="mt-3 space-y-2.5">
              {result.results.map((r, idx) => (
                <div
                  key={r.questionId}
                  className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold">
                      {idx + 1}. {r.prompt}
                    </span>
                    {r.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                  </div>
                  <div className="opacity-80">
                    إجابتك: <span className="font-bold">{r.options[r.selectedIndex]}</span> •
                    الصحيحة:{' '}
                    <span className="font-bold text-emerald-300">{r.options[r.correctIndex]}</span>
                  </div>
                  <p className="text-cyan-200/90 leading-relaxed">{r.referenceExplanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={onStartFollowup}
          className="btn-radiant w-full py-4 rounded-2xl text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          <Sparkles className="w-5 h-5" />
          <span>{result.firstFollowup ? 'ابدأ أسئلة المتابعة التكيفية (' + result.targetDifficultyLabel + ')' : 'عرض التقرير النهائي'}</span>
          <ArrowLeft className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
