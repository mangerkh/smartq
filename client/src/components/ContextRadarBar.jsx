import React from 'react';
import {
  Compass,
  Clock,
  Smartphone,
  Monitor,
  BatteryCharging,
  Wifi,
  WifiOff,
  Sparkles
} from 'lucide-react';
import { MOBILITY_MODES } from '../utils/contextDetector';

export default function ContextRadarBar({
  activeMobility,
  onChangeMobility,
  telemetry,
  compact = false
}) {
  const currentMode =
    MOBILITY_MODES.find((m) => m.id === activeMobility) || MOBILITY_MODES[1];

  return (
    <div className="glass-panel rounded-3xl p-4 sm:p-5 border border-cyan-400/35 relative overflow-hidden space-y-3">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 to-fuchsia-500/25 border border-cyan-400/40 flex items-center justify-center">
            <Compass className="w-5 h-5 text-cyan-300 animate-spin" style={{ animationDuration: '12s' }} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black">
                التعلم النقال الواعي بالسياق
              </h3>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
                نشط تلقائياً
              </span>
            </div>
            <p className="text-[11px] opacity-75">
              يتكيف نظام الاختبار والوكيل الذكي فورياً مع مكانك، وقتك، جهازك، وسرعة استجابتك
            </p>
          </div>
        </div>

        {/* Live Telemetry Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/5 border border-white/10">
            <Clock className="w-3 h-3 text-amber-300" />
            {telemetry.timeLabel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/5 border border-white/10">
            {telemetry.deviceType === 'mobile' ? (
              <Smartphone className="w-3 h-3 text-cyan-300" />
            ) : (
              <Monitor className="w-3 h-3 text-cyan-300" />
            )}
            {telemetry.deviceType === 'mobile' ? 'هاتف محمول' : 'حاسوب'}
          </span>
          {telemetry.batteryLevel != null && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/5 border border-white/10">
              <BatteryCharging className="w-3 h-3 text-emerald-300" />
              {telemetry.batteryLevel}%
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border ${
              telemetry.offline
                ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
            }`}
          >
            {telemetry.offline ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
            {telemetry.offline ? 'المرجع المحلي' : 'سحابي حي'}
          </span>
        </div>
      </div>

      {/* 4 Interactive Context Modes */}
      <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'} gap-2`}>
        {MOBILITY_MODES.map((m) => {
          const isActive = m.id === activeMobility;
          return (
            <button
              key={m.id}
              onClick={() => onChangeMobility(m.id)}
              className={`text-right rounded-2xl p-2.5 sm:p-3 border transition-all cursor-pointer ${
                isActive
                  ? `bg-gradient-to-br ${m.gradient} text-slate-950 border-white shadow-lg scale-[1.01]`
                  : 'bg-white/5 border-white/10 hover:border-cyan-400/40 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-base">{m.emoji}</span>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-white/10 opacity-80'
                  }`}
                >
                  {m.badge}
                </span>
              </div>
              <div className="font-black text-xs sm:text-sm mt-1">{m.label}</div>
            </button>
          );
        })}
      </div>

      {/* Live Context Impact Banner */}
      <div className="flex items-center gap-2 rounded-2xl bg-slate-950/55 border border-white/10 px-3.5 py-2 text-xs">
        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
        <div>
          <span className="font-extrabold text-cyan-300 ml-1">تأثير السياق الآن:</span>
          <span className="opacity-90">{currentMode.effect}</span>
        </div>
      </div>
    </div>
  );
}
