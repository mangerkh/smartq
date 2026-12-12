import React from 'react';
import {
  Wifi,
  WifiOff,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Smartphone,
  Monitor,
  GraduationCap,
  Flame,
  Bot,
  ArrowRight,
  Cpu
} from 'lucide-react';
import { getCyberRank } from '../utils/storage';

export default function TopBar({
  appState,
  currentView,
  canGoBack,
  isMobileLayout,
  onToggleTheme,
  onToggleOffline,
  onToggleSound,
  onToggleMobilePreview,
  onOpenInspector,
  onOpenAgentPage,
  onGoBack,
  onGoHome
}) {
  const { xp, streak, preferences } = appState;
  const rank = getCyberRank(xp);

  return (
    <header className="no-print sticky top-0 z-40 px-2.5 sm:px-3 pt-2.5 pb-1.5">
      <div className="topbar-surface rounded-2xl px-3 py-2 flex flex-col gap-2">
        {/* Row 1: Brand + Primary Stats + Back Button */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {canGoBack && (
              <button
                onClick={onGoBack}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-extrabold bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-200 transition-colors cursor-pointer"
                title="الرجوع إلى الصفحة السابقة"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>رجوع</span>
              </button>
            )}

            <button
              onClick={onGoHome}
              className="flex items-center gap-2 text-right group cursor-pointer"
              title="القائمة الرئيسية"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-fuchsia-500 p-[2px] shadow-md">
                <div className="w-full h-full rounded-[10px] bg-slate-950 flex items-center justify-center">
                  <Cpu className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300 group-hover:scale-110 transition-transform" />
                </div>
              </div>
              <span className="font-black text-base sm:text-lg tracking-tight text-radiant">
                SmartQuiz AI
              </span>
            </button>
          </div>

          {/* XP + Streak */}
          <div className="flex items-center gap-1.5">
            <div
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black bg-gradient-to-r ${rank.color} text-slate-950 shadow-sm`}
              title={`الرتبة: ${rank.title}`}
            >
              <span>{rank.badge}</span>
              <span>{xp} XP</span>
            </div>

            <div
              className="flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold bg-amber-500/15 border border-amber-400/35 text-amber-300"
              title="سلسلة الإجابات الصحيحة"
            >
              <Flame className={`w-3.5 h-3.5 ${streak > 0 ? 'text-amber-400 animate-pulse' : 'opacity-50'}`} />
              <span>{streak}</span>
            </div>
          </div>
        </div>

        {/* Row 2: Clean Action Controls (Never overlaps in Mobile Preview!) */}
        <div
          className={`flex items-center gap-1.5 flex-wrap ${
            isMobileLayout ? 'justify-between pt-1 border-t border-white/10' : 'justify-end'
          }`}
        >
          <button
            onClick={onOpenAgentPage}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
              currentView === 'agent'
                ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 border-white'
                : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25'
            }`}
            title="صفحة الوكيل الذكي ومختبر الحاسوب"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>الوكيل</span>
          </button>

          <button
            onClick={onToggleOffline}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
              preferences.simulateOffline
                ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
            }`}
            title="تبديل محاكاة انقطاع الإنترنت"
          >
            {preferences.simulateOffline ? (
              <>
                <WifiOff className="w-3.5 h-3.5" />
                <span>دون نت</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5" />
                <span>متصل</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleSound}
            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
            title={preferences.soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
          >
            {preferences.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 opacity-50" />
            )}
          </button>

          <button
            onClick={onToggleTheme}
            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
            title="تبديل السمة اللونية"
          >
            {preferences.theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-600" />
            )}
          </button>

          <button
            onClick={onToggleMobilePreview}
            className={`hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
              preferences.mobilePreview
                ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
            title="تبديل معاينة الهاتف"
          >
            {preferences.mobilePreview ? (
              <>
                <Monitor className="w-3.5 h-3.5" />
                <span>كامل</span>
              </>
            ) : (
              <>
                <Smartphone className="w-3.5 h-3.5 text-fuchsia-300" />
                <span>الهاتف</span>
              </>
            )}
          </button>

          <button
            onClick={onOpenInspector}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-violet-500/20 border border-violet-400/45 hover:border-fuchsia-400 cursor-pointer"
            title="بوابة التحقق الأكاديمي وقاعدة بيانات الطلبة"
          >
            <GraduationCap className="w-3.5 h-3.5 text-fuchsia-300" />
            <span>التحقق</span>
          </button>
        </div>
      </div>
    </header>
  );
}
