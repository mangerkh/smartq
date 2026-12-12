import React from 'react';
import {
  Cpu,
  Binary,
  Network,
  Sparkles,
  Zap,
  Layers,
  Play,
  RotateCcw,
  GraduationCap,
  Smartphone,
  Award,
  BookOpenCheck,
  Bot,
  UserCheck,
  Database,
  FileDown,
  Loader2
} from 'lucide-react';
import ContextRadarBar from './ContextRadarBar';
import ConceptMasteryMap from './ConceptMasteryMap';

const ICON_MAP = {
  Cpu,
  Binary,
  Network
};

export default function HeroLanding({
  topics,
  appState,
  telemetry,
  isMobileLayout,
  onChangeMobility,
  onStartTopic,
  onResumeSession,
  onStartFlashcards,
  onOpenAgentPage,
  onOpenInspector,
  onConceptMastered
}) {
  const hasSavedSession = Boolean(appState.activeSession?.session?.topicId);

  return (
    <div className="space-y-5 pb-20">
      {/* Radiant Hero Banner */}
      <section className="glass-panel rounded-3xl p-4 sm:p-7 relative overflow-hidden">
        <div className="absolute -top-16 -left-16 w-52 h-52 rounded-full bg-cyan-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-fuchsia-500/20 blur-3xl pointer-events-none" />

        <div
          className={`relative z-10 flex flex-col ${
            isMobileLayout ? '' : 'lg:flex-row lg:items-center'
          } justify-between gap-5`}
        >
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-cyan-500/20 via-purple-500/20 to-fuchsia-500/20 border border-cyan-400/35 text-[11px] sm:text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>التعلم النقال الواعي بالسياق • العام الأكاديمي 2026–2027م</span>
            </div>

            <h1 className={`${isMobileLayout ? 'text-2xl' : 'text-2xl sm:text-4xl'} font-black leading-snug`}>
              <span className="text-radiant">SmartQuiz AI</span>
              <span className={`block ${isMobileLayout ? 'text-base' : 'text-lg sm:text-2xl'} font-extrabold mt-1 opacity-95`}>
                الاختبارات التكيفية الذكية في مقرر مقدمة في الحاسوب
              </span>
            </h1>

            <p className="text-xs sm:text-base opacity-85 leading-relaxed">
              منصة تعلم نقالة تتكيف مع مستواك وسياقك لحظياً: اختبار تشخيصي ذكي، تصحيح برمجي من بنك معتمد، محرك تكيفي يراعي مكانك ووقتك وسرعة استجابتك، ووكيل ذكي يرافقك طوال الرحلة.
            </p>

            {/* Supervisor + Student Author + Mobile Ready Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 font-bold">
                <GraduationCap className="w-4 h-4 text-cyan-300" />
                إشراف: د.م. عبدالعزيز عصام خليل
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/35 text-fuchsia-200 font-bold">
                <UserCheck className="w-4 h-4 text-fuchsia-300" />
                إعداد الطالب: محمد محسن موسى
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold">
                <Smartphone className="w-4 h-4" />
                تطبيق متجاوب • حفظ فوري
              </span>
            </div>
          </div>

          {/* Student Profile Card with DB Start Button */}
          <div className={`w-full ${isMobileLayout ? '' : 'lg:w-84'} space-y-3 shrink-0`}>
            <div className="rounded-2xl bg-slate-950/60 border border-cyan-400/30 p-4 space-y-2.5">
              <label className="flex items-center justify-between text-xs font-bold opacity-85">
                <span>ملف الطالب (قاعدة البيانات)</span>
                <Database className="w-3.5 h-3.5 text-cyan-300" />
              </label>

              <p className="font-bold break-words">{appState.studentName}</p>
              <p className="text-xs opacity-75">رقم الطالب <bdi>{appState.studentNumber}</bdi></p>

              <div className="flex items-center justify-between text-[11px] opacity-80 pt-1">
                <span>الجلسات: {appState.sessionsCompleted}</span>
                <span>أفضل سلسلة: {appState.bestStreak} 🔥</span>
                <span>الإنجازات: {appState.achievements?.length || 0}</span>
              </div>

              {appState.achievements?.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {appState.achievements.map((ach) => (
                    <span
                      key={ach.id}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200"
                    >
                      {ach.icon} {ach.title}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {hasSavedSession && (
              <button
                onClick={onResumeSession}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-sm shadow-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>استئناف جلستك المحفوظة</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Prominent Context-Aware Mobile Learning Control */}
      <ContextRadarBar
        activeMobility={appState.preferences.mobilityContext}
        onChangeMobility={onChangeMobility}
        telemetry={telemetry}
        compact={isMobileLayout}
      />

      {/* Topic Selection Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h2 className="text-base sm:text-xl font-black flex items-center gap-2">
              <Zap className="w-5 h-5 text-cyan-300" />
              اختر موضوعاً في مقدمة في الحاسوب لبدء الاختبار التكيفي
            </h2>
            <p className="text-xs opacity-75">
              {topics.reduce((sum, item) => sum + item.questionCount, 0)} سؤالاً منشوراً عبر {topics.length} وحدات، بثلاثة مستويات صعوبة
            </p>
          </div>
          <button
            onClick={() => onStartTopic('all')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-fuchsia-500/25 to-cyan-500/25 border border-fuchsia-400/50 hover:border-cyan-300 transition-all cursor-pointer"
          >
            <Layers className="w-4 h-4 text-cyan-300" />
            <span>تحدي شامل لكل المقرر</span>
          </button>
        </div>

        <div className={`grid gap-4 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          {topics.map((topic) => {
            const IconComp = ICON_MAP[topic.icon] || Cpu;
            const mastery = appState.topicMastery?.[topic.id];
            return (
              <div
                key={topic.id}
                className="glass-panel neon-border-hover rounded-3xl p-5 flex flex-col justify-between gap-4 relative overflow-hidden group"
              >
                <div
                  className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${topic.gradient}`}
                />

                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${topic.gradient} p-[2px] shadow-lg`}
                    >
                      <div className="w-full h-full rounded-[14px] bg-slate-950/90 flex items-center justify-center">
                        <IconComp className="w-6 h-6 text-white" />
                      </div>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
                      {topic.questionCount} سؤالاً معتمداً
                    </span>
                  </div>

                  <div>
                    <h3 className="font-black text-base leading-snug">{topic.title}</h3>
                    <p className="text-xs opacity-75 mt-1.5 leading-relaxed">
                      {topic.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      مبتدئ: {topic.levels?.beginner || 4}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/25">
                      متوسط: {topic.levels?.intermediate || 4}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/25">
                      متقدم: {topic.levels?.advanced || 4}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  {mastery && (
                    <div className="rounded-xl bg-white/5 px-3 py-2 text-[11px] flex items-center justify-between">
                      <span className="opacity-80">آخر مستوى: {mastery.lastLevel}</span>
                      <span className="font-black text-cyan-300">{mastery.bestPct}% إتقان</span>
                    </div>
                  )}

                  <button
                    onClick={() => onStartTopic(topic.id)}
                    className="btn-radiant w-full py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>ابدأ الاختبار التكيفي</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Item 7: Adaptive Concept Mastery Map & Misconception Clinic */}
      <ConceptMasteryMap
        conceptStatus={appState.conceptStatus}
        context={{ mobility: appState.preferences.mobilityContext }}
        simulateOffline={appState.preferences.simulateOffline}
        soundEnabled={appState.preferences.soundEnabled}
        isMobileLayout={isMobileLayout}
        onConceptMastered={onConceptMastered}
      />

      {/* Quick Action Cards + PDF Guide Download */}
      <section className={`grid gap-3 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-4'}`}>
        <button
          onClick={onOpenAgentPage}
          className="glass-panel neon-border-hover rounded-3xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer border border-cyan-400/35"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold text-cyan-300">صفحة + مختبر رقمي</div>
            <h3 className="text-sm font-black">استوديو الوكيل الذكي</h3>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-slate-950" />
          </div>
        </button>

        <button
          onClick={onStartFlashcards}
          className="glass-panel neon-border-hover rounded-3xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold text-amber-300">تعمل دون إنترنت</div>
            <h3 className="text-sm font-black">بطاقات المراجعة 3D</h3>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5 text-slate-950" />
          </div>
        </button>

        <button
          onClick={onOpenInspector}
          className="glass-panel neon-border-hover rounded-3xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold text-fuchsia-300">السجل والأسئلة</div>
            <h3 className="text-sm font-black">بوابة التحقق والطلبة</h3>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-400 to-fuchsia-500 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-slate-950" />
          </div>
        </button>

        <a
          href="/api/project-pdf"
          className="glass-panel neon-border-hover rounded-3xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer border border-emerald-400/35"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold text-emerald-300">توثيق المشروع</div>
            <h3 className="text-sm font-black">دليل المشروع PDF</h3>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shrink-0">
            <FileDown className="w-5 h-5 text-slate-950" />
          </div>
        </a>
      </section>
    </div>
  );
}
