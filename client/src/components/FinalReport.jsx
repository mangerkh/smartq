import React, { useEffect, useState } from 'react';
import {
  Award,
  Printer,
  RotateCcw,
  BookOpenCheck,
  Sparkles,
  WifiOff,
  Loader2,
  CheckCircle2,
  Home
} from 'lucide-react';
import { api } from '../utils/api';
import AdaptiveBrainPanel from './AdaptiveBrainPanel';
import { getCyberRank } from '../utils/storage';

export default function FinalReport({
  studentName,
  topicTitle,
  diagnosticResult,
  followupResults,
  trajectory,
  xp,
  context,
  simulateOffline,
  onOpenFlashcards,
  onOpenAgentPage,
  onRestartTopic,
  onGoHome
}) {
  const [aiReport, setAiReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const followupCorrect = followupResults.filter((r) => r.isCorrect).length;
  const totalCorrect = (diagnosticResult?.score || 0) + followupCorrect;
  const totalQuestions = (diagnosticResult?.total || 0) + followupResults.length;
  const overallPct = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const rank = getCyberRank(xp);

  const allWeakConcepts = [
    ...(diagnosticResult?.weakConcepts || []),
    ...followupResults
      .filter((r) => !r.isCorrect)
      .map((r) => ({ concept: r.concept }))
  ];

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api
      .getSessionReport({
        topicTitle,
        diagnosedLevel: diagnosticResult?.diagnosedLevel || 'متوسط',
        diagnosticScore: diagnosticResult?.score || 0,
        diagnosticTotal: diagnosticResult?.total || 5,
        followupCorrect,
        followupTotal: followupResults.length,
        weakConcepts: allWeakConcepts,
        context,
        simulateOffline
      })
      .then((res) => {
        if (mounted) setAiReport(res);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [topicTitle, simulateOffline]);

  return (
    <div className="space-y-4 pb-12">
      {/* Header Certificate Card */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 relative overflow-hidden space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
              <Award className="w-4 h-4" />
              التقرير النهائي لجلسة التعلم التكيفي
            </div>
            <h2 className="text-2xl sm:text-3xl font-black">
              {studentName ? `أحسنت يا ${studentName}!` : 'تقرير أدائك في الجلسة'}
            </h2>
            <p className="text-xs opacity-75">
              المقرر: مقدمة في الحاسوب • الموضوع: {topicTitle}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-center px-4 py-2.5 rounded-2xl bg-gradient-to-br from-cyan-400/20 to-fuchsia-500/20 border border-cyan-400/40">
              <div className="text-[11px] opacity-80">الإتقان الكلي</div>
              <div className="text-2xl font-black text-radiant">{overallPct}%</div>
            </div>
            <div className="no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold cursor-pointer"
                title="طباعة أو حفظ التقرير PDF"
              >
                <Printer className="w-4 h-4 text-cyan-300" />
                <span>حفظ / طباعة</span>
              </button>
            </div>
          </div>
        </div>

        {/* Before vs After KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="text-[11px] opacity-75">الاختبار التشخيصي</div>
            <div dir="ltr" className="text-xl font-black text-cyan-300 mt-1 inline-block">
              {diagnosticResult?.score || 0} / {diagnosticResult?.total || 5}
            </div>
            <div className="text-[11px] opacity-70 mt-0.5">
              {diagnosticResult?.diagnosedLevel}
            </div>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="text-[11px] opacity-75">المتابعة التكيفية</div>
            <div dir="ltr" className="text-xl font-black text-fuchsia-300 mt-1 inline-block">
              {followupCorrect} / {followupResults.length}
            </div>
            <div className="text-[11px] opacity-70 mt-0.5">مسار تكيفي مخصص</div>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="text-[11px] opacity-75">الرتبة السيبرانية</div>
            <div className="text-base font-black text-amber-300 mt-1">
              {rank.badge} {rank.title}
            </div>
            <div className="text-[11px] opacity-70 mt-0.5">{xp} نقطة XP</div>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="text-[11px] opacity-75">المفاهيم للمراجعة</div>
            <div className="text-xl font-black text-rose-300 mt-1">
              {allWeakConcepts.length}
            </div>
            <div className="text-[11px] opacity-70 mt-0.5">محفوظة بالبطاقات</div>
          </div>
        </div>
      </div>

      {/* Adaptive Trajectory + AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5">
          <AdaptiveBrainPanel
            trajectory={trajectory}
            bloomStats={diagnosticResult?.bloomStats || {}}
            diagnosedLevel={diagnosticResult?.diagnosedLevel}
          />
        </div>

        <div className="lg:col-span-7 glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-black flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-300" />
              التوصيات التعليمية وخطة المراجعة
            </h3>
            {aiReport && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 inline-flex items-center gap-1">
                {aiReport.source === 'gemini' ? (
                  <>
                    <Sparkles className="w-3 h-3 text-cyan-300" />
                    توصيات Gemini
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-300" />
                    توصيات مرجعية محلية
                  </>
                )}
              </span>
            )}
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-xs py-6 opacity-80">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
              <span>جاري صياغة التوصيات الشخصية للجلسة...</span>
            </div>
          ) : aiReport ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed opacity-95">{aiReport.summary}</p>
              <div className="space-y-2">
                {aiReport.recommendations?.map((rec, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-2xl bg-white/5 border border-white/10 p-3 text-xs sm:text-sm"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{rec}</span>
                  </div>
                ))}
              </div>
              {aiReport.nextStep && (
                <div className="rounded-2xl bg-gradient-to-r from-cyan-500/15 to-fuchsia-500/15 border border-cyan-400/30 p-3 text-xs font-bold">
                  🎯 الخطوة المقترحة: {aiReport.nextStep}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={onOpenFlashcards}
          className="py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
        >
          <BookOpenCheck className="w-4 h-4" />
          <span>مراجعة البطاقات السريعة</span>
        </button>

        <button
          onClick={onRestartTopic}
          className="btn-radiant py-3.5 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>إعادة المحاولة في الموضوع</span>
        </button>

        <button
          onClick={onGoHome}
          className="py-3.5 px-4 rounded-2xl glass-panel font-bold text-sm flex items-center justify-center gap-2 hover:bg-white/10 cursor-pointer"
        >
          <Home className="w-4 h-4 text-cyan-300" />
          <span>اختيار موضوع آخر</span>
        </button>
      </div>
    </div>
  );
}
