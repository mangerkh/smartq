import React from 'react';
import { Activity, BrainCircuit, Sparkles, Compass } from 'lucide-react';

const LEVEL_TO_Y = {
  beginner: 78,
  intermediate: 46,
  advanced: 14
};

const LEVEL_LABELS = {
  beginner: 'مبتدئ',
  intermediate: 'متوسط',
  advanced: 'متقدم'
};

export default function AdaptiveBrainPanel({
  trajectory = [],
  bloomStats = {},
  diagnosedLevel,
  lastRule,
  lastContextTrigger
}) {
  const width = 280;
  const height = 96;
  const points = trajectory.length
    ? trajectory
    : [{ step: 'تشخيص', difficulty: 'intermediate', isCorrect: true }];

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : 24 + (idx * (width - 48)) / (points.length - 1);
    const y = LEVEL_TO_Y[p.difficulty] ?? 46;
    return { ...p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="glass-panel rounded-3xl p-4 space-y-3 border border-cyan-400/25">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400/25 to-fuchsia-500/25 border border-cyan-400/40 flex items-center justify-center">
            <BrainCircuit className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">رادار التكيف الواعي بالسياق</h3>
            <p className="text-[11px] opacity-70">مسار الصعوبة الفوري</p>
          </div>
        </div>
        {diagnosedLevel && (
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200">
            المستوى: {diagnosedLevel}
          </span>
        )}
      </div>

      {/* Difficulty Trajectory SVG */}
      <div className="rounded-2xl bg-slate-950/55 border border-white/10 p-2.5">
        <div className="flex justify-between text-[10px] opacity-75 mb-1 px-1">
          <span className="text-cyan-300">متقدم ▲</span>
          <span className="text-amber-300">متوسط ●</span>
          <span className="text-rose-300">مبتدئ ▼</span>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible">
          <defs>
            <linearGradient id="trajGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00f5d4" />
              <stop offset="50%" stopColor="#00bbf9" />
              <stop offset="100%" stopColor="#f15bb5" />
            </linearGradient>
          </defs>

          {[14, 46, 78].map((yVal) => (
            <line
              key={yVal}
              x1="12"
              y1={yVal}
              x2={width - 12}
              y2={yVal}
              stroke="rgba(148,163,184,0.18)"
              strokeDasharray="4 4"
            />
          ))}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="url(#trajGrad)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
          )}

          {coords.map((c, idx) => (
            <g key={idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r="7"
                fill={c.isCorrect === undefined ? '#00bbf9' : c.isCorrect ? '#00f5d4' : '#fb7185'}
                stroke="#050714"
                strokeWidth="2.5"
              />
              <text
                x={c.x}
                y={c.y + 18}
                textAnchor="middle"
                fontSize="9"
                fill="#cbd5e1"
              >
                {c.label || LEVEL_LABELS[c.difficulty]}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Bloom Taxonomy Mini Bars */}
      {Object.keys(bloomStats).length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {['تذكر', 'فهم', 'تطبيق'].map((b) => {
            const stat = bloomStats[b] || { total: 0, correct: 0 };
            const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
            return (
              <div key={b} className="rounded-xl bg-white/5 border border-white/10 p-2 text-center">
                <div className="text-[11px] font-bold opacity-85">{b}</div>
                <div dir="ltr" className="text-sm font-black text-cyan-300 mt-0.5 inline-block">
                  {stat.correct} / {stat.total}
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lastContextTrigger && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/35 text-[11px] font-extrabold text-fuchsia-200">
          <Compass className="w-3.5 h-3.5 text-fuchsia-300" />
          <span>محفّز السياق: {lastContextTrigger}</span>
        </div>
      )}

      {lastRule && (
        <div className="flex items-start gap-2 rounded-xl bg-gradient-to-r from-cyan-500/10 to-violet-500/10 border border-cyan-400/25 p-2.5 text-xs leading-relaxed">
          <Activity className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-cyan-300 ml-1 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              قرار محرك التكيف:
            </span>
            <span className="opacity-90">{lastRule}</span>
          </div>
        </div>
      )}
    </div>
  );
}
